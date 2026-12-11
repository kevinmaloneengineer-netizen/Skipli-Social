/**
 * The app's data API (VITE_API_MODE=http).
 *
 *   POST /api/rpc              { method: 'posts.create', args: [...] }  → result   (signed in)
 *   POST /api/media/upload     { name, type, width, height, sizeBytes, dataUrl, folderId } (signed in)
 *   GET  /api/access/lookup?code=…   who an access link is for (public)
 *   POST /api/access/redeem    { code, pin } → signs in (public)
 *   POST /api/access/signout
 *   POST /api/login/signin     { email, password } → signs in (public; owners and managers who set it up)
 *   POST /api/login/reset      { email } → password-reset email (public)
 *   GET  /api/login/status     this member's email sign-in, if any (signed in)
 *   POST /api/login/setup      { email, password } (signed in, owners and managers)
 *   POST /api/login/remove     (signed in)
 *
 * The same app logic as the browser demo (src/api/mock/mockApi.ts) runs here, per
 * restaurant, against Firestore. The browser never says who it is: the signed cookie does.
 */
import { ApiError } from '../src/api/client'
import type { MockSocialApi } from '../src/api/mock/mockApi'
import type { MediaAsset } from '../src/api/types'
import { accountsAvailable, attemptKey, loginFor, loginOfMember, removeLogin, sendPasswordReset, setUpLogin, verifyPassword } from './auth/accounts'
import { storeMediaFile, UPLOAD_LIMIT } from './data/media'
import { pinGuard } from './data/pinGuard'
import { withRestaurant } from './data/restaurants'
import { getStore } from './data/store'
import { clearSessionCookie, readSession, sessionCookie, type SessionData } from './session'

/** Everything the app may call. Not here on purpose: session.switchUser (demo only), ai.* (own routes), media.upload (below). */
const METHODS = new Set([
  'session.get', 'session.listUsers',
  'access.list', 'access.create', 'access.renew', 'access.revoke',
  'accounts.list', 'accounts.authorize', 'accounts.connect', 'accounts.reconnect', 'accounts.disconnect',
  'posts.list', 'posts.get', 'posts.create', 'posts.update', 'posts.remove', 'posts.duplicate', 'posts.approve', 'posts.requestChanges', 'posts.retry', 'posts.setPaused', 'posts.cancel', 'posts.reschedule',
  'campaigns.list', 'campaigns.create', 'campaigns.update', 'campaigns.remove',
  'media.list', 'media.update', 'media.remove', 'media.listFolders', 'media.saveFolder', 'media.removeFolder', 'media.listTags',
  'templates.list', 'templates.save', 'templates.setArchived', 'templates.remove', 'templates.listCategories', 'templates.saveCategory', 'templates.removeCategory',
  'comments.list', 'comments.inbox', 'comments.reply',
  'insights.account',
  'settings.get', 'settings.update',
  'notifications.list', 'notifications.markRead', 'notifications.markAllRead',
  'rememberCandidates',
])

const json = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data ?? null), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

const fail = (e: unknown, request: Request) => {
  if (e instanceof ApiError) {
    const status = e.code === 'unauthenticated' ? 401 : e.code === 'forbidden' ? 403 : e.code === 'not_found' ? 404 : e.code === 'locked' ? 429 : e.code === 'conflict' ? 409 : e.code === 'unavailable' ? 503 : 400
    return json(status, { error: e.message, code: e.code }, status === 401 ? { 'set-cookie': clearSessionCookie(request) } : {})
  }
  console.error('[api]', e)
  return json(500, { error: 'Something went wrong on our side. Please try again.', code: 'server' })
}

async function body(request: Request, limit = 1024 * 1024): Promise<any> {
  const text = await request.text()
  if (text.length > limit) throw new ApiError('That’s too big to send.', 'too_large')
  try {
    return JSON.parse(text || '{}')
  } catch {
    throw new ApiError('Invalid request.', 'invalid')
  }
}

/** Runs `fn` as the signed-in member, after checking their access link (or email sign-in) still works. */
async function signedIn<T>(request: Request, fn: (core: MockSocialApi, s: SessionData) => Promise<T> | T): Promise<T> {
  const s = readSession(request)
  if (!s) throw new ApiError('Please sign in with your access link.', 'unauthenticated')
  if (s.a) {
    const login = await loginFor(s.a)
    if (!login || login.restaurantId !== s.r || login.userId !== s.u) throw new ApiError('Email sign-in was turned off for your account. Sign in again.', 'unauthenticated')
  }
  return withRestaurant(s.r, (core) => {
    if (!s.a) {
      const link = core.activeLink(s.l)
      if (!link || link.userId !== s.u) throw new ApiError('Your access link was turned off or replaced. Ask the owner for a new one.', 'unauthenticated')
    }
    core.actAs(s.u)
    return fn(core, s)
  })
}

async function restaurantOf(code: unknown): Promise<string> {
  if (typeof code !== 'string' || !/^[\w-]{10,40}$/.test(code)) throw new ApiError('This access link is no longer active. Ask the owner for a new one.', 'not_found')
  const hit = await (await getStore()).findLink(code)
  if (!hit) throw new ApiError('This access link is no longer active. Ask the owner for a new one.', 'not_found')
  return hit.restaurantId
}

export async function handleApi(path: string, request: Request): Promise<Response> {
  try {
    if (path === 'rpc' && request.method === 'POST') {
      const { method, args = [] } = await body(request)
      if (typeof method !== 'string' || !METHODS.has(method) || !Array.isArray(args)) throw new ApiError('Unknown action.', 'invalid')
      const result = await signedIn(request, (core) => {
        if (method === 'rememberCandidates') return core.rememberCandidates(args[0])
        const [ns, fn] = method.split('.')
        const target = (core as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>)[ns]
        return target[fn](...args)
      })
      return json(200, result)
    }

    if (path === 'media/upload' && request.method === 'POST') {
      const b = await body(request, UPLOAD_LIMIT * 1.4)
      const asset = await signedIn(request, async (core, s) => {
        if (typeof b.dataUrl !== 'string' || typeof b.name !== 'string' || (b.type !== 'image' && b.type !== 'video')) throw new ApiError('This file could not be read.', 'invalid')
        const url = await storeMediaFile(s.r, b.dataUrl, b.name)
        const file: Pick<MediaAsset, 'name' | 'url' | 'type' | 'width' | 'height' | 'sizeBytes'> = {
          name: b.name.slice(0, 200),
          url,
          type: b.type,
          width: Number(b.width) || 1080,
          height: Number(b.height) || 1080,
          sizeBytes: Number(b.sizeBytes) || 0,
        }
        return core.addMedia(file, typeof b.folderId === 'string' ? b.folderId : null)
      })
      return json(200, asset)
    }

    if (path === 'access/lookup' && request.method === 'GET') {
      const code = new URL(request.url).searchParams.get('code')
      const restaurantId = await restaurantOf(code)
      return json(200, await withRestaurant(restaurantId, (core) => core.access.lookup(code!)))
    }

    if (path === 'access/redeem' && request.method === 'POST') {
      const { code, pin } = await body(request)
      const [restaurantId] = await Promise.all([restaurantOf(code), pinGuard.check(code)])
      let signedIn
      try {
        signedIn = await withRestaurant(restaurantId, async (core) => {
          if (typeof pin !== 'string') throw new ApiError('Enter your PIN.', 'invalid')
          const session = await core.access.redeem(code, pin)
          return { session, linkId: core.linkIdFor(code)! }
        })
      } catch (e) {
        if (!(e instanceof ApiError) || (e.code !== 'wrong_pin' && e.code !== 'locked')) throw e
        // The shared counter decides (one server process alone can't see every attempt).
        const left = await pinGuard.fail(code)
        throw left
          ? new ApiError(`That PIN isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.`, 'wrong_pin')
          : new ApiError('Too many wrong PINs. Try again in 10 minutes or ask the owner for a new one.', 'locked')
      }
      await pinGuard.clear(code)
      const { session, linkId } = signedIn
      return json(200, session, { 'set-cookie': sessionCookie(request, { r: restaurantId, u: session.user.id, l: linkId }) })
    }

    if (path === 'login/signin' && request.method === 'POST') {
      const { email, password } = await body(request)
      const key = attemptKey(email)
      const LOCKED = 'Too many wrong passwords. Try again in 10 minutes or reset your password.'
      await pinGuard.check(key, LOCKED)
      let uid: string
      try {
        uid = await verifyPassword(email, password)
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== 'wrong_password') throw e
        const left = await pinGuard.fail(key)
        throw left ? e : new ApiError(LOCKED, 'locked')
      }
      await pinGuard.clear(key)
      const login = await loginFor(uid)
      if (!login) throw new ApiError('This account isn’t linked to a restaurant in Skipli Social yet. Open your access link once and turn on email sign-in in Settings.', 'not_found')
      const session = await withRestaurant(login.restaurantId, (core) => {
        core.actAs(login.userId)
        return core.session.get()
      })
      return json(200, session, { 'set-cookie': sessionCookie(request, { r: login.restaurantId, u: login.userId, l: '', a: uid }) })
    }

    if (path === 'login/reset' && request.method === 'POST') {
      const { email } = await body(request)
      await sendPasswordReset(email)
      return json(200, { ok: true })
    }

    if (path === 'login/status' && request.method === 'GET') {
      const s = await signedIn(request, (_core, s) => s)
      const login = await loginOfMember(s.r, s.u)
      return json(200, { available: accountsAvailable(), email: login?.email ?? null })
    }

    if (path === 'login/setup' && request.method === 'POST') {
      const { email, password } = await body(request)
      const s = await signedIn(request, async (core, s) => {
        const me = await core.session.get()
        if (me.user.role === 'staff') throw new ApiError('Email sign-in is for owners and managers. Staff use their link and PIN.', 'forbidden')
        return s
      })
      return json(200, await setUpLogin(s.r, s.u, email, password))
    }

    if (path === 'login/remove' && request.method === 'POST') {
      const s = await signedIn(request, (_core, s) => s)
      await removeLogin(s.r, s.u)
      // Signed in with that email? That session ends too.
      return json(200, { ok: true }, s.a ? { 'set-cookie': clearSessionCookie(request) } : {})
    }

    if (path === 'access/signout' && request.method === 'POST') return json(200, { ok: true }, { 'set-cookie': clearSessionCookie(request) })

    return json(404, { error: 'Not found', code: 'not_found' })
  } catch (e) {
    return fail(e, request)
  }
}
