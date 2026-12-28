import { defineEventHandler } from 'h3'
import { callRpc, privateResponse, requireUser, serviceDatabase } from '../lib/shop'

export default defineEventHandler(async event => {
  privateResponse(event)
  const db = serviceDatabase()
  return callRpc(db, 'admin_snapshot', { p_user: await requireUser(event, db) })
})
