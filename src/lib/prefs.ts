/** Small per-browser UI preferences (not business data — that goes through the API). */
const KEY = 'skipli-social:prefs'

interface Prefs {
  lastAccountIds?: string[]
}

export function readPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Prefs
  } catch {
    return {}
  }
}

export function writePrefs(patch: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPrefs(), ...patch }))
  } catch {
    /* ignore */
  }
}
