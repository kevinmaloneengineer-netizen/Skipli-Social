/**
 * Sign-in session: an HttpOnly cookie holding { restaurant, user, access link or sign-in
 * account }, signed with SESSION_SECRET. Turning off or renewing a member's link (or
 * removing their email sign-in) ends their session, because every request checks it.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export interface SessionData {
  /** restaurant id */
  r: string
  /** user id */
  u: string
  /** access link id ('' when signed in with email + password) */
  l: string
  /** sign-in account id (Firebase Auth uid) when signed in with email + password */
  a?: string
}

const COOKIE = 'skipli_session'
const MAX_AGE_S = 60 * 60 * 24 * 30

let devSecret: string | null = null
function secret(): string {
  const s = process.env.SESSION_SECRET?.trim()
  if (s) return s
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET must be set in production')
  // Local runs: a fixed-per-process secret (restarting the dev server signs everyone out).
  devSecret ??= randomBytes(32).toString('hex')
  return devSecret
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export function readSession(request: Request): SessionData | null {
  const raw = request.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
  if (!raw) return null
  const [payload, mac] = raw.split('.')
  if (!payload || !mac) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(mac)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionData & { exp: number }
    return data.exp > Date.now() / 1000 ? { r: data.r, u: data.u, l: data.l ?? '', ...(data.a ? { a: data.a } : {}) } : null
  } catch {
    return null
  }
}

const secure = (request: Request) => new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'

export function sessionCookie(request: Request, data: SessionData): string {
  const payload = Buffer.from(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + MAX_AGE_S })).toString('base64url')
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_S}${secure(request) ? '; Secure' : ''}`
}

export function clearSessionCookie(request: Request): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(request) ? '; Secure' : ''}`
}
