/** "Tuesday, December 8, 2026, 3:40 PM" in the given IANA time zone (falls back to the browser's). */
export function formatInTimeZone(date: Date, timeZone: string) {
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }
  try {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone }).format(date)
  } catch {
    return new Intl.DateTimeFormat('en-US', opts).format(date)
  }
}
