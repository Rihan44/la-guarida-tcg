import Stripe from 'stripe'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { callRpc, failure, secret, trustedOrigin } from './shop'

const brand = 'la-guarida-tcg-v1'
const sessionId = z.string().regex(/^cs_test_[a-zA-Z0-9_]+$/)
export const reservation = z.object({
  id: z.uuid(),
  session_id: sessionId.nullable(),
  total: z.int().min(50).max(99_999_999),
  expires_at: z.iso.datetime({ offset: true }),
  created_at: z.iso.datetime({ offset: true }),
  status: z.enum(['reserved', 'paid', 'expired', 'review']),
})
export type Reservation = z.output<typeof reservation>
type Session = Stripe.Checkout.Session
type PaymentState = Pick<Reservation, 'status' | 'id'>

// No existe un interruptor de producción en esta versión. Los entornos se aíslan por cuenta y base.
export function testStripe() {
  const key = secret('STRIPE_SECRET_KEY')
  if (!/^sk_test_[A-Za-z0-9]+$/.test(key)) throw failure(503, 'test_key_required')
  return new Stripe(key, { timeout: 7000, maxNetworkRetries: 1, telemetry: false })
}

export function webhookSecret() {
  const key = secret('STRIPE_WEBHOOK_SECRET')
  if (!/^whsec_[A-Za-z0-9]+$/.test(key)) throw failure(503, 'not_configured')
  return key
}

export function checkoutParams(order: Reservation, origin: string): Stripe.Checkout.SessionCreateParams {
  // La carga es determinista. No usar now(), email, datos de entrega ni importes del cliente.
  const site = trustedOrigin(origin)
  return {
    mode: 'payment',
    locale: 'es',
    allowed_payment_method_types: ['card'],
    adaptive_pricing: { enabled: false },
    client_reference_id: order.id,
    metadata: { shop: brand, order_id: order.id },
    expires_at: Math.floor(Date.parse(order.expires_at) / 1000),
    success_url: site + '/#pedidos',
    cancel_url: site + '/#pago',
    line_items: [{
      price_data: {
        currency: 'eur', unit_amount: order.total,
        product_data: { name: 'La Guarida TCG · Pedido ' + order.id.slice(0, 8).toUpperCase() },
      },
      quantity: 1,
    }],
  }
}

function ourOrder(session: Session) {
  const id = session.metadata?.order_id
  if (session.livemode !== false || session.mode !== 'payment' || session.metadata?.shop !== brand ||
    !id || !z.uuid().safeParse(id).success || id !== session.client_reference_id ||
    !sessionId.safeParse(session.id).success) throw failure(409, 'payment_conflict')
  return id
}

export function paymentArgs(session: Session, eventId: string) {
  const orderId = ourOrder(session)
  const paid = session.status === 'complete' && session.payment_status === 'paid'
  const expired = session.status === 'expired' && session.payment_status === 'unpaid'
  if (!paid && !expired) return null
  const intent = typeof session.payment_intent === 'string'
    ? session.payment_intent : session.payment_intent?.id
  if (paid && !intent) throw failure(409, 'payment_conflict')
  // Importe y moneda viajan SIN corregirse para detectar diferencias con la reserva en SQL.
  return {
    p_event: eventId,
    p_order: orderId,
    p_session: session.id,
    p_kind: paid ? 'paid' : 'expired',
    p_amount: session.amount_total,
    p_currency: session.currency,
    p_payment_intent: intent ?? null,
  }
}

export function verifyNotification(stripe: Stripe, raw: Buffer, signature: string, signingSecret: string) {
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(raw, signature, signingSecret, 300)
  } catch {
    throw failure(400, 'invalid_signature')
  }
  if (event.livemode !== false || event.account) {
    throw failure(400, 'invalid_event')
  }
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.expired': {
      const session = event.data.object
      if (session.metadata?.shop !== brand) return null // Otros proyectos de la cuenta.
      const args = paymentArgs(session, event.id)
      if (args && (args.p_kind === 'expired') !== (event.type === 'checkout.session.expired')) {
        throw failure(400, 'invalid_event')
      }
      return args
    }
    default: return null
  }
}

export async function resolveSession(db: SupabaseClient, stripe: Stripe, order: Reservation, site: string) {
  const result = (status: Reservation['status'], url: string | null = null) =>
    ({ orderId: order.id, status, url })
  if (order.status !== 'reserved') return result(order.status)
  // Una reserva huérfana no se vuelve a crear tras la ventana de idempotencia.
  // El cierre del navegador o el reloj local NUNCA bastan para liberar existencias.
  if (!order.session_id && Date.now() - Date.parse(order.created_at) > 23 * 3600_000) {
    throw failure(409, 'manual_review')
  }
  let session: Session
  try {
    session = order.session_id
      ? await stripe.checkout.sessions.retrieve(order.session_id)
      : await stripe.checkout.sessions.create(checkoutParams(order, site), {
          idempotencyKey: brand + ':' + order.id,
        })
  } catch {
    // Stripe podría haber creado la sesión aunque su respuesta no haya llegado.
    throw failure(503, 'retry_same_key')
  }
  if (ourOrder(session) !== order.id || (order.session_id && session.id !== order.session_id)) {
    throw failure(409, 'payment_conflict')
  }
  const args = paymentArgs(session, 'reconcile:' + session.id + ':' + session.status)
  if (args) {
    const settled = await callRpc<PaymentState>(db, 'process_payment', args)
    return result(settled.status)
  }
  if (session.currency !== 'eur' || order.total !== session.amount_total) {
    throw failure(409, 'payment_conflict')
  }
  if (!order.session_id) {
    const bound = await callRpc<PaymentState>(db, 'bind_session', {
      p_order: order.id, p_session: session.id,
    })
    if (bound.status !== 'reserved') return result(bound.status)
  }
  if (session.status !== 'open' || Date.parse(order.expires_at) <= Date.now()) return result('reserved')
  const target = session.url && URL.parse(session.url)
  if (!target || target.origin !== 'https://checkout.stripe.com' || target.username || target.password) {
    throw failure(503, 'checkout_unavailable')
  }
  return result('reserved', session.url)
}
