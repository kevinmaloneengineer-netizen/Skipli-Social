/**
 * Real insights from the platforms' APIs. NOT WIRED IN YET: the app still shows sample
 * numbers (src/api/mock/mockApi.ts → insights.account) until accounts are connected for
 * real and the platforms approve read access. To wire it in, see ./index.ts.
 *
 * Every platform module returns the same shape: one point per day in the restaurant's
 * time zone, plus the current follower count. `buildAccountInsights` turns two periods
 * (this one and the one before) into what the Insights page shows.
 */
import { TZDate } from '@date-fns/tz'
import { addDays, format, startOfDay } from 'date-fns'
import type { AccountInsights, InsightPoint, Platform } from '../../src/api/types'

/** What a connected account gives us to call its platform. */
export interface PlatformConnection {
  platform: Platform
  /** Page id, Instagram user id, Threads user id, TikTok open_id, or Google "locations/123". */
  externalId: string
  accessToken: string
}

export interface DailyInsights {
  /** Oldest first, one per day of the range, zero-filled. */
  days: InsightPoint[]
  /** Followers now (0 where the platform has none, e.g. Google). */
  followers: number
  /** Posts published in the range, when the platform tells us. */
  postsPublished?: number
}

export interface Range {
  /** First day, midnight in the restaurant's zone. */
  since: Date
  /** Day after the last day, midnight in the restaurant's zone. */
  until: Date
  timeZone: string
}

export type InsightsSource = (conn: PlatformConnection, range: Range) => Promise<DailyInsights>

export class InsightsError extends Error {
  constructor(
    message: string,
    /** The token no longer works: the owner has to connect the account again. */
    readonly reconnect = false,
  ) {
    super(message)
  }
}

/** The last `days` whole days up to today, in the restaurant's zone. */
export function lastDays(days: number, timeZone: string, endsAgoDays = 0): Range {
  const today = startOfDay(new TZDate(Date.now(), timeZone))
  const until = addDays(today, 1 - endsAgoDays)
  return { since: addDays(until, -days), until, timeZone }
}

export const dayKey = (d: Date | number | string, timeZone: string) => format(new TZDate(typeof d === 'string' ? Date.parse(d) : +d, timeZone), 'yyyy-MM-dd')

/** Empty day buckets for the range, keyed by "yyyy-MM-dd". */
export function emptyDays(range: Range): Map<string, InsightPoint> {
  const out = new Map<string, InsightPoint>()
  for (let d = range.since; d < range.until; d = addDays(d, 1)) {
    const date = format(d, 'yyyy-MM-dd')
    out.set(date, { date, reach: 0, engagement: 0, followers: 0 })
  }
  return out
}

/** Fills the followers line backwards from today's count using each day's net change. */
export function fillFollowers(days: InsightPoint[], current: number, netChange?: Map<string, number>) {
  let running = current
  for (let i = days.length - 1; i >= 0; i--) {
    days[i].followers = Math.max(0, running)
    running -= netChange?.get(days[i].date) ?? 0
  }
}

const unix = (d: Date) => Math.floor(+d / 1000)
export { unix }

/** fetch → JSON with a timeout and errors that say whether to reconnect. */
export async function getJson<T>(url: string, init: RequestInit = {}, label = 'platform'): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
  } catch (e) {
    throw new InsightsError(`${label}: network error (${e instanceof Error ? e.message : e})`)
  }
  const text = await res.text()
  let body: any = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    /* not JSON */
  }
  if (!res.ok || body?.error?.code) {
    const msg = body?.error?.message ?? body?.error?.error_user_msg ?? text.slice(0, 200)
    // Meta: code 190 = token expired/revoked. Google/TikTok: HTTP 401.
    const reconnect = res.status === 401 || body?.error?.code === 190 || body?.error?.code === 'access_token_invalid'
    throw new InsightsError(`${label}: ${res.status} ${msg}`, reconnect)
  }
  return body as T
}

/**
 * This period against the one before it (same length), as the Insights page wants it.
 * `postsPublished` falls back to what our own app published when the platform doesn't say.
 */
export function buildAccountInsights(accountId: string, rangeDays: number, current: DailyInsights, previous: DailyInsights, ourPosts: number): AccountInsights {
  const sum = (d: DailyInsights, k: 'reach' | 'engagement') => d.days.reduce((s, p) => s + p[k], 0)
  const delta = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : 0) // whole percent, like the page shows
  const first = current.days[0]?.followers ?? current.followers
  return {
    accountId,
    rangeDays,
    followers: current.followers,
    followersDelta: current.followers - first,
    reach: sum(current, 'reach'),
    reachDelta: delta(sum(current, 'reach'), sum(previous, 'reach')),
    engagement: sum(current, 'engagement'),
    engagementDelta: delta(sum(current, 'engagement'), sum(previous, 'engagement')),
    postsPublished: current.postsPublished ?? ourPosts,
    series: current.days,
  }
}
