import type { SocialApi } from './client'
import { MockSocialApi } from './mock/mockApi'

/**
 * The one place that decides where data comes from.
 * When the backend is ready: add `HttpSocialApi implements SocialApi` and
 * return it here when VITE_API_MODE === 'http'. No screen changes needed.
 */
function createApi(): SocialApi {
  const mode = import.meta.env.VITE_API_MODE ?? 'mock'
  switch (mode) {
    case 'mock':
    default: {
      const mock = new MockSocialApi()
      // Handy while demoing: window.skipliSocial.reset() restores the sample restaurant.
      ;(window as unknown as { skipliSocial: unknown }).skipliSocial = {
        reset: () => {
          mock.reset()
          location.reload()
        },
      }
      return mock
    }
  }
}

export const api: SocialApi = createApi()
export { ApiError } from './client'
export type { SocialApi } from './client'
