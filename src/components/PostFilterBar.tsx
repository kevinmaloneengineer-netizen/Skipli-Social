import type { PostStatus } from '@/api/types'
import { useAccounts, useCampaigns } from '@/api/hooks'
import { FilterMenu } from './FilterMenu'
import { AccountAvatar } from './PlatformIcon'
import { STATUS_META, STATUS_ORDER } from './StatusBadge'
import { CAMPAIGN_COLORS } from './PostCard'
import { PLATFORM_RULES } from '@/domain/platforms'

export interface PostFilterValue {
  statuses: PostStatus[]
  accountIds: string[]
  campaignIds: string[]
}

export const EMPTY_FILTERS: PostFilterValue = { statuses: [], accountIds: [], campaignIds: [] }
export const countFilters = (f: PostFilterValue) => f.statuses.length + f.accountIds.length + f.campaignIds.length

/** Status / Channel / Campaign dropdowns shown in one row above post lists. */
export function PostFilterBar({ value, onChange, showStatus = true }: { value: PostFilterValue; onChange: (v: PostFilterValue) => void; showStatus?: boolean }) {
  const { data: accounts = [] } = useAccounts()
  const { data: campaigns = [] } = useCampaigns()
  return (
    <div className="flex flex-wrap items-center gap-2">
      {showStatus && (
        <FilterMenu
          label="Status"
          value={value.statuses}
          onChange={(statuses) => onChange({ ...value, statuses })}
          options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label, icon: <span className={`size-2 rounded-full ${STATUS_META[s].dot}`} /> }))}
        />
      )}
      <FilterMenu
        label="Channel"
        value={value.accountIds}
        onChange={(accountIds) => onChange({ ...value, accountIds })}
        options={accounts.map((a) => ({
          value: a.id,
          label: a.platform === 'google' ? `Google · ${a.handle}` : `${PLATFORM_RULES[a.platform].label} · ${a.handle}`,
          icon: <AccountAvatar account={a} size="sm" />,
        }))}
      />
      <FilterMenu
        label="Campaign"
        value={value.campaignIds}
        onChange={(campaignIds) => onChange({ ...value, campaignIds })}
        options={campaigns.map((c) => ({ value: c.id, label: c.name, icon: <span className={`size-2 rounded-full ${CAMPAIGN_COLORS[c.colorIndex % CAMPAIGN_COLORS.length]}`} /> }))}
      />
      {countFilters(value) > 0 && (
        <button onClick={() => onChange(EMPTY_FILTERS)} className="px-2 text-[13px] font-medium text-ink-muted hover:text-ink">
          Reset
        </button>
      )}
    </div>
  )
}
