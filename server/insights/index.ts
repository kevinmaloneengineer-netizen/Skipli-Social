/**
 * Real insights, one entry point for every platform. NOT WIRED IN YET.
 *
 * Today the Insights pages show sample numbers from src/api/mock/mockApi.ts
 * (insights.account). Once an account is connected for real (its token is stored on the
 * server) and the platform has approved read access, the server's insights.account call
 * can use `realAccountInsights` instead:
 *
 *   const conn = await tokens.get(restaurantId, accountId)          // not built yet
 *   return conn ? realAccountInsights(account.id, conn, rangeDays, restaurant.timezone, ourPosts)
 *               : core.insights.account(accountId, rangeDays)        // sample numbers
 *
 * Each platform module says which permissions it needs.
 */
import type { AccountInsights, Platform } from '../../src/api/types'
import { buildAccountInsights, lastDays, type InsightsSource, type PlatformConnection } from './common'
import { googleInsights } from './google'
import { facebookInsights, instagramInsights } from './meta'
import { threadsInsights } from './threads'
import { tiktokInsights } from './tiktok'

export { InsightsError, type PlatformConnection } from './common'

export const INSIGHTS_SOURCES: Record<Platform, InsightsSource> = {
  facebook: facebookInsights,
  instagram: instagramInsights,
  threads: threadsInsights,
  tiktok: tiktokInsights,
  google: googleInsights,
}

/**
 * The last `rangeDays` days (and the period before, for the % change) from the platform.
 * `ourPosts` = posts this app published to the account in the range (used when the
 * platform doesn't say). Throws InsightsError; `reconnect` = the owner must connect again.
 */
export async function realAccountInsights(accountId: string, conn: PlatformConnection, rangeDays: number, timeZone: string, ourPosts: number): Promise<AccountInsights> {
  const source = INSIGHTS_SOURCES[conn.platform]
  const [current, previous] = await Promise.all([source(conn, lastDays(rangeDays, timeZone)), source(conn, lastDays(rangeDays, timeZone, rangeDays))])
  return buildAccountInsights(accountId, rangeDays, current, previous, ourPosts)
}
