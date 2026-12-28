import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { callRpc, failure, parseBody, privateResponse, requireUser, secret, serviceDatabase, trustedOrigin } from '../lib/shop'
import { reservation, resolveSession, testStripe, webhookSecret } from '../lib/stripe'

const input = z.strictObject({ orderId: z.uuid() })

export default defineEventHandler(async event => {
  privateResponse(event)
  const db = serviceDatabase()
  const user = await requireUser(event, db)
  const { orderId } = await parseBody(event, input)
  const site = trustedOrigin(secret('SITE_URL'))
  const stripe = testStripe()
  webhookSecret()
  // El servidor decide el usuario y la sesión. Al retomar no se reserva una segunda cesta.
  const order = reservation.safeParse(await callRpc(db, 'resume_order', {
    p_user: user, p_order: orderId,
  }))
  if (!order.success || order.data.id !== orderId) throw failure(503, 'invalid_reservation')
  return resolveSession(db, stripe, order.data, site)
})
