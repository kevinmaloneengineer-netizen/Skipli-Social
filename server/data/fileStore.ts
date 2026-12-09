/** Local fallback: one JSON file per restaurant in .data/ (gitignored). Not for production. */
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Db } from '../../src/api/mock/seed'
import { ConflictError, type RestaurantStore } from './store'

const DIR = join(process.cwd(), '.data', 'restaurants')

type Saved = Db & { _rev?: number }

export function createFileStore(): RestaurantStore {
  console.warn('[data] FIREBASE_SERVICE_ACCOUNT is not set: saving to .data/ on this machine (local only).')
  const file = (id: string) => join(DIR, `${id.replace(/[^\w-]/g, '_')}.json`)
  const read = async (id: string): Promise<Saved | null> => {
    try {
      return JSON.parse(await readFile(file(id), 'utf8')) as Saved
    } catch {
      return null
    }
  }
  return {
    kind: 'file',
    async revision(id) {
      const d = await read(id)
      return d ? (d._rev ?? 0) : null
    },
    async load(id) {
      const d = await read(id)
      if (!d) return null
      const { _rev = 0, ...db } = d
      return { db: db as Db, rev: _rev }
    },
    async save(id, before, after, rev) {
      const current = await read(id)
      if (before ? (current?._rev ?? 0) !== rev : current) throw new ConflictError()
      await mkdir(DIR, { recursive: true })
      const next = before ? rev + 1 : 1
      const tmp = `${file(id)}.tmp`
      await writeFile(tmp, JSON.stringify({ ...after, _rev: next }))
      await rename(tmp, file(id))
      return next
    },
    async listRestaurants() {
      try {
        const names = await readdir(DIR)
        return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5))
      } catch {
        return []
      }
    },
    async findLink(code) {
      let names: string[] = []
      try {
        names = await readdir(DIR)
      } catch {
        return null
      }
      for (const n of names.filter((x) => x.endsWith('.json'))) {
        const db = JSON.parse(await readFile(join(DIR, n), 'utf8')) as Db
        if (db.accessLinks?.some((l) => l.code === code)) return { restaurantId: db.restaurant.id }
      }
      return null
    },
  }
}
