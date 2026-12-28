import { defineEventHandler } from 'h3'
import { callRpc, parseBody, privateResponse, requireUser, serviceDatabase } from '../lib/shop'
import { quoteArgs, quoteInput } from '../lib/contracts'

export default defineEventHandler(async event => {
  privateResponse(event)
  const db = serviceDatabase()
  const user = await requireUser(event, db)
  return callRpc(db, 'quote_order', quoteArgs(user, await parseBody(event, quoteInput)))
})
