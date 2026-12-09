/**
 * Firestore layout
 *
 *   restaurants/{restaurantId}                    { version, restaurant, settings, rev }
 *   restaurants/{restaurantId}/{collection}/{id}  one document per user, post, media file, …
 *   accessLinks/{linkId}                          { ...link, restaurantId }  (top level: a link is
 *                                                  looked up by its code before anyone is signed in)
 *   pinAttempts/{code}                            wrong-PIN counter (server/data/pinGuard.ts)
 *
 * `rev` goes up on every save; saves run in a transaction that checks it.
 * Credentials: FIREBASE_SERVICE_ACCOUNT = the service account JSON (raw or base64).
 */
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type DocumentData, type DocumentReference, type Firestore } from 'firebase-admin/firestore'
import type { AccessLink } from '../../src/api/types'
import type { Db } from '../../src/api/mock/seed'
import { COLLECTIONS, ConflictError, diffItems, headOf, type RestaurantStore } from './store'

export function firebaseApp(): App {
  const existing = getApps()[0]
  if (existing) return existing
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT!.trim()
  const json = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
  return initializeApp({ credential: cert(json), storageBucket: process.env.FIREBASE_STORAGE_BUCKET?.trim() || undefined })
}

let db: Firestore | null = null
export function firestore(): Firestore {
  if (!db) {
    db = getFirestore(firebaseApp())
    db.settings({ ignoreUndefinedProperties: true })
  }
  return db
}

/** What batches and transactions have in common. */
type Writer = { set(ref: DocumentReference, data: DocumentData): unknown; delete(ref: DocumentReference): unknown }

/** Most writes one transaction may hold (Firestore allows 500; one is the revision). */
const TX_LIMIT = 480

export function createFirestoreStore(): RestaurantStore {
  const fs = firestore()
  console.log('[data] Using Firestore')

  return {
    kind: 'firestore',

    async revision(id) {
      const head = await fs.collection('restaurants').doc(id).get()
      return head.exists ? ((head.get('rev') as number | undefined) ?? 0) : null
    },

    async load(id) {
      const ref = fs.collection('restaurants').doc(id)
      const [head, links, ...cols] = await Promise.all([
        ref.get(),
        fs.collection('accessLinks').where('restaurantId', '==', id).get(),
        ...COLLECTIONS.map((c) => ref.collection(c).get()),
      ])
      if (!head.exists) return null
      const { rev = 0, ...fields } = head.data() as Pick<Db, 'version' | 'restaurant' | 'settings'> & { rev?: number }
      const out = { ...fields, currentUserId: '' } as Db
      COLLECTIONS.forEach((c, i) => ((out as unknown as Record<string, unknown[]>)[c] = cols[i].docs.map((d) => d.data())))
      out.accessLinks = links.docs.map((d) => {
        const { restaurantId: _r, ...link } = d.data()
        return link as AccessLink
      })
      return { db: out, rev }
    },

    async save(id, before, after, rev) {
      const ref = fs.collection('restaurants').doc(id)
      const writes: ((w: Writer) => void)[] = []
      for (const c of COLLECTIONS) {
        const { upserts, deletes } = diffItems(before?.[c] as { id: string }[] | undefined, after[c] as { id: string }[] | undefined)
        for (const x of upserts) writes.push((w) => void w.set(ref.collection(c).doc(x.id), x))
        for (const d of deletes) writes.push((w) => void w.delete(ref.collection(c).doc(d)))
      }
      const links = diffItems(before?.accessLinks, after.accessLinks)
      for (const x of links.upserts) writes.push((w) => void w.set(fs.collection('accessLinks').doc(x.id), { ...x, restaurantId: id }))
      for (const d of links.deletes) writes.push((w) => void w.delete(fs.collection('accessLinks').doc(d)))

      // A new restaurant (bootstrap) can be big: plain batches, then the head doc last.
      if (!before) {
        if ((await ref.get()).exists) throw new ConflictError()
        for (let i = 0; i < writes.length; i += TX_LIMIT) {
          const batch = fs.batch()
          writes.slice(i, i + TX_LIMIT).forEach((w) => w(batch as unknown as Writer))
          await batch.commit()
        }
        await ref.set({ ...headOf(after), rev: 1 })
        return 1
      }
      if (writes.length > TX_LIMIT) throw new Error(`Too many changes in one save (${writes.length})`)
      return fs.runTransaction(async (tx) => {
        const head = await tx.get(ref)
        const current = (head.get('rev') as number | undefined) ?? 0
        if (!head.exists || current !== rev) throw new ConflictError()
        writes.forEach((w) => w(tx as unknown as Writer))
        tx.set(ref, { ...headOf(after), rev: current + 1 })
        return current + 1
      })
    },

    async listRestaurants() {
      // select() with no fields: ids only, no document data.
      const snap = await fs.collection('restaurants').select().get()
      return snap.docs.map((d) => d.id)
    },

    async findLink(code) {
      const snap = await fs.collection('accessLinks').where('code', '==', code).limit(1).get()
      return snap.empty ? null : { restaurantId: snap.docs[0].get('restaurantId') as string }
    },
  }
}
