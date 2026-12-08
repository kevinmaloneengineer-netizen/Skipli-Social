/**
 * "Continue with Google" for Google Business Profile channels.
 *
 *   GET /api/auth/google/start     → redirects to Google's sign-in (opened in a popup)
 *   GET /api/auth/google/callback  → swaps the code for a token, reads the profile and
 *                                    Business Profile locations, posts the result back
 *                                    to the app window and closes the popup.
 *
 * Keys: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (server only). The redirect URI is
 * <this site>/api/auth/google/callback and must be listed on the OAuth client.
 *
 * Demo scope: tokens are used once and not stored. Scheduled posting needs a backend
 * that keeps a refresh token per restaurant (request access_type=offline then).
 */

export interface GoogleLocation {
  /** "locations/123" */
  id: string
  title: string
  address: string
}

export interface GoogleConnectResult {
  type: 'skipli:google'
  ok: boolean
  error?: string
  profile?: { email: string; name: string; picture: string | null }
  /** ok: locations listed. pending: Google hasn't approved Business Profile API access for this project yet. */
  apiStatus?: 'ok' | 'pending' | 'error'
  locations?: GoogleLocation[]
}

const SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/business.manage']
const STATE_COOKIE = 'skipli_g_state'
const env = (k: string) => process.env[k]?.trim() || undefined

export async function handleGoogleAuth(action: string, request: Request): Promise<Response> {
  if (request.method !== 'GET') return new Response('Use GET.', { status: 405 })
  const clientId = env('GOOGLE_CLIENT_ID')
  const clientSecret = env('GOOGLE_CLIENT_SECRET')
  if (!clientId || !clientSecret) return finish({ type: 'skipli:google', ok: false, error: 'Google sign-in is not set up: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local and restart.' })

  const url = new URL(request.url)
  const redirectUri = env('GOOGLE_REDIRECT_URI') ?? `${url.origin}/api/auth/google/callback`

  if (action === 'start') {
    const state = crypto.randomUUID()
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    auth.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES.join(' '),
      state,
      prompt: 'select_account',
      include_granted_scopes: 'true',
    }).toString()
    return new Response(null, {
      status: 302,
      headers: {
        location: auth.toString(),
        'set-cookie': `${STATE_COOKIE}=${state}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${url.protocol === 'https:' ? '; Secure' : ''}`,
      },
    })
  }

  if (action === 'callback') {
    const clear = `${STATE_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`
    const denied = url.searchParams.get('error')
    if (denied) return finish({ type: 'skipli:google', ok: false, error: denied === 'access_denied' ? 'Sign-in was cancelled.' : `Google said: ${denied}` }, clear)
    const state = url.searchParams.get('state')
    const cookieState = request.headers.get('cookie')?.match(new RegExp(`${STATE_COOKIE}=([\\w-]+)`))?.[1]
    if (!state || state !== cookieState) return finish({ type: 'skipli:google', ok: false, error: 'Sign-in expired. Please try again.' }, clear)
    const code = url.searchParams.get('code')
    if (!code) return finish({ type: 'skipli:google', ok: false, error: 'Google did not return a sign-in code.' }, clear)

    try {
      const token = await postForm('https://oauth2.googleapis.com/token', {
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      })
      const accessToken: string = token.access_token
      const me = await getJson('https://openidconnect.googleapis.com/v1/userinfo', accessToken)
      const profile = { email: me.email ?? '', name: me.name ?? me.email ?? 'Google account', picture: me.picture ?? null }
      const { apiStatus, locations } = await listLocations(accessToken)
      console.log(`[google] signed in ${profile.email}: Business Profile API ${apiStatus}, ${locations.length} location(s)`)
      return finish({ type: 'skipli:google', ok: true, profile, apiStatus, locations }, clear)
    } catch (e) {
      console.error('[google] callback failed:', e instanceof Error ? e.message : e)
      return finish({ type: 'skipli:google', ok: false, error: 'Could not finish signing in with Google. Please try again.' }, clear)
    }
  }

  return new Response('Not found', { status: 404 })
}

async function listLocations(accessToken: string): Promise<{ apiStatus: 'ok' | 'pending' | 'error'; locations: GoogleLocation[] }> {
  try {
    const accounts: { name: string }[] = (await getJson('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', accessToken)).accounts ?? []
    const locations: GoogleLocation[] = []
    for (const a of accounts.slice(0, 10)) {
      const res = await getJson(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title,storefrontAddress&pageSize=100`, accessToken)
      for (const l of res.locations ?? []) {
        const addr = l.storefrontAddress
        locations.push({ id: l.name, title: l.title ?? 'Untitled location', address: addr ? [...(addr.addressLines ?? []), addr.locality].filter(Boolean).join(', ') : '' })
      }
    }
    return { apiStatus: 'ok', locations }
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 0
    console.warn(`[google] Business Profile API: ${e instanceof Error ? e.message : e}`)
    // 403 (API not enabled / not approved) and 429 (quota 0 = not approved yet) both mean "waiting on Google".
    return { apiStatus: status === 403 || status === 429 ? 'pending' : 'error', locations: [] }
  }
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function getJson(url: string, accessToken: string) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10_000) })
  const text = await res.text()
  if (!res.ok) throw new HttpError(res.status, `${res.status} ${url.split('?')[0]}: ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

async function postForm(url: string, form: Record<string, string>) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form), signal: AbortSignal.timeout(10_000) })
  const text = await res.text()
  if (!res.ok) throw new HttpError(res.status, `${res.status} token: ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

/** Small page shown in the popup: hands the result to the app window and closes. */
function finish(result: GoogleConnectResult, setCookie?: string): Response {
  const data = JSON.stringify(result).replace(/</g, '\\u003c')
  const html = `<!doctype html><meta charset="utf-8"><title>Skipli Social</title>
<body style="font:14px system-ui;color:#57534e;display:grid;place-items:center;height:100vh;margin:0">
<p>${result.ok ? 'Signed in. You can close this window.' : 'Something went wrong. You can close this window.'}</p>
<script>
  const data = ${data};
  if (window.opener) { window.opener.postMessage(data, location.origin); window.close(); }
</script>`
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...(setCookie ? { 'set-cookie': setCookie } : {}) } })
}
