import { ApiError, type SocialApi } from '../client'
import { readAsset } from '../files'
import type { ConnectCandidate } from '../types'

/**
 * SocialApi over the server (VITE_API_MODE=http): every call goes to /api/rpc and runs
 * the same app logic on the server against Firestore (see server/api.ts).
 * Who you are comes from the session cookie set when you opened your access link.
 */
export type HttpSocialApi = SocialApi & { rememberCandidates(list: Omit<ConnectCandidate, 'connected'>[]): Promise<void> }

const BASE = `${import.meta.env.BASE_URL}api/`
/** Several calls can fail at once when access ends; only the first reason is shown. */
let signedOutShown = false

async function call<T>(path: string, init?: { body?: unknown; method?: 'GET' | 'POST' }): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      method: init?.method ?? 'POST',
      headers: init?.body === undefined ? undefined : { 'content-type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError('Can’t reach Skipli. Check your connection and try again.', 'offline')
  }
  const data = await res.json().catch(() => null)
  if (res.status === 413) throw new ApiError('That file is too big to upload. Try a smaller photo or a shorter video.', 'too_large')
  if (!res.ok) {
    const err = new ApiError(data?.error ?? 'Something went wrong. Please try again.', data?.code ?? 'error')
    if (res.status === 401 && !signedOutShown) {
      signedOutShown = true
      window.dispatchEvent(new CustomEvent('skipli:signed-out', { detail: err.message }))
    }
    throw err
  }
  return data as T
}

const rpc =
  (method: string) =>
  (...args: unknown[]) => {
    // JSON turns a missing argument into null; drop trailing ones so defaults (e.g. list(query = {})) still apply.
    while (args.length && args[args.length - 1] === undefined) args.pop()
    return call('rpc', { body: { method, args } })
  }

/** { list: rpc('posts.list'), … } for the given method names. */
function group<K extends string>(ns: string, names: readonly K[]) {
  return Object.fromEntries(names.map((n) => [n, rpc(`${ns}.${n}`)])) as Record<K, (...args: any[]) => Promise<any>>
}

export function createHttpApi(): HttpSocialApi {
  return {
    session: {
      ...group('session', ['get', 'listUsers']),
      switchUser: () => Promise.reject(new ApiError('Switching users is only in the offline demo.', 'forbidden')),
      signOut: () => call<void>('access/signout'),
    },
    access: {
      ...group('access', ['list', 'create', 'renew', 'revoke']),
      lookup: (code) => call(`access/lookup?code=${encodeURIComponent(code)}`, { method: 'GET' }),
      redeem: async (code, pin) => {
        const session = await call<Awaited<ReturnType<SocialApi['access']['redeem']>>>('access/redeem', { body: { code, pin } })
        signedOutShown = false
        return session
      },
    },
    login: {
      signIn: async (email, password) => {
        const session = await call<Awaited<ReturnType<SocialApi['session']['get']>>>('login/signin', { body: { email, password } })
        signedOutShown = false
        return session
      },
      resetPassword: (email) => call('login/reset', { body: { email } }),
      status: () => call('login/status', { method: 'GET' }),
      setUp: (email, password) => call('login/setup', { body: { email, password } }),
      remove: () => call('login/remove'),
    },
    accounts: group('accounts', ['list', 'authorize', 'connect', 'reconnect', 'disconnect']),
    posts: group('posts', ['list', 'get', 'create', 'update', 'remove', 'duplicate', 'approve', 'requestChanges', 'retry', 'setPaused', 'cancel', 'reschedule']),
    campaigns: group('campaigns', ['list', 'create', 'update', 'remove']),
    media: {
      ...group('media', ['list', 'update', 'remove', 'listFolders', 'saveFolder', 'removeFolder', 'listTags']),
      upload: async (file, folderId) => {
        // Vercel refuses request bodies over 4.5 MB, and base64 adds a third: 3 MB is the most that fits.
        const asset = await readAsset(file, 3 * 1024 * 1024)
        const { url, ...rest } = asset
        return call('media/upload', { body: { ...rest, dataUrl: url, folderId } })
      },
    },
    templates: group('templates', ['list', 'save', 'setArchived', 'remove', 'listCategories', 'saveCategory', 'removeCategory']),
    comments: group('comments', ['list', 'inbox', 'reply']),
    insights: group('insights', ['account']),
    settings: group('settings', ['get', 'update']),
    notifications: group('notifications', ['list', 'markRead', 'markAllRead']),
    // Replaced by the real AI (LiveAi) in api/index.ts.
    ai: {
      generateCaptions: () => Promise.reject(new ApiError('AI is not set up.', 'ai_error')),
      chat: () => Promise.reject(new ApiError('AI is not set up.', 'ai_error')),
      planWeek: () => Promise.reject(new ApiError('AI is not set up.', 'ai_error')),
      suggestReplies: () => Promise.reject(new ApiError('AI is not set up.', 'ai_error')),
    },
    rememberCandidates: (list) => call('rpc', { body: { method: 'rememberCandidates', args: [list] } }),
  }
}
