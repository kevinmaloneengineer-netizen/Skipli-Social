/**
 * Publishes scheduled posts whose time has come, for every restaurant, even when nobody
 * has the app open. (Requests also do this for their own restaurant as they come in.)
 *
 * Run it every few minutes:
 * - Heroku: Scheduler add-on, "npm run publish-due" every 10 minutes.
 * - Anywhere: call GET /api/cron/publish-due with "Authorization: Bearer $CRON_SECRET"
 *   (Vercel Cron sends that header itself when CRON_SECRET is set).
 */
import { timingSafeEqual } from 'node:crypto'
import { withRestaurant } from '../data/restaurants'
import { getStore } from '../data/store'

export interface PublishDueReport {
  restaurants: number
  /** Restaurants where at least one post went out (or moved on). */
  changed: number
  failed: string[]
  ms: number
}

export async function publishDueEverywhere(): Promise<PublishDueReport> {
  const started = Date.now()
  const ids = await (await getStore()).listRestaurants()
  let changed = 0
  const failed: string[] = []
  // One at a time: a handful of restaurants per run, and it keeps Firestore traffic flat.
  for (const id of ids) {
    try {
      if (await withRestaurant(id, (core) => core.publishDue())) changed++
    } catch (e) {
      failed.push(id)
      console.error(`[publish-due] ${id}:`, e instanceof Error ? e.message : e)
    }
  }
  const report = { restaurants: ids.length, changed, failed, ms: Date.now() - started }
  console.log(`[publish-due] ${JSON.stringify(report)}`)
  return report
}

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return given.length === want.length && timingSafeEqual(given, want)
}

export async function handlePublishDue(request: Request): Promise<Response> {
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
  if (request.method !== 'GET' && request.method !== 'POST') return json(405, { error: 'Use GET or POST.' })
  if (!process.env.CRON_SECRET?.trim()) return json(503, { error: 'CRON_SECRET is not set on the server.' })
  if (!authorized(request)) return json(401, { error: 'Wrong or missing cron secret.' })
  try {
    return json(200, await publishDueEverywhere())
  } catch (e) {
    console.error('[publish-due] failed:', e)
    return json(500, { error: 'Publishing job failed. See the server log.' })
  }
}
