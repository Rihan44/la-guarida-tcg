import { defineEventHandler, setResponseStatus } from 'h3'
import { callRpc, failure, privateResponse, requireScheduler, secret, serviceDatabase, trustedOrigin } from '../../lib/shop'
import { reservation, resolveSession, testStripe } from '../../lib/stripe'

export default defineEventHandler(async event => {
  privateResponse(event)
  requireScheduler(event)
  const db = serviceDatabase({ settlement: true })
  const site = trustedOrigin(secret('SITE_URL'))
  const stripe = testStripe()
  const batch = reservation.array().max(12).safeParse(await callRpc(db, 'get_pending_orders', { p_limit: 12 }))
  if (!batch.success) throw failure(503, 'invalid_reservation')
  const stats = { checked: batch.data.length, paid: 0, expired: 0, reserved: 0, review: 0, failed: 0 }
  // Cuatro consultas en paralelo como máximo. Cada pedido se confirma individualmente.
  for (let i = 0; i < batch.data.length; i += 4) {
    await Promise.all(batch.data.slice(i, i + 4).map(async order => {
      try {
        const { status } = await resolveSession(db, stripe, order, site)
        stats[status]++
      } catch {
        stats.failed++
      }
    }))
  }
  if (stats.failed || stats.review) setResponseStatus(event, 503)
  return stats
})
