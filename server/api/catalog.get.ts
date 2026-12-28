import { defineEventHandler } from 'h3'
import { callRpc, privateResponse, serviceDatabase } from '../lib/shop'

export default defineEventHandler(async event => {
  privateResponse(event)
  return callRpc(serviceDatabase(), 'catalog')
})
