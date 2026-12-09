/**
 * Threads insights (Threads API). Needs threads_basic + threads_manage_insights.
 * Views come per day; likes/replies/reposts/quotes only per post, so engagement is
 * counted on the day each post went out.
 */
import { dayKey, emptyDays, fillFollowers, getJson, unix, type InsightsSource } from './common'

const API = 'https://graph.threads.net/v1.0'

type Insights = { data: { name: string; values?: { value: number; end_time: string }[]; total_value?: { value: number } }[] }
type ThreadsList = { data: { id: string; timestamp: string }[]; paging?: { next?: string } }

const call = <T>(path: string, params: Record<string, string | number>, token: string) =>
  getJson<T>(`${API}/${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), access_token: token })}`, {}, 'Threads')

export const threadsInsights: InsightsSource = async (conn, range) => {
  const id = conn.externalId
  const token = conn.accessToken
  const [views, followers, posts] = await Promise.all([
    call<Insights>(`${id}/threads_insights`, { metric: 'views', since: unix(range.since), until: unix(range.until) }, token),
    call<Insights>(`${id}/threads_insights`, { metric: 'followers_count' }, token),
    call<ThreadsList>(`${id}/threads`, { fields: 'id,timestamp', since: unix(range.since), until: unix(range.until), limit: 50 }, token),
  ])
  const days = emptyDays(range)
  for (const v of views.data.find((m) => m.name === 'views')?.values ?? []) {
    const day = days.get(dayKey(Date.parse(v.end_time) - 1000, range.timeZone))
    if (day) day.reach += v.value
  }
  // A restaurant posts a few times a week: one small request per post is fine.
  const perPost = await Promise.all(
    posts.data.map(async (p) => {
      const r = await call<Insights>(`${p.id}/insights`, { metric: 'likes,replies,reposts,quotes' }, token)
      const total = r.data.reduce((s, m) => s + (m.values?.[0]?.value ?? m.total_value?.value ?? 0), 0)
      return { at: Date.parse(p.timestamp), total }
    }),
  )
  for (const p of perPost) {
    const day = days.get(dayKey(p.at, range.timeZone))
    if (day) day.engagement += p.total
  }
  const list = [...days.values()]
  const count = followers.data[0]?.total_value?.value ?? 0
  fillFollowers(list, count) // Threads gives no daily follower change: flat line at today's count.
  return { days: list, followers: count, postsPublished: posts.data.length }
}
