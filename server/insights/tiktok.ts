/**
 * TikTok (Display API v2). Needs user.info.stats + video.list.
 * TikTok has no per-day account numbers: views and likes/comments/shares are counted on
 * the day each video went out (lifetime totals of that video).
 */
import { dayKey, emptyDays, fillFollowers, getJson, type InsightsSource } from './common'

const API = 'https://open.tiktokapis.com/v2'

type Video = { id: string; create_time: number; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }
type VideoPage = { data: { videos: Video[]; cursor: number; has_more: boolean } }

export const tiktokInsights: InsightsSource = async (conn, range) => {
  const auth = { authorization: `Bearer ${conn.accessToken}` }
  const user = await getJson<{ data: { user: { follower_count?: number } } }>(`${API}/user/info/?fields=follower_count`, { headers: auth }, 'TikTok')

  const videos: Video[] = []
  let cursor: number | undefined
  // Newest first; stop once we are past the start of the range (max 5 pages of 20).
  for (let i = 0; i < 5; i++) {
    const page = await getJson<VideoPage>(
      `${API}/video/list/?fields=id,create_time,view_count,like_count,comment_count,share_count`,
      { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) }) },
      'TikTok',
    )
    videos.push(...page.data.videos)
    const oldest = page.data.videos.at(-1)?.create_time ?? 0
    if (!page.data.has_more || oldest * 1000 < +range.since) break
    cursor = page.data.cursor
  }

  const days = emptyDays(range)
  let postsPublished = 0
  for (const v of videos) {
    const day = days.get(dayKey(v.create_time * 1000, range.timeZone))
    if (!day) continue
    postsPublished++
    day.reach += v.view_count ?? 0
    day.engagement += (v.like_count ?? 0) + (v.comment_count ?? 0) + (v.share_count ?? 0)
  }
  const list = [...days.values()]
  const followers = user.data.user.follower_count ?? 0
  fillFollowers(list, followers)
  return { days: list, followers, postsPublished }
}
