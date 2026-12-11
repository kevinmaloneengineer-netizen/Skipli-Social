import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addMonths,
  addWeeks,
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
import { fromLocal, iso, now, zoneLabel } from '@/lib/zone'
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Repeat, Sparkles } from 'lucide-react'
import { useCampaigns, usePostActions, usePosts, useSession, useSettings, useUsers } from '@/api/hooks'
import type { Post } from '@/api/types'
import { canChangePost } from '@/domain/permissions'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { formatWhen } from '@/lib/format'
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

type View = 'month' | 'week' | 'list'
const isMobile = () => window.matchMedia('(max-width: 767px)').matches
/** Posts that haven't gone out yet can be dragged to another day. */
const MOVABLE: Post['status'][] = ['draft', 'scheduled', 'paused', 'awaiting_approval', 'changes_requested']

/** Drag and drop on the calendar: who may move what, and moving it (same time of day, new date). */
function useMovePost() {
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const { reschedule } = usePostActions()
  const toast = useToast()
  const canMove = (e: CalendarEntry) => !e.isRepeat && MOVABLE.includes(e.post.status) && !!session && !!settings && canChangePost(session.user, settings, e.post)
  const move = (e: CalendarEntry, day: Date) => {
    if (isSameDay(e.at, day)) return
    const at = fromLocal(format(day, 'yyyy-MM-dd'), format(e.at, 'HH:mm'))
    if (at < new Date()) return toast.error('That time has already passed. Drop it on a later day.')
    reschedule.mutate(
      { id: e.post.id, at: iso(at) },
      {
        onSuccess: (p) => toast.success(p.status === 'awaiting_approval' && e.post.status === 'scheduled' ? `Moved to ${formatWhen(iso(at))}. Sent back for approval.` : `Moved to ${formatWhen(iso(at))}`),
        onError: (err) => toast.error(errorMessage(err)),
      },
    )
  }
  return { canMove, move, pending: reschedule.isPending }
}

/** Shared drag state: which entry is being dragged and which day it's over. */
interface Drag {
  entry: CalendarEntry | null
  over: string | null
  start: (e: CalendarEntry) => void
  enter: (day: Date) => void
  drop: (day: Date) => void
  end: () => void
}

function useDrag(move: (e: CalendarEntry, day: Date) => void): Drag {
  const [entry, setEntry] = useState<CalendarEntry | null>(null)
  const [over, setOver] = useState<string | null>(null)
  return {
    entry,
    over,
    start: setEntry,
    enter: (day) => setOver(format(day, 'yyyy-MM-dd')),
    drop: (day) => {
      if (entry) move(entry, day)
      setEntry(null)
      setOver(null)
    },
    end: () => {
      setEntry(null)
      setOver(null)
    },
  }
}

export function CalendarPage() {
  const [anchor, setAnchor] = useState(() => now())
  const [view, setView] = useState<View>(() => (isMobile() ? 'list' : 'month'))
  const [filters, setFilters] = useState<PostFilterValue>(EMPTY_FILTERS)
  const navigate = useNavigate()
  const openPost = (id: string) => navigate(`/posts/${id}`)
  const { canMove, move } = useMovePost()
  const drag = useDrag(move)

  const month = startOfMonth(anchor)
  const gridStart = view === 'week' ? startOfWeek(anchor) : startOfWeek(month)
  const gridEnd = view === 'week' ? endOfWeek(anchor) : endOfWeek(endOfMonth(month))
  const range = view === 'list' ? { from: month, to: endOfMonth(month) } : { from: gridStart, to: gridEnd }
  const step = (n: number) => setAnchor(view === 'week' ? addWeeks(anchor, n) : addMonths(anchor, n))
  const isCurrent = view === 'week' ? isSameDay(startOfWeek(anchor), startOfWeek(now())) : isSameMonth(anchor, now())
  const heading =
    view === 'week'
      ? isSameMonth(gridStart, gridEnd)
        ? `${format(gridStart, 'MMM d')} – ${format(gridEnd, 'd, yyyy')}`
        : `${format(gridStart, 'MMM d')} – ${format(gridEnd, 'MMM d, yyyy')}`
      : format(month, 'MMMM yyyy')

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
  const unit = view === 'week' ? 'week' : 'month'

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Everything scheduled, waiting for approval and already published, by day. Drag a post to move it."
        actions={
          <>
            <Button icon={<Sparkles className="size-4" />} onClick={() => navigate('/calendar/plan')}>
              Plan week with AI
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
              New post
            </Button>
          </>
        }
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <IconButton label={`Previous ${unit}`} onClick={() => step(-1)} className="border border-line bg-surface">
              <ChevronLeft className="size-4" />
            </IconButton>
            <IconButton label={`Next ${unit}`} onClick={() => step(1)} className="border border-line bg-surface">
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <h2 className="min-w-36 text-lg font-semibold">{heading}</h2>
          <Button size="sm" onClick={() => setAnchor(now())} disabled={isCurrent}>
            Today
          </Button>
          <div className="ml-auto">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'month', label: 'Month', icon: <LayoutGrid className="size-3.5" /> },
                { value: 'week', label: 'Week', icon: <CalendarRange className="size-3.5" /> },
                { value: 'list', label: 'List', icon: <List className="size-3.5" /> },
              ]}
            />
          </div>
        </div>

        <PostFilterBar value={filters} onChange={setFilters} />

        {view === 'month' && (
          <MonthGrid month={month} start={gridStart} end={gridEnd} entries={entries} loading={isLoading} onOpen={openPost} onCreate={createOn} drag={drag} canMove={canMove} />
        )}
        {view === 'week' && <WeekGrid start={gridStart} entries={entries} loading={isLoading} onOpen={openPost} onCreate={createOn} drag={drag} canMove={canMove} />}
        {view === 'list' && <AgendaList entries={entries} loading={isLoading} onOpen={openPost} onCreate={() => navigate('/posts/new')} filtered={nFilters > 0} />}

        <Legend />
      </div>
    </>
  )
}

/** Props a day cell needs to accept dropped posts. */
function dropProps(day: Date, drag: Drag, past: boolean) {
  return {
    onDragOver: (ev: React.DragEvent) => {
      if (!drag.entry || past) return
      ev.preventDefault()
      ev.dataTransfer.dropEffect = 'move'
      if (drag.over !== format(day, 'yyyy-MM-dd')) drag.enter(day)
    },
    onDrop: (ev: React.DragEvent) => {
      ev.preventDefault()
      if (!past) drag.drop(day)
    },
  }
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

function EntryChip({ entry, onOpen, drag, movable = false, roomy = false }: { entry: CalendarEntry; onOpen: (id: string) => void; drag?: Drag; movable?: boolean; roomy?: boolean }) {
  const p = entry.post
  const status = entry.isRepeat ? 'scheduled' : p.status
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        onOpen(p.id)
      }}
      draggable={movable}
      onDragStart={(ev) => {
        ev.dataTransfer.effectAllowed = 'move'
        ev.dataTransfer.setData('text/plain', p.id)
        drag?.start(entry)
      }}
      onDragEnd={() => drag?.end()}
      title={movable ? `${truncate(p.caption, 120)}\n\nDrag to another day to move it.` : truncate(p.caption, 120)}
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
        movable && 'cursor-grab active:cursor-grabbing',
        drag?.entry?.key === entry.key && 'opacity-40',
        roomy && 'py-2',
      )}
    >
      {p.media[0] && <img src={p.media[0].url} alt="" className="size-5 shrink-0 rounded object-cover" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-medium text-ink-muted tabular-nums">
          {format(entry.at, 'h:mma').toLowerCase()}
          {(entry.isRepeat || p.recurrence) && <Repeat className="size-2.5" />}
        </span>
        <span className={clsx('block text-ink', roomy ? 'line-clamp-3' : 'truncate')}>{truncate(p.caption, roomy ? 90 : 40) || 'No caption'}</span>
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
  drag,
  canMove,
}: {
  month: Date
  start: Date
  end: Date
  entries: CalendarEntry[]
  loading: boolean
  onOpen: (id: string) => void
  onCreate: (day: Date) => void
  drag: Drag
  canMove: (e: CalendarEntry) => boolean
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
              {...dropProps(day, drag, past)}
              className={clsx(
                'group relative flex min-h-32 flex-col gap-1 border-line p-1.5 transition-colors',
                i % 7 !== 6 && 'border-r',
                i < days.length - 7 && 'border-b',
                outside && 'bg-canvas/60',
                drag.entry && past && 'bg-sunken/60',
                drag.over === format(day, 'yyyy-MM-dd') && !past && 'bg-brand-50 ring-2 ring-brand-300 ring-inset',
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
              {loading && i % 5 === 1 ? <Skeleton className="h-9" /> : visible.map((e) => <EntryChip key={e.key} entry={e} onOpen={onOpen} drag={drag} movable={canMove(e)} />)}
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

function WeekGrid({
  start,
  entries,
  loading,
  onOpen,
  onCreate,
  drag,
  canMove,
}: {
  start: Date
  entries: CalendarEntry[]
  loading: boolean
  onOpen: (id: string) => void
  onCreate: (day: Date) => void
  drag: Drag
  canMove: (e: CalendarEntry) => boolean
}) {
  const days = eachDayOfInterval({ start, end: endOfWeek(start) })
  const today = startOfDay(now())
  return (
    <Card className="overflow-x-auto">
      <div className="grid min-w-[840px] grid-cols-7">
        {days.map((day, i) => {
          const past = isBefore(day, today)
          const list = entries.filter((e) => isSameDay(e.at, day)).sort((a, b) => +a.at - +b.at)
          return (
            <div
              key={iso(day)}
              {...dropProps(day, drag, past)}
              className={clsx(
                'group flex min-h-[420px] flex-col border-line transition-colors',
                i < 6 && 'border-r',
                drag.entry && past && 'bg-sunken/60',
                drag.over === format(day, 'yyyy-MM-dd') && !past && 'bg-brand-50 ring-2 ring-brand-300 ring-inset',
              )}
            >
              <div className="flex items-center justify-between border-b border-line bg-canvas px-2.5 py-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs font-medium text-ink-muted">{format(day, 'EEE')}</span>
                  <span className={clsx('flex size-6 items-center justify-center rounded-full text-sm font-semibold', isToday(day) ? 'bg-brand-600 text-white' : 'text-ink')}>{format(day, 'd')}</span>
                </div>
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
              <div className="flex flex-1 flex-col gap-1.5 p-1.5">
                {loading ? <Skeleton className="h-16" /> : list.map((e) => <EntryChip key={e.key} entry={e} onOpen={onOpen} drag={drag} movable={canMove(e)} roomy />)}
                {!loading && !list.length && !past && <p className="px-1 pt-1 text-xs text-ink-subtle">Nothing planned</p>}
              </div>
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

