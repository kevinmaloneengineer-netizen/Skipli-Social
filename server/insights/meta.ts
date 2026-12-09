/**
 * Facebook Page and Instagram (professional account) insights through the Graph API.
 *
 * Needs (App Review): pages_read_engagement + read_insights for Pages,
 * instagram_basic + instagram_manage_insights for Instagram. The token is the Page
 * access token (Facebook) or a token of a user who manages the Page linked to the
 * Instagram account.
 *
 * Meta renames Page metrics from time to time, so each number has a list of names to
 * try, newest first; one missing metric does not stop the others.
 */
import { addDays } from 'date-fns'
import { dayKey, emptyDays, fillFollowers, getJson, InsightsError, unix, type DailyInsights, type InsightsSource, type Range } from './common'

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION?.trim() || 'v24.0'}`

type GraphInsights = { data: { name: string; values?: { value: number | Record<string, number>; end_time: string }[] }[] }
type GraphList<T> = { data: T[]; paging?: { next?: string } }

const graph = <T>(path: string, params: Record<string, string | number>, token: string) =>
  getJson<T>(`${GRAPH}/${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), access_token: token })}`, {}, 'Meta')

/** Daily values of the first metric name that works, by day. `end_time` is the end of the day, so step back a moment. */
async function dailyMetric(objectId: string, names: string[], range: Range, token: string): Promise<Map<string, number> | null> {
  for (const metric of names) {
    try {
      const out = new Map<string, number>()
      // The API caps one request at ~93 days; our ranges are at most 90.
      const res = await graph<GraphInsights>(`${objectId}/insights`, { metric, period: 'day', since: unix(range.since), until: unix(range.until) }, token)
      for (const v of res.data[0]?.values ?? []) {
        const n = typeof v.value === 'number' ? v.value : Object.values(v.value ?? {}).reduce((s, x) => s + x, 0)
        out.set(dayKey(Date.parse(v.end_time) - 1000, range.timeZone), n)
      }
      return out
    } catch (e) {
      if (e instanceof InsightsError && e.reconnect) throw e
      // Unknown/retired metric (Graph error 100): try the next name.
    }
  }
  return null
}

async function allPages<T>(first: GraphList<T>, max = 10): Promise<T[]> {
  const items = [...first.data]
  let next = first.paging?.next
  for (let i = 0; next && i < max; i++) {
    const page = await getJson<GraphList<T>>(next, {}, 'Meta')
    items.push(...page.data)
    next = page.paging?.next
  }
  return items
}

export const facebookInsights: InsightsSource = async (conn, range) => {
  const pageId = conn.externalId
  const token = conn.accessToken
  const [page, reach, engagement, follows, unfollows] = await Promise.all([
    graph<{ followers_count?: number; fan_count?: number }>(pageId, { fields: 'followers_count,fan_count' }, token),
    dailyMetric(pageId, ['page_total_media_view_unique', 'page_impressions_unique'], range, token),
    dailyMetric(pageId, ['page_post_engagements'], range, token),
    dailyMetric(pageId, ['page_daily_follows_unique', 'page_fan_adds_unique'], range, token),
    dailyMetric(pageId, ['page_daily_unfollows_unique', 'page_fan_removes_unique'], range, token),
  ])
  const days = emptyDays(range)
  const net = new Map<string, number>()
  for (const [date, p] of days) {
    p.reach = reach?.get(date) ?? 0
    p.engagement = engagement?.get(date) ?? 0
    net.set(date, (follows?.get(date) ?? 0) - (unfollows?.get(date) ?? 0))
  }
  const list = [...days.values()]
  const followers = page.followers_count ?? page.fan_count ?? 0
  fillFollowers(list, followers, net)
  return { days: list, followers }
}

type IgMedia = { id: string; timestamp: string; like_count?: number; comments_count?: number }

export const instagramInsights: InsightsSource = async (conn, range) => {
  const igId = conn.externalId
  const token = conn.accessToken
  const [user, reach, newFollowers, media] = await Promise.all([
    graph<{ followers_count?: number; media_count?: number }>(igId, { fields: 'followers_count,media_count' }, token),
    dailyMetric(igId, ['reach'], range, token),
    // Daily new followers; Instagram only keeps the last 30 days of this one.
    dailyMetric(igId, ['follower_count'], { ...range, since: maxDate(range.since, addDays(range.until, -30)) }, token),
    graph<GraphList<IgMedia>>(`${igId}/media`, { fields: 'id,timestamp,like_count,comments_count', limit: 50 }, token).then((r) => allPages(r, 4)),
  ])
  const days = emptyDays(range)
  for (const [date, p] of days) p.reach = reach?.get(date) ?? 0
  // Engagement by the day each post went out (likes + comments so far).
  let postsPublished = 0
  for (const m of media) {
    const at = Date.parse(m.timestamp)
    if (at < +range.since || at >= +range.until) continue
    postsPublished++
    const day = days.get(dayKey(at, range.timeZone))
    if (day) day.engagement += (m.like_count ?? 0) + (m.comments_count ?? 0)
  }
  const list = [...days.values()]
  const followers = user.followers_count ?? 0
  fillFollowers(list, followers, newFollowers ?? undefined)
  return { days: list, followers, postsPublished } satisfies DailyInsights
}

const maxDate = (a: Date, b: Date) => (+a > +b ? a : b)
