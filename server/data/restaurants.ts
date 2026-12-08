/**
 * Runs the app logic against one restaurant's data.
 *
 * Each process keeps the restaurants it has seen in memory. Before every request it
 * reads the stored revision (one cheap read) and reloads only if someone else saved.
 * Saves are checked against that revision; if another process saved first, the
 * request runs again on fresh data. Safe with several processes (Vercel, Heroku dynos,
 * a laptop) on one database.
 */
import { ApiError } from '../../src/api/client'
import { MockSocialApi } from '../../src/api/mock/mockApi'
import { DB_VERSION, type Db } from '../../src/api/mock/seed'
import { ConflictError, getStore } from './store'

const cache = new Map<string, { db: Db; rev: number }>()
const queues = new Map<string, Promise<unknown>>()

/** One request at a time per restaurant in this process, so two saves never cross. */
function serial<T>(restaurantId: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(restaurantId) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(fn)
  queues.set(restaurantId, next)
  return next.finally(() => {
    if (queues.get(restaurantId) === next) queues.delete(restaurantId)
  })
}

async function current(restaurantId: string) {
  const store = await getStore()
  const rev = await store.revision(restaurantId)
  if (rev === null) throw new ApiError('This restaurant no longer exists.', 'unauthenticated')
  const hit = cache.get(restaurantId)
  if (hit && hit.rev === rev) return hit
  const loaded = await store.load(restaurantId)
  if (!loaded) throw new ApiError('This restaurant no longer exists.', 'unauthenticated')
  if (loaded.db.version !== DB_VERSION) throw new ApiError('This restaurant’s data needs an update. Ask Skipli support.', 'error')
  loaded.db.accessLinks ??= []
  cache.set(restaurantId, loaded)
  return loaded
}

/**
 * Calls `fn` with the app logic bound to this restaurant and saves whatever it changed.
 * `fn` may run twice (if another process saved at the same moment), so it must only
 * change things through `core`.
 */
export function withRestaurant<T>(restaurantId: string, fn: (core: MockSocialApi) => Promise<T> | T): Promise<T> {
  return serial(restaurantId, async () => {
    const store = await getStore()
    for (let attempt = 0; ; attempt++) {
      const hit = await current(restaurantId)
      const before = structuredClone(hit.db)
      let latest: Db | null = null
      const core = new MockSocialApi({ load: () => structuredClone(before), save: (db) => void (latest = db) }, false)

      let result: T | undefined
      let error: unknown = null
      try {
        result = await fn(core)
      } catch (e) {
        error = e // still save: the publishing queue may have changed things first
      }

      if (latest) {
        const after: Db = latest
        try {
          const rev = await store.save(restaurantId, before, after, hit.rev)
          cache.set(restaurantId, { db: structuredClone(after), rev })
        } catch (e) {
          cache.delete(restaurantId)
          if (e instanceof ConflictError && attempt < 5) {
            // Back off a little (random, growing) so two busy processes stop colliding.
            await new Promise((r) => setTimeout(r, (40 + Math.random() * 120) * (attempt + 1)))
            continue
          }
          console.error(`[data] save failed for ${restaurantId}:`, e instanceof Error ? e.message : e)
          throw new ApiError(e instanceof ConflictError ? 'Someone else just changed this. Please try again.' : 'Couldn’t save your changes. Please try again.', 'save_failed')
        }
      }
      if (error) throw error
      return result as T
    }
  })
}

/** Creates a restaurant from data (bootstrap). Fails if it already exists. */
export async function createRestaurant(db: Db) {
  const store = await getStore()
  await store.save(db.restaurant.id, null, db, 0)
}
