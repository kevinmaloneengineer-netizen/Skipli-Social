/**
 * Google Business Profile (Business Profile Performance API). Needs the business.manage
 * scope and Google's approval of Business Profile API access.
 * Reach = times the profile was shown on Search and Maps; engagement = calls, website
 * clicks and direction requests. Google profiles have no followers.
 */
import { addDays, format } from 'date-fns'
import { emptyDays, getJson, type InsightsSource } from './common'

const API = 'https://businessprofileperformance.googleapis.com/v1'

const REACH = ['BUSINESS_IMPRESSIONS_DESKTOP_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH']
const ENGAGEMENT = ['CALL_CLICKS', 'WEBSITE_CLICKS', 'BUSINESS_DIRECTION_REQUESTS']

type Series = {
  multiDailyMetricTimeSeries?: {
    dailyMetricTimeSeries?: { dailyMetric: string; timeSeries?: { datedValues?: { date: { year: number; month: number; day: number }; value?: string }[] } }[]
  }[]
}

export const googleInsights: InsightsSource = async (conn, range) => {
  // externalId is "locations/123…" (or "accounts/…/locations/123…": keep the location part).
  const location = conn.externalId.slice(conn.externalId.indexOf('locations/'))
  const last = addDays(range.until, -1) // our end is exclusive; Google's is the last day itself
  const q = new URLSearchParams()
  for (const m of [...REACH, ...ENGAGEMENT]) q.append('dailyMetrics', m)
  // Days are calendar dates at the location (no time zone needed).
  const [sy, sm, sd] = format(range.since, 'yyyy-M-d').split('-')
  const [ey, em, ed] = format(last, 'yyyy-M-d').split('-')
  q.set('dailyRange.startDate.year', sy)
  q.set('dailyRange.startDate.month', sm)
  q.set('dailyRange.startDate.day', sd)
  q.set('dailyRange.endDate.year', ey)
  q.set('dailyRange.endDate.month', em)
  q.set('dailyRange.endDate.day', ed)

  const res = await getJson<Series>(`${API}/${location}:fetchMultiDailyMetricsTimeSeries?${q}`, { headers: { authorization: `Bearer ${conn.accessToken}` } }, 'Google')
  const days = emptyDays(range)
  for (const group of res.multiDailyMetricTimeSeries ?? []) {
    for (const s of group.dailyMetricTimeSeries ?? []) {
      const key = REACH.includes(s.dailyMetric) ? 'reach' : ENGAGEMENT.includes(s.dailyMetric) ? 'engagement' : null
      if (!key) continue
      for (const v of s.timeSeries?.datedValues ?? []) {
        const date = `${v.date.year}-${String(v.date.month).padStart(2, '0')}-${String(v.date.day).padStart(2, '0')}`
        const day = days.get(date)
        if (day) day[key] += Number(v.value ?? 0) // days with 0 come back without a value
      }
    }
  }
  return { days: [...days.values()], followers: 0 }
}
