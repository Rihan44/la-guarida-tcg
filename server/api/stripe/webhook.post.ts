import { defineEventHandler, getHeader } from 'h3'
import { callRpc, failure, limitedBytes, privateResponse, serviceDatabase } from '../../lib/shop'
import { testStripe, verifyNotification, webhookSecret } from '../../lib/stripe'

export default defineEventHandler(async event => {
  privateResponse(event)
  const signature = getHeader(event, 'stripe-signature')
  if (!signature) throw failure(400, 'invalid_signature')
  const raw = await limitedBytes(event, 512 * 1024)
  const args = verifyNotification(testStripe(), raw, signature, webhookSecret())
  // Respondemos 2xx únicamente tras el commit o si el evento no requiere acción.
  if (args) await callRpc(serviceDatabase({ settlement: true }), 'process_payment', args)
  return { received: true }
})
