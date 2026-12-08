/**
 * Creates a restaurant (with the demo sample data) and prints the owner's first link + PIN.
 *
 *   npm run bootstrap -- --name "Pho Saigon" --url https://your-app.herokuapp.com
 *   npm run bootstrap -- --owner-link <restaurantId>      new owner link for an existing restaurant
 *
 * On Heroku: heroku run node dist-server/bootstrap.js -- --name "…" --url https://…
 */
import { randomBytes } from 'node:crypto'
import { MockSocialApi } from '../src/api/mock/mockApi'
import { createSeed, type Db } from '../src/api/mock/seed'
import { createRestaurant, withRestaurant } from './data/restaurants'
import { getStore } from './data/store'

const args = process.argv.slice(2)
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const appUrl = (arg('url') ?? process.env.APP_URL ?? 'http://localhost:3300').replace(/\/$/, '')

async function main() {
  const store = await getStore()
  console.log(`Data: ${store.kind === 'firestore' ? 'Firestore' : 'local .data/ folder (FIREBASE_SERVICE_ACCOUNT not set)'}`)

  const existing = arg('owner-link')
  if (existing) {
    const link = await withRestaurant(existing, async (core) => {
      const owner = (await core.session.listUsers()).find((u) => u.role === 'owner')
      if (!owner) throw new Error('This restaurant has no owner')
      return { ...core.makeLinkFor(owner.id), name: owner.name }
    })
    return print(link.name, link.code, link.pin, existing)
  }

  const db = createSeed()
  db.restaurant.id = `rest_${randomBytes(6).toString('hex')}`
  const name = arg('name')
  if (name) db.restaurant.name = name
  let saved: Db = db
  const core = new MockSocialApi({ load: () => structuredClone(db), save: (d) => void (saved = d) }, false)
  const owner = db.users.find((u) => u.role === 'owner')!
  const link = core.makeLinkFor(owner.id)
  await createRestaurant(saved)
  console.log(`Created ${saved.restaurant.name} (${saved.restaurant.id}) with sample posts.`)
  print(owner.name, link.code, link.pin, saved.restaurant.id)
}

function print(name: string, code: string, pin: string, restaurantId: string) {
  console.log(`\nOwner (${name}) sign-in for ${restaurantId}:`)
  console.log(`  Link: ${appUrl}/join/${code}`)
  console.log(`  PIN:  ${pin}\n`)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  },
)
