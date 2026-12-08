import type { SocialApi } from './client'
import { MockSocialApi } from './mock/mockApi'
import { createHttpApi } from './http/httpApi'
import { LiveAi } from './live/liveAi'
import { enableLiveGoogleSignIn } from './live/liveGoogle'

/**
 * The one place that decides where data comes from (VITE_API_MODE):
 * - mock (default): offline demo, data in this browser's localStorage.
 * - http: the real server (server/api.ts) with Firestore; people sign in with an access link + PIN.
 * Screens never know which one they talk to.
 */
export const API_MODE: 'mock' | 'http' = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock'

function createApi(): SocialApi {
  const googleLive = import.meta.env.VITE_GOOGLE_MODE === 'live'

  if (API_MODE === 'http') {
    const http = createHttpApi()
    http.ai = new LiveAi(http).ai
    if (googleLive) enableLiveGoogleSignIn(http, http.rememberCandidates)
    return http
  }

  const mock = new MockSocialApi()
  // Handy while demoing: window.skipliSocial.reset() restores the sample restaurant.
  ;(window as unknown as { skipliSocial: unknown }).skipliSocial = {
    reset: () => {
      mock.reset()
      location.reload()
    },
  }
  // AI: "live" calls the real models through /api/ai/*; "mock" keeps the offline demo answers.
  if (import.meta.env.VITE_AI_MODE === 'live') mock.ai = new LiveAi(mock).ai
  // Google Business: "live" opens the real Google sign-in (needs GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on the server).
  if (googleLive) enableLiveGoogleSignIn(mock, (list) => mock.rememberCandidates(list))
  return mock
}

export const api: SocialApi = createApi()
export { ApiError } from './client'
export type { SocialApi } from './client'
