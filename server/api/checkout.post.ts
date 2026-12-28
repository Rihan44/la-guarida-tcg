import { defineEventHandler, getHeader } from 'h3'
import { z } from 'zod'
import { callRpc, failure, parseBody, privateResponse, requireUser, secret, serviceDatabase, trustedOrigin } from '../lib/shop'
import { checkoutInput, quoteArgs } from '../lib/contracts'
import { reservation, resolveSession, testStripe, webhookSecret } from '../lib/stripe'

export default defineEventHandler(async event => {
  privateResponse(event)
  const key = z.uuid().safeParse(getHeader(event, 'idempotency-key'))
  if (!key.success) throw failure(400, 'idempotency_key_required')
  const db = serviceDatabase()
  const user = await requireUser(event, db)
  const data = await parseBody(event, checkoutInput)
  const site = trustedOrigin(secret('SITE_URL'))
  const stripe = testStripe()
  webhookSecret() // No reservar si el servidor aún no está configurado para escuchar los pagos.
  const order = reservation.safeParse(await callRpc(db, 'reserve_order', {
    ...quoteArgs(user, data),
    p_address: data.address ?? null, p_key: key.data, p_expected: data.expectedTotal,
  }))
  if (!order.success) throw failure(503, 'invalid_reservation')
  return resolveSession(db, stripe, order.data, site)
})
