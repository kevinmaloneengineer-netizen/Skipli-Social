/** `npm run publish-due`: one run of the publishing job, for Heroku Scheduler or a cron on any machine. */
import { publishDueEverywhere } from './publishDue'

publishDueEverywhere()
  .then((r) => process.exit(r.failed.length ? 1 : 0))
  .catch((e) => {
    console.error('[publish-due] failed:', e)
    process.exit(1)
  })
