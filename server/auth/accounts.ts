/**
 * Email + password sign-in for owners and managers, next to link + PIN (which stays for staff).
 *
 * Accounts live in Firebase Authentication (the company's Firebase project), so they can
 * later be the same accounts as Skipli Now if Skipli Now signs in through that project.
 * Which restaurant/member an account opens is kept in Firestore: logins/{uid}.
 *
 * Needs: FIREBASE_SERVICE_ACCOUNT (already set) and FIREBASE_WEB_API_KEY (Firebase console
 * → Project settings → General → Web API key), and Email/Password turned on in Firebase
 * console → Authentication → Sign-in method.
 */
import { createHash } from 'node:crypto'
import { ApiError } from '../../src/api/client'

export interface LoginLink {
  restaurantId: string
  userId: string
  email: string
  createdAt: string
}

const apiKey = () => process.env.FIREBASE_WEB_API_KEY?.trim()
export const accountsAvailable = () => !!apiKey() && !!process.env.FIREBASE_SERVICE_ACCOUNT?.trim()

const normalize = (email: unknown) => (typeof email === 'string' ? email.trim().toLowerCase() : '')
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200

/** Key for the wrong-password counter (server/data/pinGuard.ts); no email in the doc id. */
export const attemptKey = (email: unknown) => `login_${createHash('sha256').update(normalize(email)).digest('hex').slice(0, 32)}`

async function fs() {
  const { firestore } = await import('../data/firestoreStore')
  return firestore()
}
async function auth() {
  const [{ getAuth }, { firebaseApp }] = await Promise.all([import('firebase-admin/auth'), import('../data/firestoreStore')])
  return getAuth(firebaseApp())
}

function requireAvailable() {
  if (!accountsAvailable()) throw new ApiError('Email sign-in isn’t set up on this server yet.', 'unavailable')
}

/** Firebase Auth REST (the Admin SDK can't check a password). */
async function identity<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${encodeURIComponent(apiKey()!)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!res) throw new ApiError('Can’t reach the sign-in service. Please try again.', 'error')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const code = String(data?.error?.message ?? '').split(' ')[0]
    if (['EMAIL_NOT_FOUND', 'INVALID_PASSWORD', 'INVALID_LOGIN_CREDENTIALS', 'INVALID_EMAIL'].includes(code)) throw new ApiError('That email or password isn’t right.', 'wrong_password')
    if (code === 'USER_DISABLED') throw new ApiError('This account was turned off. Ask Skipli support.', 'forbidden')
    if (code === 'TOO_MANY_ATTEMPTS_TRY_LATER') throw new ApiError('Too many tries. Please wait a few minutes.', 'locked')
    console.error(`[accounts] ${method} failed: ${data?.error?.message ?? res.status}`)
    if (code === 'OPERATION_NOT_ALLOWED') throw new ApiError('Email sign-in is turned off in Firebase (Authentication → Sign-in method).', 'unavailable')
    throw new ApiError('Couldn’t sign in right now. Please try again.', 'error')
  }
  return data as T
}

/** Checks email + password; returns the account id. Throws 'wrong_password' when they don't match. */
export async function verifyPassword(email: unknown, password: unknown): Promise<string> {
  requireAvailable()
  const e = normalize(email)
  if (!validEmail(e) || typeof password !== 'string' || !password) throw new ApiError('Enter your email and password.', 'invalid')
  const r = await identity<{ localId: string }>('signInWithPassword', { email: e, password, returnSecureToken: true })
  return r.localId
}

/** Where this account signs in to, or null. */
export async function loginFor(uid: string): Promise<LoginLink | null> {
  if (!accountsAvailable()) return null
  const snap = await (await fs()).collection('logins').doc(uid).get()
  return snap.exists ? (snap.data() as LoginLink) : null
}

export async function loginOfMember(restaurantId: string, userId: string): Promise<(LoginLink & { uid: string }) | null> {
  if (!accountsAvailable()) return null
  const snap = await (await fs()).collection('logins').where('restaurantId', '==', restaurantId).where('userId', '==', userId).limit(1).get()
  return snap.empty ? null : { uid: snap.docs[0].id, ...(snap.docs[0].data() as LoginLink) }
}

/**
 * Lets this member sign in with email + password. A new email gets a new account; an
 * email that already has one (e.g. a Skipli Now account) must come with its password.
 */
export async function setUpLogin(restaurantId: string, userId: string, email: unknown, password: unknown): Promise<{ email: string }> {
  requireAvailable()
  const e = normalize(email)
  if (!validEmail(e)) throw new ApiError('Enter a valid email.', 'invalid')
  if (typeof password !== 'string' || password.length < 8) throw new ApiError('Use at least 8 characters for the password.', 'invalid')

  const a = await auth()
  let uid: string
  const existing = await a.getUserByEmail(e).catch(() => null)
  if (existing) {
    uid = await verifyPassword(e, password).catch((err) => {
      throw err instanceof ApiError && err.code === 'wrong_password' ? new ApiError('This email already has an account. Enter that account’s password.', 'wrong_password') : err
    })
  } else {
    uid = (await a.createUser({ email: e, password })).uid
  }

  const db = await fs()
  const ref = db.collection('logins').doc(uid)
  const taken = await ref.get()
  if (taken.exists) {
    const t = taken.data() as LoginLink
    if (t.restaurantId !== restaurantId || t.userId !== userId) throw new ApiError('This email already signs in to another Skipli Social member.', 'conflict')
  }
  // One email per member: drop an older one.
  const old = await loginOfMember(restaurantId, userId)
  const batch = db.batch()
  if (old && old.uid !== uid) batch.delete(db.collection('logins').doc(old.uid))
  batch.set(ref, { restaurantId, userId, email: e, createdAt: new Date().toISOString() } satisfies LoginLink)
  await batch.commit()
  return { email: e }
}

export async function removeLogin(restaurantId: string, userId: string) {
  const old = await loginOfMember(restaurantId, userId)
  if (old) await (await fs()).collection('logins').doc(old.uid).delete()
}

/** Sends Firebase's password-reset email. Says nothing about whether the email exists. */
export async function sendPasswordReset(email: unknown) {
  requireAvailable()
  const e = normalize(email)
  if (!validEmail(e)) throw new ApiError('Enter a valid email.', 'invalid')
  await identity('sendOobCode', { requestType: 'PASSWORD_RESET', email: e }).catch((err) => {
    // Unknown email: same answer as a known one.
    if (!(err instanceof ApiError && err.code === 'wrong_password')) throw err
  })
}
