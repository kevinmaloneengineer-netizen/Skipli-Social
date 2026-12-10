import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { iso, now, zoneLabel } from '@/lib/zone'
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Repeat } from 'lucide-react'
import { useCampaigns, usePosts, useUsers } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { Popover } from '@/components/ui/Popover'
import { PostRow } from '@/components/PostCard'
import { STATUS_META } from '@/components/StatusBadge'
import { toCalendarEntries, type CalendarEntry } from '@/domain/recurrence'
import { formatTime, truncate } from '@/lib/format'
import { PageHeader } from '@/components/PageHeader'
import { countFilters, EMPTY_FILTERS, PostFilterBar, type PostFilterValue } from '@/components/PostFilterBar'

type View = 'month' | 'list'
const isMobile = () => window.matchMedia('(max-width: 767px)').matches

export function CalendarPage() {
  const [month, setMonth] = useState(() => startOfMonth(now()))
  const [view, setView] = useState<View>(() => (isMobile() ? 'list' : 'month'))
  const [filters, setFilters] = useState<PostFilterValue>(EMPTY_FILTERS)
  const navigate = useNavigate()
  const openPost = (id: string) => navigate(`/posts/${id}`)

  const gridStart = startOfWeek(startOfMonth(month))
  const gridEnd = endOfWeek(endOfMonth(month))
  const range = view === 'month' ? { from: gridStart, to: gridEnd } : { from: startOfMonth(month), to: endOfMonth(month) }

  const { data: posts, isLoading } = usePosts({
    from: iso(range.from),
    to: iso(range.to),
    statuses: filters.statuses.length ? filters.statuses : undefined,
    accountIds: filters.accountIds.length ? filters.accountIds : undefined,
    campaignIds: filters.campaignIds.length ? filters.campaignIds : undefined,
  })

  const entries = useMemo(() => {
    // Undated drafts live in Posts → Drafts, not on the calendar.
    const dated = (posts ?? []).filter((p) => !(p.status === 'draft' && !p.scheduledAt))
    return toCalendarEntries(dated, range.from, range.to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posts, range.from.getTime(), range.to.getTime()])

  const createOn = (day: Date) => navigate(`/posts/new?date=${format(day, 'yyyy-MM-dd')}`)
  const nFilters = countFilters(filters)

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Everything scheduled, waiting for approval and already published, by day."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
            New post
          </Button>
        }
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="border border-line bg-surface">
              <ChevronLeft className="size-4" />
            </IconButton>
            <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="border border-line bg-surface">
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <h2 className="min-w-36 text-lg font-semibold">{format(month, 'MMMM yyyy')}</h2>
          <Button size="sm" onClick={() => setMonth(startOfMonth(now()))} disabled={isSameMonth(month, now())}>
            Today
          </Button>
          <div className="ml-auto">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'month', label: 'Month', icon: <LayoutGrid className="size-3.5" /> },
                { value: 'list', label: 'List', icon: <List className="size-3.5" /> },
              ]}
            />
          </div>
        </div>

        <PostFilterBar value={filters} onChange={setFilters} />

        {view === 'month' ? (
          <MonthGrid month={month} start={gridStart} end={gridEnd} entries={entries} loading={isLoading} onOpen={openPost} onCreate={createOn} />
        ) : (
          <AgendaList entries={entries} loading={isLoading} onOpen={openPost} onCreate={() => navigate('/posts/new')} filtered={nFilters > 0} />
        )}

        <Legend />
      </div>
    </>
  )
}

function Legend() {
  const shown = ['scheduled', 'awaiting_approval', 'changes_requested', 'published', 'failed', 'paused'] as const
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
      {shown.map((s) => (
        <span key={s} className="flex items-center gap-1.5">
          <span className={clsx('size-2 rounded-full', STATUS_META[s].dot)} /> {STATUS_META[s].label}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <Repeat className="size-3" /> Repeating post
      </span>
      <span className="ml-auto text-ink-subtle">Times shown in restaurant time ({zoneLabel()})</span>
    </div>
  )
}

function EntryChip({ entry, onOpen }: { entry: CalendarEntry; onOpen: (id: string) => void }) {
  const p = entry.post
  const status = entry.isRepeat ? 'scheduled' : p.status
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        onOpen(p.id)
      }}
      title={truncate(p.caption, 120)}
      className={clsx(
        'flex w-full items-center gap-1.5 rounded-md border-l-[3px] bg-canvas px-1.5 py-1 text-left text-[12px] leading-tight transition-colors hover:bg-sunken',
        {
          'border-info-600': status === 'scheduled',
          'border-review-600': status === 'awaiting_approval',
          'border-warning-500': status === 'changes_requested',
          'border-success-600': status === 'published',
          'border-danger-600': status === 'failed',
          'border-line-strong': ['paused', 'cancelled', 'expired', 'draft'].includes(status),
        },
        entry.isRepeat && 'opacity-70',
      )}
    >
      {p.media[0] && <img src={p.media[0].url} alt="" className="size-5 shrink-0 rounded object-cover" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-medium text-ink-muted tabular-nums">
          {format(entry.at, 'h:mma').toLowerCase()}
          {(entry.isRepeat || p.recurrence) && <Repeat className="size-2.5" />}
        </span>
        <span className="block truncate text-ink">{truncate(p.caption, 40) || 'No caption'}</span>
      </span>
    </button>
  )
}

function MonthGrid({
  month,
  start,
  end,
  entries,
  loading,
  onOpen,
  onCreate,
}: {
  month: Date
  start: Date
  end: Date
  entries: CalendarEntry[]
  loading: boolean
  onOpen: (id: string) => void
  onCreate: (day: Date) => void
}) {
  const days = eachDayOfInterval({ start, end })
  const today = startOfDay(now())
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line bg-canvas text-center text-xs font-medium text-ink-muted">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const dayEntries = entries.filter((e) => isSameDay(e.at, day))
          const outside = !isSameMonth(day, month)
          const past = isBefore(day, today)
          const visible = dayEntries.slice(0, 3)
          const extra = dayEntries.length - visible.length
          return (
            <div
              key={iso(day)}
              className={clsx(
                'group relative flex min-h-32 flex-col gap-1 border-line p-1.5',
                i % 7 !== 6 && 'border-r',
                i < days.length - 7 && 'border-b',
                outside && 'bg-canvas/60',
              )}
            >
              <div className="flex items-center justify-between px-0.5">
                <span
                  className={clsx(
                    'flex size-6 items-center justify-center rounded-full text-xs font-medium',
                    isToday(day) ? 'bg-brand-600 text-white' : outside ? 'text-ink-subtle' : 'text-ink',
                  )}
                >
                  {format(day, 'd')}
                </span>
                {!past && (
                  <button
                    onClick={() => onCreate(day)}
                    aria-label={`Create post on ${format(day, 'MMMM d')}`}
                    className="flex size-6 items-center justify-center rounded-md text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-sunken hover:text-ink focus:opacity-100"
                  >
                    <Plus className="size-3.5" />
                  </button>
                )}
              </div>
              {loading && i % 5 === 1 ? <Skeleton className="h-9" /> : visible.map((e) => <EntryChip key={e.key} entry={e} onOpen={onOpen} />)}
              {extra > 0 && (
                <Popover
                  className="w-72 p-2"
                  trigger={({ toggle }) => (
                    <button onClick={toggle} className="rounded px-1.5 text-left text-xs font-medium text-ink-muted hover:text-ink">
                      +{extra} more
                    </button>
                  )}
                >
                  <div className="mb-1.5 px-1 text-xs font-semibold text-ink-muted">{format(day, 'EEEE, MMMM d')}</div>
                  <div className="space-y-1">
                    {dayEntries.map((e) => (
                      <EntryChip key={e.key} entry={e} onOpen={onOpen} />
                    ))}
                  </div>
                </Popover>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function AgendaList({
  entries,
  loading,
  onOpen,
  onCreate,
  filtered,
}: {
  entries: CalendarEntry[]
  loading: boolean
  onOpen: (id: string) => void
  onCreate: () => void
  filtered: boolean
}) {
  const { data: users = [] } = useUsers()
  const { data: campaigns = [] } = useCampaigns()
  if (loading)
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    )
  if (!entries.length)
    return (
      <Card>
        <EmptyState
          icon={<CalendarDays className="size-5" />}
          title={filtered ? 'No posts match these filters' : 'Nothing planned this month'}
          description={filtered ? 'Try removing a filter or pick another month.' : 'Plan a few posts ahead and Skipli will publish them on time.'}
          action={
            !filtered && (
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={onCreate}>
                Create post
              </Button>
            )
          }
        />
      </Card>
    )
  const groups = new Map<string, CalendarEntry[]>()
  for (const e of entries) {
    const k = format(e.at, 'yyyy-MM-dd')
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  return (
    <div className="space-y-6">
      {[...groups.entries()].map(([k, list]) => {
        const day = list[0].at
        return (
          <section key={k} className="grid gap-3 sm:grid-cols-[72px_1fr]">
            <div className="flex items-baseline gap-2 sm:block">
              <div className={clsx('text-2xl font-semibold tabular-nums', isToday(day) && 'text-brand-600')}>{format(day, 'd')}</div>
              <div className="text-xs font-medium text-ink-muted">{isToday(day) ? 'Today' : format(day, 'EEE')}</div>
            </div>
            <div className="space-y-2">
              {list.map((e) => (
                <PostRow
                  key={e.key}
                  post={e.post}
                  isRepeat={e.isRepeat}
                  time={formatTime(e.at)}
                  author={users.find((u) => u.id === e.post.createdBy)}
                  campaign={campaigns.find((c) => c.id === e.post.campaignId)}
                  onOpen={() => onOpen(e.post.id)}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

