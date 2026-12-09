import { addDays, addMonths, addWeeks, endOfDay } from 'date-fns'
import { fromLocal, iso, zoned } from '@/lib/zone'
import type { Post, Recurrence } from '@/api/types'

export function nextOccurrence(at: Date, r: Recurrence): Date | null {
  const next = r.frequency === 'daily' ? addDays(at, 1) : r.frequency === 'weekly' ? addWeeks(at, 1) : addMonths(at, 1)
  if (r.until && next > endOfDay(fromLocal(r.until))) return null
  return next
}

export interface CalendarEntry {
  post: Post
  at: Date
  /** A future repeat of a recurring post (not stored as its own post). */
  isRepeat: boolean
  key: string
}

/** Turn posts into dated calendar entries, expanding recurring posts inside [from, to]. */
export function toCalendarEntries(posts: Post[], from: Date, to: Date): CalendarEntry[] {
  const entries: CalendarEntry[] = []
  for (const post of posts) {
    const at = post.scheduledAt ? zoned(post.scheduledAt) : publishedAt(post) ?? zoned(post.updatedAt)
    if (at >= from && at <= to) entries.push({ post, at, isRepeat: false, key: post.id })
    if (post.recurrence && post.scheduledAt && (post.status === 'scheduled' || post.status === 'paused')) {
      let cursor: Date | null = at
      let guard = 0
      while (cursor && guard++ < 400) {
        cursor = nextOccurrence(cursor, post.recurrence)
        if (!cursor || cursor > to) break
        if (cursor >= from) entries.push({ post, at: cursor, isRepeat: true, key: `${post.id}@${iso(cursor)}` })
      }
    }
  }
  return entries.sort((a, b) => a.at.getTime() - b.at.getTime())
}

export function publishedAt(post: Post): Date | null {
  const times = post.targets.map((t) => t.publishedAt).filter(Boolean) as string[]
  return times.length ? zoned(times.sort()[0]) : null
}

/** The date a post is "about": scheduled time, publish time, or last edit. */
export function postDate(post: Post): Date {
  return post.scheduledAt ? zoned(post.scheduledAt) : publishedAt(post) ?? zoned(post.updatedAt)
}

export const RECURRENCE_LABELS: Record<Recurrence['frequency'], string> = {
  daily: 'Every day',
  weekly: 'Every week',
  monthly: 'Every month',
}
