import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BarChart3, Table2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useAccounts, useInsights, usePosts } from '@/api/hooks'
import type { Post } from '@/api/types'
import { Segmented } from '@/components/ui/Field'
import { Card, EmptyState, PageLoader, SectionTitle } from '@/components/ui/Misc'
import { AccountAvatar } from '@/components/PlatformIcon'
import { PostThumb } from '@/components/PostCard'
import { TrendChart } from '@/components/TrendChart'
import { PLATFORM_RULES } from '@/domain/platforms'
import { compact, formatWhen, truncate } from '@/lib/format'
import { PageHeader } from '@/components/PageHeader'
import { Delta, RANGES } from './InsightsPage'

type Metric = 'reach' | 'engagement' | 'followers'

export function AccountInsightsPage() {
  const { accountId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const range = params.get('range') ?? '30'
  const [metric, setMetric] = useState<Metric>('reach')
  const [asTable, setAsTable] = useState(false)
  const { data: accounts } = useAccounts()
  const { data, isLoading } = useInsights(accountId, Number(range))
  const { data: posts = [] } = usePosts({ accountIds: [accountId], statuses: ['published', 'failed'] })
  const navigate = useNavigate()
  const open = (id: string) => navigate(`/posts/${id}`)
  const account = accounts?.find((a) => a.id === accountId)

  if (!accounts || isLoading) return <PageLoader />
  if (!account)
    return (
      <>
        <PageHeader crumbs={[{ label: 'Insights', to: '/insights' }, { label: 'Not found' }]} title="Channel not found" />
        <EmptyState icon={<BarChart3 className="size-5" />} title="Channel not found" description="It may have been disconnected." />
      </>
    )

  const rows = posts
    .map((p) => ({ p, t: p.targets.find((t) => t.accountId === accountId)! }))
    .filter((x) => x.t?.metrics)
    .sort((a, b) => (b.t.publishedAt ?? '').localeCompare(a.t.publishedAt ?? ''))

  const metricLabel = { reach: 'Reach', engagement: 'Engagements', followers: 'Followers' }[metric]

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: 'Insights', to: '/insights' }, { label: account.name }]}
        title={
          <span className="flex items-center gap-3">
            <AccountAvatar account={account} />
            <span className="truncate">{account.name}</span>
          </span>
        }
        description={`${PLATFORM_RULES[account.platform].label}${account.platform !== 'google' ? ` · @${account.handle}` : ''}`}
        actions={<Segmented value={range} onChange={(v) => setParams({ range: v })} options={RANGES} />}
      />

      {data && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {account.platform === 'google' ? <Kpi label="Profile views" value={Math.round(data.reach * 0.4)} /> : <Kpi label="Followers" value={data.followers} delta={<Delta value={data.followersDelta} suffix="" />} />}
          <Kpi label="Reach" value={data.reach} delta={<Delta value={data.reachDelta} />} />
          <Kpi label="Engagements" value={data.engagement} delta={<Delta value={data.engagementDelta} />} />
          <Kpi label="Posts published" value={data.postsPublished} />
        </div>
      )}

      {data && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="text-[15px] font-semibold">{metricLabel} per day</h2>
            <div className="ml-auto flex items-center gap-2">
              <Segmented
                size="sm"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: 'reach', label: 'Reach' },
                  { value: 'engagement', label: 'Engagement' },
                  { value: 'followers', label: 'Followers' },
                ]}
              />
              <button
                onClick={() => setAsTable(!asTable)}
                aria-pressed={asTable}
                title={asTable ? 'Show chart' : 'Show as table'}
                className="flex size-7 items-center justify-center rounded-md text-ink-muted hover:bg-sunken hover:text-ink"
              >
                {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
              </button>
            </div>
          </div>
          {asTable ? (
            <div className="scrollbar-thin max-h-72 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs text-ink-subtle">
                  <tr>
                    <th className="py-2 font-medium">Date</th>
                    <th className="py-2 text-right font-medium">{metricLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...data.series].reverse().map((s) => (
                    <tr key={s.date}>
                      <td className="py-1.5">{format(parseISO(s.date), 'EEE, MMM d')}</td>
                      <td className="py-1.5 text-right tabular-nums">{s[metric].toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <TrendChart data={data.series.map((s) => ({ date: s.date, value: s[metric] }))} label={metricLabel} height={220} />
          )}
        </Card>
      )}

      <section className="space-y-3">
        <SectionTitle title="Published posts" description={`Most recent first · ${rows.length} posts`} />
        {rows.length === 0 ? (
          <Card>
            <EmptyState title="No published posts yet" description="Posts published to this account will show here with their results." />
          </Card>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line text-left text-xs text-ink-subtle">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Post</th>
                  <th className="px-3 py-2.5 text-right font-medium">Reach</th>
                  <th className="px-3 py-2.5 text-right font-medium">Likes</th>
                  <th className="px-3 py-2.5 text-right font-medium">Comments</th>
                  <th className="px-3 py-2.5 text-right font-medium">Shares</th>
                  <th className="px-4 py-2.5 text-right font-medium">Clicks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ p, t }) => (
                  <PostTableRow key={p.id} post={p} when={t.publishedAt!} m={t.metrics!} onOpen={() => open(p.id)} />
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  )
}

function PostTableRow({ post, when, m, onOpen }: { post: Post; when: string; m: NonNullable<Post['targets'][number]['metrics']>; onOpen: () => void }) {
  return (
    <tr
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      className="cursor-pointer hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
    >
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-3">
          <PostThumb post={post} className="size-10" />
          <div className="min-w-0">
            <div className="max-w-sm truncate">{truncate(post.caption, 80)}</div>
            <div className="text-xs text-ink-subtle">{formatWhen(when)}</div>
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5 text-right font-medium tabular-nums">{compact(m.reach)}</td>
      <td className="px-3 py-2.5 text-right tabular-nums">{compact(m.likes)}</td>
      <td className="px-3 py-2.5 text-right tabular-nums">{compact(m.comments)}</td>
      <td className="px-3 py-2.5 text-right tabular-nums">{compact(m.shares)}</td>
      <td className="px-4 py-2.5 text-right tabular-nums">{compact(m.clicks)}</td>
    </tr>
  )
}

function Kpi({ label, value, delta }: { label: string; value: number; delta?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-[13px] text-ink-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{compact(value)}</div>
      <div className="mt-0.5 h-4">{delta}</div>
    </Card>
  )
}
