/**
 * Where restaurants' data lives on the server.
 *
 * - Firestore when FIREBASE_SERVICE_ACCOUNT is set.
 * - A JSON file per restaurant under .data/ otherwise (local runs without Firebase).
 *
 * The app logic (src/api/mock/mockApi.ts) works on one in-memory `Db` per restaurant.
 * Stores load it whole and save only what changed. Every save bumps the restaurant's
 * revision, and only succeeds if nobody else saved in between, so several server
 * processes (Vercel, a laptop, Heroku dynos) can share one database safely.
 */
import type { Db } from '../../src/api/mock/seed'

export class ConflictError extends Error {
  constructor() {
    super('Someone else saved first')
  }
}

export interface RestaurantStore {
  readonly kind: 'firestore' | 'file'
  /** Current revision, or null if the restaurant doesn't exist. Cheap (one read). */
  revision(restaurantId: string): Promise<number | null>
  load(restaurantId: string): Promise<{ db: Db; rev: number } | null>
  /**
   * Writes the difference between `before` and `after` if the stored revision is still `rev`
   * (throws ConflictError otherwise). `before` null = create a new restaurant. Returns the new revision.
   */
  save(restaurantId: string, before: Db | null, after: Db, rev: number): Promise<number>
  /** Which restaurant an access link belongs to. */
  findLink(code: string): Promise<{ restaurantId: string } | null>
  /** Every restaurant id (the publishing job walks them). */
  listRestaurants(): Promise<string[]>
}

/** Collections of a restaurant, stored one document per item. */
export const COLLECTIONS = ['users', 'accounts', 'posts', 'campaigns', 'media', 'folders', 'templates', 'categories', 'comments', 'notifications', 'connectCandidates'] as const
export type CollectionName = (typeof COLLECTIONS)[number]

type Item = { id: string }

/** What changed in a list of items, by id. */
export function diffItems(before: Item[] = [], after: Item[] = []) {
  const old = new Map(before.map((x) => [x.id, JSON.stringify(x)]))
  const upserts = after.filter((x) => old.get(x.id) !== JSON.stringify(x))
  const keep = new Set(after.map((x) => x.id))
  const deletes = before.filter((x) => !keep.has(x.id)).map((x) => x.id)
  return { upserts, deletes }
}

/** Restaurant-level fields (everything that isn't a collection). The signed-in user is per request, never saved. */
export function headOf(db: Db) {
  return { version: db.version, restaurant: db.restaurant, settings: db.settings }
}

let store: Promise<RestaurantStore> | null = null

export function getStore(): Promise<RestaurantStore> {
  store ??= process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
    ? import('./firestoreStore').then((m) => m.createFirestoreStore())
    : import('./fileStore').then((m) => m.createFileStore())
  return store
}
