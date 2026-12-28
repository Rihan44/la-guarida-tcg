import { defineEventHandler } from 'h3'
import { callRpc, parseBody, privateResponse, requireUser, serviceDatabase } from '../lib/shop'
import { adminInput } from '../lib/contracts'

export default defineEventHandler(async event => {
  privateResponse(event)
  const db = serviceDatabase()
  const user = await requireUser(event, db)
  const { action, data } = await parseBody(event, adminInput)
  return callRpc(db, 'admin_update', { p_user: user, p_action: action, p_data: data })
})
