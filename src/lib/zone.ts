/**
 * Dates on screen are shown in the restaurant's time zone, not the viewer's: a post set
 * for 11 AM in Austin shows 11 AM to the owner in Austin and to a manager abroad.
 *
 * `zoned()` / `now()` return TZDate values; every date-fns function keeps working on them
 * in that zone (startOfDay, isToday, format, …). Send dates to the API with `iso()`, which
 * gives the usual UTC string ("…Z"), never TZDate's own offset form.
 */
import { TZDate } from '@date-fns/tz'

let zone: string | undefined

/** Set once the restaurant is known (AppLayout). Undefined = the browser's zone. */
export function setZone(timeZone: string | undefined) {
  if (!timeZone) return void (zone = undefined)
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    zone = timeZone
  } catch {
    zone = undefined
  }
}

export const getZone = () => zone

/** An ISO string or Date, as a date in the restaurant's zone. */
export function zoned(d: string | number | Date): Date {
  const t = typeof d === 'string' ? Date.parse(d) : +d
  return zone ? new TZDate(t, zone) : new Date(t)
}

export const now = () => zoned(Date.now())

/** A wall-clock date and time in the restaurant's zone ("2026-12-12", "11:00"). */
export function fromLocal(date: string, time = '00:00'): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return zone ? new TZDate(y, m - 1, d, h || 0, min || 0, zone) : new Date(y, m - 1, d, h || 0, min || 0)
}

/** UTC ISO string for the API. */
export const iso = (d: Date) => new Date(+d).toISOString()

/** Short zone label for the UI, e.g. "CST". */
export function zoneLabel(at: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? ''
  } catch {
    return ''
  }
}
