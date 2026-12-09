import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from 'date-fns'
import { now, zoned } from './zone'

/** In the restaurant's time zone (see ./zone). */
export const toDate = (d: string | Date) => zoned(d)

export function formatWhen(d: string | Date): string {
  const date = toDate(d)
  const time = format(date, 'h:mm a')
  if (isToday(date)) return `Today, ${time}`
  if (isTomorrow(date)) return `Tomorrow, ${time}`
  if (isYesterday(date)) return `Yesterday, ${time}`
  return format(date, date.getFullYear() === now().getFullYear() ? 'EEE, MMM d · h:mm a' : 'MMM d, yyyy · h:mm a')
}

export const formatTime = (d: string | Date) => format(toDate(d), 'h:mm a')
export const formatDay = (d: string | Date) => format(toDate(d), 'MMM d, yyyy')

export function timeAgo(d: string | Date): string {
  const date = toDate(d)
  if (Date.now() - date.getTime() < 60_000) return 'Just now'
  return `${formatDistanceToNowStrict(date)} ago`
}

export function compact(n: number): string {
  return Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export function bytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function truncate(s: string, n: number): string {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > n ? `${one.slice(0, n).trimEnd()}…` : one
}

export function pluralize(n: number, word: string, plural = `${word}s`) {
  return `${n} ${n === 1 ? word : plural}`
}
