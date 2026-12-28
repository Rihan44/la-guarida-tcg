import { defineEventHandler, getHeader } from 'h3';
import { privateResponse, serviceDatabase, requireUser, callRpc } from '../../lib/shop';
export default defineEventHandler(async (e) => {
  privateResponse(e);
  const db = serviceDatabase();
  const uid = getHeader(e, 'authorization') ? await requireUser(e, db) : null;
  return callRpc(db, 'read_site', { p_user: uid });
});
