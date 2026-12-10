import clsx from 'clsx'
import { Link, useNavigate } from 'react-router-dom'
import { addDays, format, isToday, isTomorrow, subDays } from 'date-fns'
import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, ClipboardCheck, FilePen, MessageSquareWarning, Plus, Unplug } from 'lucide-react'
import { useAccounts, usePosts, useSession, useSettings } from '@/api/hooks'
import type { Post } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { PlatformStack } from '@/components/PlatformIcon'
import { PostThumb } from '@/components/PostCard'
import { PageHeader } from '@/components/PageHeader'
import { isReviewer } from '@/domain/permissions'
import { postTitle } from '@/domain/posts'
import { toCalendarEntries } from '@/domain/recurrence'
import { compact, formatTime, pluralize } from '@/lib/format'
import { now as zonedNow } from '@/lib/zone'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function OverviewPage() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const { data: accounts = [] } = useAccounts()
  const { data: posts, isLoading } = usePosts()
  const reviewer = session && settings ? isReviewer(session.user, settings) : false
  const me = session?.user.id
  const all = posts ?? []

  const toReview = all.filter((p) => p.status === 'awaiting_approval' && (reviewer || p.createdBy === me))
  const sentBack = all.filter((p) => p.status === 'changes_requested' && (reviewer || p.createdBy === me))
  const failed = all.filter((p) => p.status === 'failed')
  const expired = accounts.filter((a) => a.status === 'expired')
  const drafts = all.filter((p) => p.status === 'draft' && p.createdBy === me).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  const now = zonedNow()
  const upcoming = toCalendarEntries(
    all.filter((p) => p.status === 'scheduled' || p.status === 'awaiting_approval'),
    now,
    addDays(now, 7),
  )
    .filter((e) => e.at >= now)
    .slice(0, 6)

  const weekAgo = subDays(now, 7)
  const publishedWeek = all.filter((p) => p.status === 'published' && p.scheduledAt && new Date(p.scheduledAt) >= weekAgo)
  const reachWeek = publishedWeek.reduce((s, p) => s + p.targets.reduce((a, t) => a + (t.metrics?.reach ?? 0), 0), 0)
  const engagementWeek = publishedWeek.reduce((s, p) => s + p.targets.reduce((a, t) => a + (t.metrics ? t.metrics.likes + t.metrics.comments + t.metrics.shares : 0), 0), 0)

  const tasks = [
    reviewer && toReview.length > 0 && {
      key: 'review',
      icon: ClipboardCheck,
      tone: 'review',
      title: `${pluralize(toReview.length, 'post')} waiting for your approval`,
      body: 'Approve or send back with a note.',
      to: '/approvals',
      cta: 'Review',
    },
    !reviewer && toReview.length > 0 && {
      key: 'waiting',
      icon: ClipboardCheck,
      tone: 'neutral',
      title: `${pluralize(toReview.length, 'post')} waiting for review`,
      body: 'You’ll be notified when a reviewer responds.',
      to: '/approvals',
      cta: 'View',
    },
    sentBack.length > 0 && {
      key: 'changes',
      icon: MessageSquareWarning,
      tone: 'warning',
      title: `${pluralize(sentBack.length, 'post')} ${sentBack.length === 1 ? 'needs' : 'need'} changes`,
      body: 'A reviewer left notes on what to fix.',
      to: '/approvals?view=changes_requested',
      cta: 'Fix',
    },
    failed.length > 0 && {
      key: 'failed',
      icon: AlertTriangle,
      tone: 'danger',
      title: `${pluralize(failed.length, 'post')} failed to publish`,
      body: 'See what went wrong and retry.',
      to: '/posts?view=problems',
      cta: 'Fix',
    },
    expired.length > 0 && {
      key: 'expired',
      icon: Unplug,
      tone: 'warning',
      title: `${pluralize(expired.length, 'channel')} disconnected`,
      body: `${expired.map((a) => a.name).join(', ')}. Posts there will fail until reconnected.`,
      to: '/channels',
      cta: 'Reconnect',
    },
  ].filter(Boolean) as { key: string; icon: React.ComponentType<{ className?: string }>; tone: 'review' | 'warning' | 'danger' | 'neutral'; title: string; body: string; to: string; cta: string }[]

  return (
    <>
      <PageHeader
        title={`${greeting()}${session ? `, ${session.user.name.split(' ')[0]}` : ''}`}
        description={session ? `Here’s what’s happening at ${session.restaurant.name}.` : undefined}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
            New post
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Needs attention</h2>
            {isLoading ? (
              <Skeleton className="h-20" />
            ) : tasks.length === 0 ? (
              <Card className="flex items-center gap-3 p-4">
                <span className="flex size-9 items-center justify-center rounded-full bg-success-50 text-success-600">
                  <CheckCircle2 className="size-5" />
                </span>
                <div>
                  <div className="text-sm font-medium">You’re all caught up</div>
                  <div className="text-[13px] text-ink-muted">No approvals, failures or disconnected channels.</div>
                </div>
              </Card>
            ) : (
              <Card className="divide-y divide-line">
                {tasks.map((t) => (
                  <Link key={t.key} to={t.to} className="group flex items-center gap-3 p-4 first:rounded-t-2xl last:rounded-b-2xl hover:bg-canvas">
                    <span
                      className={clsx('flex size-9 shrink-0 items-center justify-center rounded-full', {
                        'bg-review-50 text-review-600': t.tone === 'review',
                        'bg-warning-50 text-warning-700': t.tone === 'warning',
                        'bg-danger-50 text-danger-600': t.tone === 'danger',
                        'bg-sunken text-ink-muted': t.tone === 'neutral',
                      })}
                    >
                      <t.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.title}</span>
                      <span className="block truncate text-[13px] text-ink-muted">{t.body}</span>
                    </span>
                    <span className="flex items-center gap-1 text-[13px] font-medium text-brand-600 group-hover:text-brand-700">
                      {t.cta} <ArrowRight className="size-3.5" />
                    </span>
                  </Link>
                ))}
              </Card>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Coming up this week</h2>
              <Link to="/calendar" className="text-[13px] font-medium text-ink-muted hover:text-ink">
                Open calendar
              </Link>
            </div>
            {isLoading ? (
              <Skeleton className="h-48" />
            ) : upcoming.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<CalendarDays className="size-5" />}
                  title="Nothing scheduled for the next 7 days"
                  description="Posting regularly keeps your restaurant top of mind. Plan a few posts ahead."
                  action={
                    <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
                      Schedule a post
                    </Button>
                  }
                />
              </Card>
            ) : (
              <Card className="divide-y divide-line">
                {upcoming.map((e) => (
                  <UpcomingRow key={e.key} post={e.post} at={e.at} />
                ))}
              </Card>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Last 7 days</h2>
            <Card className="grid grid-cols-3 divide-x divide-line">
              {[
                ['Posts', publishedWeek.length],
                ['Reach', reachWeek],
                ['Engagements', engagementWeek],
              ].map(([label, v]) => (
                <div key={label} className="p-4">
                  <div className="text-xs text-ink-subtle">{label}</div>
                  <div className="mt-1 text-xl font-semibold tabular-nums">{compact(Number(v))}</div>
                </div>
              ))}
            </Card>
            <Link to="/insights" className="mt-2 inline-block text-[13px] font-medium text-ink-muted hover:text-ink">
              See insights
            </Link>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Your drafts</h2>
              {drafts.length > 3 && (
                <Link to="/posts?view=drafts" className="text-[13px] font-medium text-ink-muted hover:text-ink">
                  All {drafts.length}
                </Link>
              )}
            </div>
            {drafts.length === 0 ? (
              <Card className="flex items-center gap-3 p-4 text-[13px] text-ink-muted">
                <FilePen className="size-4" /> No drafts in progress.
              </Card>
            ) : (
              <Card className="divide-y divide-line">
                {drafts.slice(0, 3).map((p) => (
                  <Link key={p.id} to={`/posts/${p.id}/edit`} className="flex items-center gap-3 p-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-canvas">
                    <PostThumb post={p} className="size-10" />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{postTitle(p)}</span>
                  </Link>
                ))}
              </Card>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Channels</h2>
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <PlatformStack platforms={accounts.map((a) => a.platform)} />
                <Link to="/channels" className="text-[13px] font-medium text-ink-muted hover:text-ink">
                  {accounts.length} connected
                </Link>
              </div>
            </Card>
          </section>
        </aside>
      </div>
    </>
  )
}

function UpcomingRow({ post, at }: { post: Post; at: Date }) {
  const day = isToday(at) ? 'Today' : isTomorrow(at) ? 'Tomorrow' : format(at, 'EEE, MMM d')
  return (
    <Link to={`/posts/${post.id}`} className="flex items-center gap-3 p-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-canvas">
      <div className="w-24 shrink-0">
        <div className="text-[13px] font-medium">{day}</div>
        <div className="text-xs text-ink-subtle tabular-nums">{formatTime(at)}</div>
      </div>
      <PostThumb post={post} className="size-10" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px]">{postTitle(post)}</div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-subtle">
          <PlatformStack platforms={post.targets.map((t) => t.platform)} />
          {post.status === 'awaiting_approval' && <span className="text-review-700">Needs approval</span>}
        </div>
      </div>
    </Link>
  )
}
