import type { GoogleConnectResult } from '../../../server/google/oauth'
import { ApiError, type SocialApi } from '../client'
import type { ConnectCandidate } from '../types'

/**
 * Real "Continue with Google" for Google Business Profile channels.
 * The sign-in is real; if Google hasn't approved Business Profile API access for
 * this project yet, the sample locations are shown with a note.
 */
export function enableLiveGoogleSignIn(api: SocialApi, remember: (list: Omit<ConnectCandidate, 'connected'>[]) => Promise<void>) {
  const sampleAuthorize = api.accounts.authorize
  api.accounts.authorize = async (platform) => {
    if (platform !== 'google') return sampleAuthorize(platform)
    const g = await signInWithGoogle()
    const sample = await sampleAuthorize(platform) // also checks the user may connect channels
    const who = g.profile?.email
    if (g.apiStatus === 'ok') {
      const found = (g.locations ?? []).map((l) => ({
        id: `google:${l.id}`,
        platform: 'google' as const,
        name: l.title,
        handle: l.address || l.id,
        avatarUrl: g.profile?.picture ?? null,
        followers: 0,
      }))
      await remember(found)
      const accounts = await api.accounts.list()
      const candidates = found.map((c) => ({ ...c, connected: accounts.some((a) => a.platform === 'google' && a.handle === c.handle) }))
      return found.length
        ? { candidates, signedInAs: who }
        : { ...sample, signedInAs: who, notice: `No Business Profile locations were found for ${who}. Showing sample locations for the demo.` }
    }
    return {
      ...sample,
      signedInAs: who,
      notice:
        g.apiStatus === 'pending'
          ? 'Google is still reviewing Skipli’s access to Business Profile, so these are sample locations for now.'
          : 'Couldn’t load your Business Profile locations, so these are sample locations for now.',
    }
  }
}

function signInWithGoogle(): Promise<GoogleConnectResult> {
  const w = 500
  const h = 640
  const left = window.screenX + (window.outerWidth - w) / 2
  const top = window.screenY + (window.outerHeight - h) / 2
  const popup = window.open(`${import.meta.env.BASE_URL}api/auth/google/start`, 'skipli-google', `width=${w},height=${h},left=${left},top=${top}`)
  if (!popup) return Promise.reject(new ApiError('Your browser blocked the Google window. Allow pop-ups for this site and try again.', 'popup_blocked'))

  return new Promise((resolve, reject) => {
    const done = () => {
      window.removeEventListener('message', onMessage)
      clearInterval(watch)
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== 'skipli:google') return
      done()
      const r = e.data as GoogleConnectResult
      if (r.ok) resolve(r)
      else reject(new ApiError(r.error ?? 'Google sign-in failed.', 'google_auth'))
    }
    // The user closed the window without finishing.
    const watch = setInterval(() => {
      if (!popup.closed) return
      done()
      reject(new ApiError('Google sign-in was cancelled.', 'cancelled'))
    }, 600)
    window.addEventListener('message', onMessage)
  })
}
