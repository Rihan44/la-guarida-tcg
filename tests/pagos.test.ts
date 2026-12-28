import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createApp, defineEventHandler, getHeader, getRequestURL, readBody, setResponseStatus, toNodeListener } from 'h3'
import Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminInput, checkoutInput, quoteArgs, quoteInput } from '../server/lib/contracts'
import { callRpc, trustedOrigin } from '../server/lib/shop'
import {
  checkoutParams, paymentArgs, resolveSession, testStripe, verifyNotification, type Reservation,
} from '../server/lib/stripe'
import ordersHandler from '../server/api/orders.get'
import quoteHandler from '../server/api/quote.post'
import webhookHandler from '../server/api/stripe/webhook.post'
import adminHandler from '../server/api/admin.get'
import checkoutHandler from '../server/api/checkout.post'
import resumeHandler from '../server/api/resume.post'
import reconcileHandler from '../server/api/internal/reconcile.post'

const order: Reservation = {
  id: randomUUID(), total: 3199, status: 'reserved', session_id: null,
  created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 2700_000).toISOString(),
}
const origin = 'https://tienda.example'
const params = checkoutParams(order, origin)
const paid = {
  id: 'cs_test_mock', livemode: false, mode: 'payment', metadata: params.metadata,
  client_reference_id: order.id, status: 'complete', payment_status: 'paid',
  payment_intent: 'pi_mock', currency: 'eur', amount_total: order.total,
} as Stripe.Checkout.Session
const open = { ...paid, status: 'open', payment_status: 'unpaid', payment_intent: null,
  url: 'https://checkout.stripe.com/c/pay/cs_test_mock' } as Stripe.Checkout.Session
const stripe = new Stripe('local-test-only')
const signingKey = 'whsec_' + randomUUID().replaceAll('-', '')
function sign(session = paid, type = 'checkout.session.completed', timestamp = Math.floor(Date.now() / 1000)) {
  const payload = JSON.stringify({
    id: 'evt_local', object: 'event', created: timestamp, type,
    livemode: false, data: { object: session },
  })
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: signingKey, timestamp })
  return { signature, payload }
}

const items = [{ sku: 'A', qty: 1 }]
const request = { items, delivery: 'pickup', expectedTotal: order.total }
const address = {
  name: 'Cliente de prueba', line1: 'Calle Ficticia, 1', city: 'Madrid', province: 'Madrid',
  country: 'ES', postalCode: '28001', phone: '600000000',
}

test('El contrato rechaza precios, duplicados, cantidades no enteras, identidad y direcciones incoherentes', () => {
  assert.ok(checkoutInput.safeParse(request).success)
  assert.ok(checkoutInput.safeParse({ ...request, delivery: 'ship', address }).success)
  for (const invalid of [
    { ...request, items: [...items, ...items] },
    { ...request, items: [{ sku: 'A', qty: 1, price: 2 }] },
    { ...request, items: [{ sku: 'A', qty: 1.1 }] },
    { ...request, items: [] }, { ...request, userId: randomUUID() },
    { ...request, expectedTotal: 0 }, { ...request, delivery: 'ship' },
    { ...request, address }, { ...request, delivery: 'ship', address: { ...address, country: 'FR' } },
  ]) assert.equal(checkoutInput.safeParse(invalid).success, false)
  const quote = quoteInput.parse({ items, delivery: 'pickup', coupon: ' descuento ' })
  assert.deepEqual(quoteArgs('actor', quote), { p_items: items, p_user: 'actor', p_delivery: 'pickup', p_coupon: 'DESCUENTO' })
})

test('El administrador no puede escribir campos calculados ni saltarse version', () => {
  const settings = { action: 'settings', data: { threshold: 2, certified_fee: 595, version: 1 } }
  assert.ok(adminInput.safeParse(settings).success)
  assert.ok(!adminInput.safeParse({ ...settings, data: { ...settings.data, reserved: 0 } }).success)
  assert.ok(!adminInput.safeParse({ ...settings, data: { ...settings.data, version: undefined } }).success)
  assert.ok(!adminInput.safeParse({ action: 'force_paid', data: {} }).success)
})

test('Solicitud Stripe determinista en céntimos, con caducidad fija y retorno de confianza', () => {
  assert.deepEqual(params, checkoutParams({ ...order }, origin + '/'))
  assert.equal(params.line_items?.[0]?.price_data?.unit_amount, order.total)
  assert.equal(params.line_items?.[0]?.price_data?.currency, 'eur')
  assert.deepEqual(params.allowed_payment_method_types, ['card'])
  assert.equal(params.expires_at, Math.floor(Date.parse(order.expires_at) / 1000))
  assert.equal(params.success_url, origin + '/#pedidos')
  assert.equal(params.cancel_url, origin + '/#pago')
  for (const rejected of ['javascript:1', 'http://example.org', 'https://a@b.test', 'https://example.org/?x=1']) {
    assert.throws(() => trustedOrigin(rejected), /not_configured/)
  }
})

test('Webhook firmado con el SDK rechaza alteraciones y firmas antiguas', () => {
  const { payload, signature } = sign()
  const verify = (body: string, header: string) => verifyNotification(stripe, Buffer.from(body), header, signingKey)
  const args = verify(payload, signature)
  assert.equal(args?.p_event, 'evt_local')
  assert.equal(args?.p_kind, 'paid')
  assert.deepEqual(verify(payload, signature), args)
  assert.throws(() => verify(payload + ' ', signature), /invalid_signature/)
  const old = sign(paid, 'checkout.session.completed', Math.floor(Date.now() / 1000) - 3600)
  assert.throws(() => verify(old.payload, old.signature), /invalid_signature/)
  assert.throws(() => paymentArgs({ ...paid, livemode: true }, 'evt'), /payment_conflict/)
  assert.throws(() => paymentArgs({ ...paid, client_reference_id: randomUUID() }, 'evt'), /payment_conflict/)
})

test('Solo se notifica a SQL el pago o la expiración confirmados. No se corrigen importes discrepantes', () => {
  assert.equal(paymentArgs(open, 'evt'), null)
  assert.equal(paymentArgs({ ...open, status: 'complete' }, 'evt'), null)
  assert.equal(paymentArgs({ ...open, status: 'expired' }, 'evt')?.p_kind, 'expired')
  const mismatch = paymentArgs({ ...paid, amount_total: 700, currency: 'usd' }, 'evt')
  assert.equal(mismatch?.p_amount, 700)
  assert.equal(mismatch?.p_currency, 'usd')
})

test('Dos peticiones simultáneas usan la misma idempotencia Stripe. El estado SQL terminal prevalece', async () => {
  const keys: string[] = []
  const gateway = { checkout: { sessions: {
    create: async (body: object, options: { idempotencyKey: string }) => {
      assert.deepEqual(body, params)
      keys.push(options.idempotencyKey)
      return open
    },
  } } } as unknown as Stripe
  const db = { rpc(name: string) {
    assert.equal(name, 'bind_session')
    return { data: { status: keys.length > 1 ? 'paid' : 'reserved' }, error: null }
  } } as unknown as SupabaseClient
  const results = await Promise.all([resolveSession(db, gateway, order, origin), resolveSession(db, gateway, order, origin)])
  assert.equal(new Set(keys).size, 1)
  assert.equal(keys.length, 2)
  assert.ok(results.every(item => item.status === 'paid' && !item.url))
})

test('No se libera stock por timeout ni se crea otra sesión para una reserva antigua o ya enlazada', async () => {
  const gateway = { checkout: { sessions: {
    create: async () => { throw new Error('confidential') },
    retrieve: async () => paid,
  } } } as unknown as Stripe
  const calls: string[] = []
  const db = { rpc(name: string) {
    calls.push(name)
    return { data: { status: 'paid' }, error: null }
  } } as unknown as SupabaseClient
  await assert.rejects(resolveSession(db, gateway, order, origin), /retry_same_key/)
  await assert.rejects(resolveSession(db, gateway, { ...order, created_at: new Date(0).toISOString() }, origin), /manual_review/)
  assert.equal(calls.length, 0)
  const result = await resolveSession(db, gateway, { ...order, session_id: paid.id }, origin)
  assert.equal(result.status, 'paid')
  assert.deepEqual(calls, ['process_payment'])
})

test('Los errores SQL desconocidos no muestran detalles al cliente', async () => {
  const db = { rpc: () => ({ error: { code: 'P0001', message: 'datos-privados' } }) } as unknown as SupabaseClient
  await assert.rejects(callRpc(db, 'test'), /db_unavailable/)
})

test('HTTP local con H3, Supabase simulado y firmas Stripe locales comprueba permisos y rutas', async t => {
  const user = randomUUID()
  const access = 'local-bearer'
  const role = 'service-credential-test'
  const captured: { name: string, headers: string | undefined, data: Record<string, unknown> }[] = []
  const app = createApp()
  app.use('/orders', ordersHandler)
  app.use('/quote', quoteHandler)
  app.use('/admin', adminHandler)
  app.use('/checkout', checkoutHandler)
  app.use('/resume', resumeHandler)
  app.use('/webhook', webhookHandler)
  app.use('/reconcile', reconcileHandler)
  app.use('/auth/v1/user', defineEventHandler(event => {
    if (getHeader(event, 'authorization') === 'Bearer pending') return { id: user, email: 'cliente@example.org' }
    return getHeader(event, 'authorization') === 'Bearer ' + access ? {
      id: user, email: 'cliente@example.org', email_confirmed_at: '2026-02-01T10:00:00Z',
      confirmation_sent_at: '2026-02-01T09:00:00Z',
    } : {}
  }))
  app.use('/rest/v1/rpc', defineEventHandler(async event => {
    const name = getRequestURL(event).pathname.split('/').pop()!
    captured.push({ name, headers: getHeader(event, 'authorization'), data: await readBody(event) })
    if (name === 'resume_order') {
      const data = captured.at(-1)?.data
      if (data?.p_user !== user || data.p_order !== order.id) {
        setResponseStatus(event, 400)
        return { code: 'P0001', message: 'not_found' }
      }
      return { ...order, status: 'paid' }
    }
    if (name === 'list_orders') return [{ id: order.id }]
    if (name === 'get_pending_orders') return []
    return { ok: true }
  }))
  const server = createServer(toNodeListener(app))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const old = { ...process.env }
  t.after(() => {
    server.closeAllConnections()
    server.close()
    process.env = old
  })
  Object.assign(process.env, {
    NUXT_PUBLIC_MODE: 'test', SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: role, SITE_URL: base,
    STRIPE_SECRET_KEY: 'not-a-test-key', STRIPE_WEBHOOK_SECRET: signingKey, RECONCILE_SECRET: randomUUID(),
  })
  assert.throws(testStripe, /test_key_required/)
  const headers = { authorization: 'Bearer ' + access, 'content-type': 'application/json' }
  assert.equal((await fetch(base + '/orders')).status, 401)
  assert.equal((await fetch(base + '/admin')).status, 401)
  for (const path of ['/admin', '/orders']) {
    const pending = await fetch(base + path, { headers: { authorization: 'Bearer pending' } })
    assert.equal(pending.status, 403)
    assert.equal((await pending.json()).data.code, 'email_unverified')
  }
  assert.equal(captured.length, 0)
  const result = await fetch(base + '/orders?user_id=' + randomUUID(), { headers })
  assert.equal(result.status, 200)
  assert.match(result.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await result.json(), [{ id: order.id }])
  assert.deepEqual(captured[0], { name: 'list_orders', headers: 'Bearer ' + role, data: { p_user: user, p_admin: false } })
  const post = (body: string) => ({ method: 'POST', headers, body })
  assert.equal((await fetch(base + '/quote', post('['))).status, 400)
  assert.equal((await fetch(base + '/quote', post('x'.repeat(33_000)))).status, 413)
  assert.equal((await fetch(base + '/quote', post(JSON.stringify({ items, delivery: 'pickup' })))).status, 200)
  assert.equal((await fetch(base + '/checkout', post(JSON.stringify(request)))).status, 400)
  assert.equal((await fetch(base + '/checkout', {
    ...post(JSON.stringify(request)), headers: { ...headers, 'idempotency-key': randomUUID() },
  })).status, 503)
  assert.ok(!captured.some(item => item.name === 'reserve_order'))
  process.env.STRIPE_SECRET_KEY = 'sk_test_' + randomUUID().replaceAll('-', '')
  assert.equal((await fetch(base + '/resume', post(JSON.stringify({ orderId: randomUUID() })))).status, 404)
  assert.equal((await fetch(base + '/resume', post(JSON.stringify({ orderId: order.id, user: randomUUID() })))).status, 400)
  const resumed = await fetch(base + '/resume', post(JSON.stringify({ orderId: order.id })))
  assert.deepEqual(await resumed.json(), { orderId: order.id, status: 'paid', url: null })
  assert.ok(!captured.some(item => item.name === 'reserve_order'))
  const { payload, signature } = sign()
  const notify = (body: string) => fetch(base + '/webhook', { method: 'POST', headers: { 'stripe-signature': signature }, body })
  assert.equal((await notify(payload + ' ')).status, 400)
  assert.ok(!captured.some(item => item.name === 'process_payment'))
  assert.equal((await notify(payload)).status, 200)
  assert.equal(captured.at(-1)?.name, 'process_payment')
  assert.equal(captured.at(-1)?.data.p_order, order.id)
  assert.equal((await fetch(base + '/reconcile', { method: 'POST', headers })).status, 401)
  assert.equal((await fetch(base + '/reconcile', {
    method: 'POST', headers: { authorization: 'Bearer ' + process.env.RECONCILE_SECRET },
  })).status, 200)
})
