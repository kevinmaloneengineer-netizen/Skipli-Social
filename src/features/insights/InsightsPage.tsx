import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, ChevronRight } from 'lucide-react'
import { useAccounts, useInsights, usePosts } from '@/api/hooks'
import type { Platform, SocialAccount } from '@/api/types'
import { Chip, SearchInput, Segmented } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { AccountAvatar, PlatformIcon } from '@/components/PlatformIcon'
import { PostRow } from '@/components/PostCard'
import { Sparkline } from '@/components/TrendChart'
import { PLATFORMS, PLATFORM_RULES } from '@/domain/platforms'
import { compact, formatWhen } from '@/lib/format'
import { PageHeader } from '@/components/PageHeader'

export const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

export function InsightsPage() {
  const { data: accounts, isLoading } = useAccounts()
  const [platform, setPlatform] = useState<Platform | ''>('')
  const [search, setSearch] = useState('')
  const [range, setRange] = useState('30')
  const { data: published = [] } = usePosts({ statuses: ['published', 'failed'] })
  const navigate = useNavigate()
  const open = (id: string) => navigate(`/posts/${id}`)

  const list = (accounts ?? []).filter((a) => (!platform || a.platform === platform) && a.name.toLowerCase().includes(search.toLowerCase()))
  const present = PLATFORMS.filter((p) => accounts?.some((a) => a.platform === p))
  const top = published
    .filter((p) => p.targets.some((t) => t.metrics))
    .map((p) => ({ p, reach: p.targets.reduce((s, t) => s + (t.metrics?.reach ?? 0), 0) }))
    .sort((a, b) => b.reach - a.reach)
    .slice(0, 3)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        description="How each channel is doing. Open one to see trends and its posts."
        actions={<Segmented value={range} onChange={setRange} options={RANGES} />}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Chip selected={!platform} onClick={() => setPlatform('')} count={accounts?.length}>
          All channels
        </Chip>
        {present.map((p) => (
          <Chip key={p} selected={platform === p} onClick={() => setPlatform(p)} icon={<PlatformIcon platform={p} className="size-3.5" />} count={accounts?.filter((a) => a.platform === p).length}>
            {PLATFORM_RULES[p].label}
          </Chip>
        ))}
        <SearchInput placeholder="Search channels" value={search} onChange={(e) => setSearch(e.target.value)} className="ml-auto w-full sm:w-60" />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : !list.length ? (
        <Card>
          <EmptyState icon={<BarChart3 className="size-5" />} title="No channels to show" description="Connect a channel to start seeing insights." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <AccountCard key={a.id} account={a} days={Number(range)} />
          ))}
        </div>
      )}

      {top.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Top posts by reach</h2>
          <div className="space-y-2">
            {top.map(({ p, reach }) => (
              <PostRow
                key={p.id}
                post={p}
                time={p.scheduledAt ? formatWhen(p.scheduledAt) : undefined}
                onOpen={() => open(p.id)}
                trailing={
                  <div className="text-right">
                    <div className="text-lg font-semibold tabular-nums">{compact(reach)}</div>
                    <div className="text-xs text-ink-subtle">reach</div>
                  </div>
                }
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export function Delta({ value, suffix = '%' }: { value: number; suffix?: string }) {
  if (!value) return <span className="text-xs text-ink-subtle">No change</span>
  const up = value > 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? 'text-success-700' : 'text-danger-700'}`}>
      {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {up ? '+' : ''}
      {suffix === '%' ? `${value}%` : compact(value)}
    </span>
  )
}

function AccountCard({ account, days }: { account: SocialAccount; days: number }) {
  const { data } = useInsights(account.id, days)
  return (
    <Link to={`/insights/${account.id}?range=${days}`} className="group min-w-0">
      <Card className="h-full p-5 transition-shadow group-hover:shadow-pop">
        <div className="flex items-center gap-3">
          <AccountAvatar account={account} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{account.name}</div>
            <div className="text-xs text-ink-muted">{PLATFORM_RULES[account.platform].label}</div>
          </div>
          <ChevronRight className="size-4 text-ink-subtle transition-transform group-hover:translate-x-0.5" />
        </div>
        {account.status === 'expired' && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-warning-700">
            <AlertTriangle className="size-3.5" /> Reconnect to keep insights up to date
          </p>
        )}
        {data ? (
          <>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Stat label={account.platform === 'google' ? 'Posts' : 'Followers'} value={account.platform === 'google' ? data.postsPublished : data.followers} />
              <Stat label="Reach" value={data.reach} delta={data.reachDelta} />
              <Stat label="Engagement" value={data.engagement} delta={data.engagementDelta} />
            </div>
            <div className="mt-3">
              <Sparkline values={data.series.map((s) => s.reach)} />
            </div>
          </>
        ) : (
          <Skeleton className="mt-4 h-20" />
        )}
      </Card>
    </Link>
  )
}

function Stat({ label, value, delta }: { label: string; value: number; delta?: number }) {
  return (
    <div>
      <div className="text-xs text-ink-subtle">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{compact(value)}</div>
      {delta !== undefined && <Delta value={delta} />}
    </div>
  )
}
