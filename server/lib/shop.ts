import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createError, getHeader, readRawBody, setHeader, type H3Event } from 'h3'
import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export function failure(statusCode: number, code: string) {
  // Nunca se reenvían objetos Error, tokens, mensajes SQL o contenido de Stripe.
  return createError({ statusCode, statusMessage: code, data: { code } })
}

export function privateResponse(event: H3Event) {
  setHeader(event, 'Cache-Control', 'private, no-store, max-age=0')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Referrer-Policy', 'no-referrer')
}

export function secret(key: string) {
  const value = process.env[key]?.trim()
  if (!value) throw failure(503, 'not_configured')
  return value
}

export function trustedOrigin(input: string): string {
  const url = URL.parse(input)
  if (url && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    return url.origin
  }
  throw failure(503, 'not_configured')
}

export function serviceDatabase(options: { settlement?: true } = {}) {
  // La demo nunca accede a datos de clientes. Las confirmaciones de pagos previos se atienden siempre.
  if (!options.settlement && process.env.NUXT_PUBLIC_MODE !== 'test') throw failure(503, 'not_configured')
  // Un cliente sin sesión por petición. El token del comprador jamás sustituye la clave de servicio.
  const url = trustedOrigin(secret('SUPABASE_URL'))
  const key = secret('SUPABASE_SERVICE_ROLE_KEY')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(10_000)
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
        return fetch(input, { ...init, signal, redirect: 'error' })
      },
    },
  })
}

function bearer(event: H3Event) {
  const match = getHeader(event, 'authorization')?.match(/^Bearer ([A-Za-z0-9._~+\/-]{1,8192}=*)$/i)
  if (!match?.[1]) throw failure(401, 'unauthorized')
  return match[1]
}

export function requireScheduler(event: H3Event) {
  const expected = Buffer.from(secret('RECONCILE_SECRET'))
  const provided = Buffer.from(bearer(event))
  if (expected.length < 32 || expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw failure(401, 'unauthorized')
  }
}

const authTimestamp = z.iso.datetime({ offset: true })

export async function requireUser(event: H3Event, db: SupabaseClient): Promise<string> {
  const jwt = bearer(event)
  const result = await db.auth.getUser(jwt).catch(() => { throw failure(503, 'auth_unavailable') })
  if ((result.error?.status ?? 0) >= 500) throw failure(503, 'auth_unavailable')
  const user = result.data?.user
  if (result.error || !user || user.is_anonymous || !z.uuid().safeParse(user.id).success) {
    throw failure(401, 'unauthorized')
  }
  // Supabase puede marcar un correo como confirmado de forma automática. Exigimos
  // además el envío previo del enlace o una identidad Google verificada por Auth.
  const email = z.email().safeParse(user.email)
  const confirmed = authTimestamp.safeParse(user.email_confirmed_at)
  if (!email.success || !confirmed.success) throw failure(403, 'email_unverified')
  const sent = authTimestamp.safeParse(user.confirmation_sent_at)
  const byEmail = sent.success && Date.parse(sent.data) <= Date.parse(confirmed.data)
  const byGoogle = Array.isArray(user.identities) && user.identities.some(identity => {
    const data = identity?.identity_data
    return identity?.provider === 'google' && identity.user_id === user.id &&
      data?.email_verified === true && typeof data.email === 'string' &&
      data.email.toLowerCase() === email.data.toLowerCase()
  })
  if (!byEmail && !byGoogle) throw failure(403, 'email_unverified')
  return user.id
}

// Node recibe Content-Length de fetch/Stripe. Requerirlo evita acumular cuerpos chunked sin límite.
// El proxy debe aplicar los mismos topes y preservar los bytes del webhook.
export async function limitedBytes(event: H3Event, maxBytes: number) {
  const size = Number(getHeader(event, 'content-length'))
  if (!Number.isSafeInteger(size) || size <= 0 || getHeader(event, 'transfer-encoding')) {
    throw failure(411, 'length_required')
  }
  if (size > maxBytes) throw failure(413, 'body_too_large')
  if (getHeader(event, 'content-encoding') && getHeader(event, 'content-encoding') !== 'identity') {
    throw failure(415, 'content_encoding')
  }
  const bytes = await readRawBody(event, false).catch(() => undefined)
  if (!bytes || bytes.length !== size) throw failure(400, 'invalid_input')
  return bytes
}

export async function parseBody<S extends z.ZodType>(
  event: H3Event, schema: S, maxBytes = 32_768,
): Promise<z.output<S>> {
  if (getHeader(event, 'content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    throw failure(415, 'json_required')
  }
  const bytes = await limitedBytes(event, maxBytes)
  let json: unknown
  try { json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
  catch { throw failure(400, 'invalid_input') }
  const result = schema.safeParse(json)
  if (!result.success) throw failure(400, 'invalid_input')
  return result.data
}

const errors = new Map<string, number>([
  ['forbidden', 403], ['invalid_input', 400], ['maintenance', 503], ['stock', 409],
  ['coupon', 409], ['conflict', 409], ['unavailable', 409], ['payment_conflict', 409],
  ['too_many_pending', 429], ['not_found', 404],
])

export async function callRpc<T = unknown>(
  db: SupabaseClient, name: string, params: Record<string, unknown> = {},
): Promise<T> {
  const result = await Promise.resolve(db.rpc(name, params)).catch(() => { throw failure(503, 'db_unavailable') })
  if (result.error) {
    const { message, code } = result.error
    const status = code === 'P0001' && errors.get(message)
    if (status) throw failure(status, message)
    throw failure(503, 'db_unavailable')
  }
  return result.data as T
}
