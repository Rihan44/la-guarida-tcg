import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireUser } from '../server/lib/shop'

const token = 'token-local'
const event = { node: { req: { headers: { authorization: 'Bearer ' + token } } } } as H3Event
const confirmed = {
  id: randomUUID(), email: 'cliente@example.org', email_confirmed_at: '2026-03-05T16:30:00.123456+00:00',
}
const email = { ...confirmed, confirmation_sent_at: '2026-03-05T16:00:00Z' }
const google = {
  provider: 'google', user_id: confirmed.id,
  identity_data: { email_verified: true, email: 'Cliente@example.org' },
}

function auth(getUser: (jwt: string) => Promise<unknown>) {
  return { auth: { getUser } } as unknown as SupabaseClient
}
function check(user: unknown) {
  return requireUser(event, auth(async jwt => {
    assert.equal(jwt, token)
    return { data: { user }, error: null }
  }))
}
const unverified = { statusCode: 403, data: { code: 'email_unverified' } }

test('Acepta el correo confirmado tras enviar el enlace o una identidad Google verificada del titular', async () => {
  assert.equal(await check(email), confirmed.id)
  assert.equal(await check({ ...confirmed, identities: [google] }), confirmed.id)
})

test('Sin confirmación, sin correo o con autoconfirmación no se abre la cuenta', async () => {
  for (const user of [
    { ...email, email: undefined }, { ...email, email: 'no-es-un-correo' },
    { ...email, email_confirmed_at: null }, { ...email, email_confirmed_at: 'sí' },
    { ...confirmed, identities: [google], email_confirmed_at: null },
    confirmed, { ...confirmed, confirmation_sent_at: '2026-03-05T18:00:00Z' },
    { ...confirmed, user_metadata: { provider: 'google', email_verified: true, identities: [google] } },
  ]) await assert.rejects(check(user), unverified)
})

test('No valen identidades ajenas, de otro proveedor ni campos manipulados', async () => {
  for (const identity of [
    { ...google, user_id: randomUUID() }, { ...google, provider: 'email' },
    { ...google, identity_data: { email: 'otra@example.org', email_verified: true } },
    { ...google, identity_data: { email: confirmed.email, email_verified: 'true' } },
    { ...google, identity_data: { email: confirmed.email, email_verified: false } },
    { ...google, identity_data: null }, null,
  ]) await assert.rejects(check({ ...confirmed, identities: [identity] }), unverified)
})

test('Identidades inválidas, anónimas o rechazadas y errores de Auth fallan sin filtrar detalles', async () => {
  const denied = { statusCode: 401, data: { code: 'unauthorized' } }
  for (const user of [null, { ...email, is_anonymous: true }, { ...email, id: 'sin-uuid' }]) {
    await assert.rejects(check(user), denied)
  }
  await assert.rejects(requireUser(event, auth(async () => ({ data: { user: email }, error: { status: 401 } }))), denied)
  const unavailable = { statusCode: 503, data: { code: 'auth_unavailable' } }
  await assert.rejects(requireUser(event, auth(async () => ({ error: { status: 503 } }))), unavailable)
  await assert.rejects(requireUser(event, auth(async () => { throw Error('detalle privado') })), unavailable)
})
