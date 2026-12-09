/**
 * Wrong-PIN limit shared by every server process: 5 wrong PINs on one link, then a
 * 10-minute pause. Kept in Firestore (pinAttempts/{code}) so it holds on Vercel, where
 * each request may hit a different instance; in memory for local runs without Firebase.
 */
import { ApiError } from '../../src/api/client'

const MAX = 5
const PAUSE_MS = 10 * 60_000
const LOCKED = 'Too many wrong PINs. Try again in 10 minutes or ask the owner for a new one.'
const memory = new Map<string, { count: number; until: number }>()

const useFirestore = () => !!process.env.FIREBASE_SERVICE_ACCOUNT?.trim()

async function docRef(code: string) {
  const { firestore } = await import('./firestoreStore')
  return firestore().collection('pinAttempts').doc(code)
}

async function read(code: string) {
  if (!useFirestore()) return memory.get(code) ?? { count: 0, until: 0 }
  const snap = await (await docRef(code)).get()
  return (snap.data() as { count: number; until: number } | undefined) ?? { count: 0, until: 0 }
}

async function write(code: string, v: { count: number; until: number } | null) {
  if (!useFirestore()) return void (v ? memory.set(code, v) : memory.delete(code))
  const ref = await docRef(code)
  await (v ? ref.set(v) : ref.delete())
}

export const pinGuard = {
  /** Throws while the link is paused. */
  async check(code: string, lockedMessage = LOCKED) {
    const s = await read(code)
    if (s.until > Date.now()) throw new ApiError(lockedMessage, 'locked')
  },
  /** Records a wrong PIN; returns how many tries are left (0 = now paused). */
  async fail(code: string) {
    const s = await read(code)
    const count = (s.until && s.until <= Date.now() ? 0 : s.count) + 1
    await write(code, count >= MAX ? { count: 0, until: Date.now() + PAUSE_MS } : { count, until: 0 })
    return Math.max(0, MAX - count)
  },
  async clear(code: string) {
    await write(code, null)
  },
}
