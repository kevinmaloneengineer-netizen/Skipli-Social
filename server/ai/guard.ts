/**
 * Who may use the AI routes, and how much.
 *
 * With the real backend (Firestore), only signed-in members can call /api/ai/*, and each
 * restaurant gets HOURLY_LIMIT AI calls per hour, counted in Firestore (aiUsage/{restaurant}_{hour})
 * so the limit holds across Vercel instances. Local runs without Firebase (the offline demo)
 * stay open but are limited per visitor in memory.
 */
import { createHash } from 'node:crypto'
import { readSession } from '../session'

export const HOURLY_LIMIT = 120
const MAX_TEXT = 4000

const memory = new Map<string, number>()
const useFirestore = () => !!process.env.FIREBASE_SERVICE_ACCOUNT?.trim()

export class AiGuardError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Throws AiGuardError when the caller isn't signed in or the restaurant is over its hourly limit. */
export async function guardAi(request: Request): Promise<void> {
  const session = readSession(request)
  if (useFirestore() && !session) throw new AiGuardError('Please sign in to use Skipli AI.', 401)
  const who = session?.r ?? `ip_${createHash('sha256').update(request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local').digest('hex').slice(0, 16)}`
  const key = `${who}_${new Date().toISOString().slice(0, 13).replace(/\D/g, '')}`
  if ((await count(key)) > HOURLY_LIMIT) throw new AiGuardError('You’ve used Skipli AI a lot this hour. Please try again a bit later.', 429)
}

async function count(key: string): Promise<number> {
  if (!useFirestore()) {
    const n = (memory.get(key) ?? 0) + 1
    memory.set(key, n)
    if (memory.size > 5000) memory.clear()
    return n
  }
  const { firestore } = await import('../data/firestoreStore')
  const { FieldValue } = await import('firebase-admin/firestore')
  const ref = firestore().collection('aiUsage').doc(key)
  await ref.set({ count: FieldValue.increment(1), at: Date.now() }, { merge: true })
  return ((await ref.get()).data()?.count as number | undefined) ?? 1
}

/** Cuts every free-text field the browser sends, so one request can't carry a novel. */
export function clampBody(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > MAX_TEXT ? value.slice(0, MAX_TEXT) : value
  if (depth > 8 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 40).map((v) => clampBody(v, depth + 1))
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, clampBody(v, depth + 1)]))
}
