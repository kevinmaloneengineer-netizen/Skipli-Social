import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, format, parseISO } from 'date-fns'
import { CalendarPlus, RefreshCw, Sparkles } from 'lucide-react'
import { useAccounts, usePlanWeek, useSavePost, useSettings } from '@/api/hooks'
import type { PlannedPost, Platform, Voice } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Checkbox, Chip, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { PageHeader } from '@/components/PageHeader'
import { PlatformIcon } from '@/components/PlatformIcon'
import { VOICES } from '@/components/caption/AiAssistant'
import { PLATFORM_RULES, defaultOptions } from '@/domain/platforms'
import { fromLocal, iso, now, zoneLabel } from '@/lib/zone'
import { pluralize } from '@/lib/format'

interface Row extends PlannedPost {
  key: string
  picked: boolean
}

const today = () => format(now(), 'yyyy-MM-dd')

/** AI drafts a week of posts from one short brief; the owner edits, picks and adds them to the calendar as drafts. */
export function PlanWeekPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const { data: settings } = useSettings()
  const plan = usePlanWeek()
  const save = useSavePost()

  const connected = accounts.filter((a) => a.status === 'connected')
  const [brief, setBrief] = useState('')
  const [startDate, setStartDate] = useState(() => format(addDays(now(), 1), 'yyyy-MM-dd'))
  const [count, setCount] = useState(5)
  const [accountIds, setAccountIds] = useState<string[] | null>(null)
  const [voice, setVoice] = useState<Voice | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [adding, setAdding] = useState(false)

  // Default to the Facebook and Instagram pages, the channels most restaurants post to every week.
  const chosen = accountIds ?? connected.filter((a) => a.platform === 'facebook' || a.platform === 'instagram').map((a) => a.id)
  const platforms = [...new Set(connected.filter((a) => chosen.includes(a.id)).map((a) => a.platform))] as Platform[]
  const tone = voice ?? settings?.ai.voice ?? 'friendly'
  const toggle = (id: string) => setAccountIds(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])

  const generate = () => {
    if (!brief.trim()) return toast.error('Tell the AI what this week is about first.')
    if (!platforms.length) return toast.error('Pick at least one channel.')
    if (startDate < today()) return toast.error('Start today or later.')
    plan.mutate(
      { brief: brief.trim(), startDate, count, platforms, voice: tone },
      {
        onSuccess: (list) => setRows(list.map((p, i) => ({ ...p, key: `${i}-${p.date}-${p.time}`, picked: !isPast(p) }))),
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  }

  const update = (key: string, patch: Partial<Row>) => setRows((r) => r && r.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const picked = (rows ?? []).filter((r) => r.picked && !isPast(r) && r.caption.trim())

  const addAll = async () => {
    if (!picked.length) return
    setAdding(true)
    const targets = connected.filter((a) => chosen.includes(a.id))
    const options = Object.assign({}, ...platforms.map((p) => defaultOptions(p)))
    let done = 0
    try {
      for (const r of picked) {
        await save.mutateAsync({
          input: {
            caption: r.caption.trim(),
            media: [],
            targets: targets.map((a) => ({ accountId: a.id, caption: null })),
            options,
            scheduledAt: iso(fromLocal(r.date, r.time)),
            recurrence: null,
            campaignId: null,
            source: { app: 'ai_plan', title: r.title },
          },
          intent: 'draft',
        })
        done++
      }
      toast.success(`Added ${pluralize(done, 'draft')} to the calendar. Add a photo to each, then schedule it.`)
      navigate('/calendar')
    } catch (e) {
      toast.error(done ? `Added ${done} of ${picked.length}. ${errorMessage(e)}` : errorMessage(e))
      setAdding(false)
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Calendar', to: '/calendar' }, { label: 'Plan week with AI' }]}
        title="Plan week with AI"
        description="Say what’s happening this week. AI drafts the posts and spreads them over the days; you check them before anything is scheduled."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Card className="h-fit space-y-5 p-5">
          <Field label="What’s this week about?" hint="Specials, events, new dishes, holidays. A few lines is enough.">
            <Textarea
              rows={5}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder={'New mango sticky rice from Thursday\nLive music Saturday night\nRemind people we deliver'}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start on">
              <Input type="date" value={startDate} min={today()} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="Posts">
              <Select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} posts
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Post to">
            {connected.length ? (
              <div className="flex flex-wrap gap-2">
                {connected.map((a) => (
                  <Chip key={a.id} selected={chosen.includes(a.id)} onClick={() => toggle(a.id)} icon={<PlatformIcon platform={a.platform} className="size-3.5" />}>
                    {a.name}
                  </Chip>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-muted">Connect a channel first.</p>
            )}
          </Field>
          <Field label="Voice">
            <Select value={tone} onChange={(e) => setVoice(e.target.value as Voice)}>
              {VOICES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="primary" className="w-full" icon={rows ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />} onClick={generate} loading={plan.isPending}>
            {rows ? 'Plan again' : 'Plan my week'}
          </Button>
          <p className="text-xs text-ink-subtle">Times are in {zoneLabel()}. AI won’t make up prices or deals: check every post before it goes out.</p>
        </Card>

        <div className="min-w-0 space-y-3">
          {plan.isPending ? (
            [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)
          ) : !rows ? (
            <Card>
              <EmptyState icon={<CalendarPlus className="size-5" />} title="Your week shows up here" description="Write a short brief and press Plan my week. Nothing is added until you say so." />
            </Card>
          ) : rows.length === 0 ? (
            <Card>
              <EmptyState title="AI didn’t come up with anything" description="Add a bit more detail to the brief and try again." />
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-muted">
                  {picked.length} of {rows.length} picked. They’re saved as drafts, so add a photo and schedule them when ready.
                </p>
                <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={addAll} loading={adding} disabled={!picked.length}>
                  Add {pluralize(picked.length, 'draft')} to calendar
                </Button>
              </div>
              {rows.map((r) => (
                <PlannedCard key={r.key} row={r} platforms={platforms} onChange={(patch) => update(r.key, patch)} />
              ))}
            </>
          )}
        </div>
      </div>
    </>
  )
}

function isPast(p: Pick<PlannedPost, 'date' | 'time'>) {
  return fromLocal(p.date, p.time) < new Date()
}

function PlannedCard({ row, platforms, onChange }: { row: Row; platforms: Platform[]; onChange: (patch: Partial<Row>) => void }) {
  const past = isPast(row)
  const limit = Math.min(...platforms.map((p) => PLATFORM_RULES[p].captionLimit))
  const over = row.caption.length > limit
  return (
    <Card className={clsx('p-4', (!row.picked || past) && 'opacity-60')}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Checkbox checked={row.picked && !past} disabled={past} onChange={(v) => onChange({ picked: v })} label={row.title || 'Post'} />
        <div className="ml-auto flex items-center gap-2">
          <Input type="date" value={row.date} min={today()} onChange={(e) => e.target.value && onChange({ date: e.target.value })} className="w-40" aria-label="Day" />
          <Input type="time" value={row.time} onChange={(e) => e.target.value && onChange({ time: e.target.value })} className="w-28" aria-label="Time" />
        </div>
      </div>
      <Textarea rows={4} value={row.caption} onChange={(e) => onChange({ caption: e.target.value })} aria-label={`Caption for ${row.title}`} />
      <div className="mt-1.5 flex justify-between text-xs">
        <span className={past ? 'text-danger-600' : 'text-ink-subtle'}>{past ? 'This time has passed. Pick a later one.' : format(parseISO(row.date), 'EEEE, MMM d')}</span>
        <span className={over ? 'text-danger-600' : 'text-ink-subtle'}>
          {row.caption.length}/{limit}
        </span>
      </div>
    </Card>
  )
}
