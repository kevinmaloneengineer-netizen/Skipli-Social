import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { addHours, format, setMinutes, startOfHour } from 'date-fns'
import { fromLocal, iso, now, zoneLabel, zoned } from '@/lib/zone'
import { AlertCircle, CalendarClock, CheckCircle2, Eye, FileText, Lightbulb, Send, Sparkles, Undo2, Zap } from 'lucide-react'
import { useAccounts, useCampaigns, useMedia, usePost, useSavePost, useSession, useSettings, useTemplates } from '@/api/hooks'
import type { Platform, PlatformOptions, PostInput, PostMedia, PostSource, Recurrence, SaveIntent, SocialAccount } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Input, Segmented, Select, Switch } from '@/components/ui/Field'
import { Card, EmptyState, PageLoader } from '@/components/ui/Misc'
import { Popover } from '@/components/ui/Popover'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { CaptionEditor, ToolButton, type CaptionEditorHandle } from '@/components/caption/CaptionEditor'
import { AiAssistant } from '@/components/caption/AiAssistant'
import { PlatformIcon } from '@/components/PlatformIcon'
import { PostPreview } from '@/components/PostPreview'
import { StatusBadge } from '@/components/StatusBadge'
import { PageHeader, type Crumb } from '@/components/PageHeader'
import { CampaignModal } from '@/features/campaigns/CampaignModal'
import { isEditable, postTitle } from '@/domain/posts'
import { PLATFORM_RULES, defaultOptions, validateForPlatform } from '@/domain/platforms'
import { canChangePost, canPublishDirectly } from '@/domain/permissions'
import { resolvePlaceholders } from '@/domain/placeholders'
import { RECURRENCE_LABELS } from '@/domain/recurrence'
import { formatWhen } from '@/lib/format'
import { readPrefs, writePrefs } from '@/lib/prefs'
import { AccountPicker } from './AccountPicker'
import { MediaSection } from './MediaSection'
import { PlatformSettings } from './PlatformSettings'

interface Draft {
  caption: string
  /** accountId → custom caption (absent = uses main caption) */
  overrides: Record<string, string>
  accountIds: string[]
  media: PostMedia[]
  options: PlatformOptions
  when: 'now' | 'schedule'
  date: string
  time: string
  repeat: 'none' | Recurrence['frequency']
  until: string
  campaignId: string
  addHashtags: boolean
  addSignature: boolean
}

function nextSlot() {
  return setMinutes(startOfHour(addHours(now(), 1)), 0)
}

function emptyDraft(): Draft {
  const slot = nextSlot()
  return {
    caption: '',
    overrides: {},
    accountIds: [],
    media: [],
    options: {},
    when: 'now',
    date: format(slot, 'yyyy-MM-dd'),
    time: format(slot, 'HH:mm'),
    repeat: 'none',
    until: '',
    campaignId: '',
    addHashtags: false,
    addSignature: false,
  }
}

export function ComposerPage() {
  const { postId } = useParams()
  const { data: existing, isLoading, isError } = usePost(postId)
  const { data: accounts } = useAccounts()
  const { data: settings } = useSettings()
  const { data: session } = useSession()
  const navigate = useNavigate()

  if ((postId && isLoading) || !accounts || !settings || !session) return <PageLoader />
  if (postId && (isError || !existing))
    return (
      <Blocked crumbs={[{ label: 'Posts', to: '/posts' }, { label: 'Not found' }]}>
        <EmptyState title="Post not found" description="It may have been deleted." action={<Button onClick={() => navigate('/posts')}>Back to posts</Button>} />
      </Blocked>
    )
  if (existing && !isEditable(existing))
    return (
      <Blocked crumbs={[{ label: 'Posts', to: '/posts' }, { label: postTitle(existing, 40), to: `/posts/${existing.id}` }, { label: 'Edit' }]}>
        <EmptyState
          title="Published posts can’t be edited"
          description="Social networks don’t allow changing most published posts. Duplicate it to post a new version."
          action={<Button onClick={() => navigate(`/posts/${existing.id}`)}>View post</Button>}
        />
      </Blocked>
    )
  if (existing && !canChangePost(session.user, settings, existing))
    return (
      <Blocked crumbs={[{ label: 'Posts', to: '/posts' }, { label: postTitle(existing, 40), to: `/posts/${existing.id}` }, { label: 'Edit' }]}>
        <EmptyState
          title="This post belongs to a teammate"
          description="Only the person who wrote it or a reviewer can edit it. Duplicate it to make your own version."
          action={<Button onClick={() => navigate(`/posts/${existing.id}`)}>View post</Button>}
        />
      </Blocked>
    )
  return <Composer key={postId ?? 'new'} accounts={accounts} />
}

function Blocked({ crumbs, children }: { crumbs: Crumb[]; children: React.ReactNode }) {
  return (
    <>
      <PageHeader crumbs={crumbs} title="Edit post" />
      <Card>{children}</Card>
    </>
  )
}

function Composer({ accounts }: { accounts: SocialAccount[] }) {
  const { postId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const { data: existing } = usePost(postId)
  const { data: settings } = useSettings()
  const { data: session } = useSession()
  const { data: campaigns = [] } = useCampaigns()
  const { data: templates = [] } = useTemplates()
  const save = useSavePost()
  const editor = useRef<CaptionEditorHandle>(null)

  const [draft, setDraft] = useState<Draft>(() => initialDraft())
  const [initial] = useState(() => JSON.stringify(draft))
  const [tab, setTab] = useState<string>('all')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [newCampaign, setNewCampaign] = useState(false)
  const dirty = JSON.stringify(draft) !== initial

  function initialDraft(): Draft {
    const d = emptyDraft()
    if (existing) {
      const at = existing.scheduledAt ? zoned(existing.scheduledAt) : null
      const future = at && at > new Date()
      return {
        ...d,
        caption: existing.caption,
        overrides: Object.fromEntries(existing.targets.filter((t) => t.caption !== null).map((t) => [t.accountId, t.caption!])),
        accountIds: existing.targets.map((t) => t.accountId).filter((id) => accounts.some((a) => a.id === id)),
        media: existing.media,
        options: existing.options,
        when: future ? 'schedule' : 'now',
        date: future ? format(at, 'yyyy-MM-dd') : d.date,
        time: future ? format(at, 'HH:mm') : d.time,
        repeat: existing.recurrence?.frequency ?? 'none',
        until: existing.recurrence?.until ?? '',
        campaignId: existing.campaignId ?? '',
      }
    }
    // New post: prefill from links (calendar day, template, library, campaign) and settings.
    const last = readPrefs().lastAccountIds?.filter((id) => accounts.some((a) => a.id === id && a.status === 'connected'))
    d.accountIds = last?.length ? last : accounts.filter((a) => a.status === 'connected' && ['facebook', 'instagram'].includes(a.platform)).map((a) => a.id)
    const date = params.get('date')
    if (date) {
      d.when = 'schedule'
      d.date = date
      if (date === format(now(), 'yyyy-MM-dd')) d.time = format(nextSlot(), 'HH:mm')
      else d.time = '11:00'
    }
    d.campaignId = params.get('campaign') ?? ''
    // The assistant chat can hand over a caption it wrote.
    d.caption = params.get('caption') ?? d.caption
    d.addHashtags = !!settings?.defaults.useHashtags
    d.addSignature = !!settings?.defaults.useSignature
    return d
  }

  // "Turn into post" from Skipli Content: /posts/new?from=content&run=<id>&idea=<n>[&title=…&caption=…]
  const source = useContentHandoff(postId ? null : params, (draftFromContent) =>
    setDraft((d) => {
      const next = { ...d }
      if (!d.caption.trim() && draftFromContent.caption) next.caption = draftFromContent.caption
      if (draftFromContent.suggestedAt) {
        const at = zoned(draftFromContent.suggestedAt)
        if (at > new Date()) Object.assign(next, { when: 'schedule', date: format(at, 'yyyy-MM-dd'), time: format(at, 'HH:mm') })
      }
      return next
    }),
  )

  // Links from the Library pass ?media=<ids> or ?template=<id>; apply them once their data has loaded.
  const paramMedia = useMediaForParam(postId ? null : params.get('media'))
  const paramTemplate = postId ? undefined : templates.find((t) => t.id === params.get('template'))
  const applied = useRef({ media: false, template: false })
  useEffect(() => {
    if (!applied.current.media && paramMedia.length) {
      applied.current.media = true
      setDraft((d) => ({ ...d, media: paramMedia }))
    }
    if (!applied.current.template && paramTemplate) {
      applied.current.template = true
      setDraft((d) => (d.caption ? d : { ...d, caption: paramTemplate.caption }))
    }
  }, [paramMedia, paramTemplate])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const selected = accounts.filter((a) => draft.accountIds.includes(a.id))
  const platforms = [...new Set(selected.map((a) => a.platform))] as Platform[]
  const restaurant = session!.restaurant

  // Options default per selected platform
  const options: PlatformOptions = useMemo(() => {
    const o: PlatformOptions = { ...draft.options }
    for (const p of platforms) if (!o[p]) Object.assign(o, defaultOptions(p))
    return o
  }, [draft.options, platforms.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const withDefaults = (text: string) => {
    let t = text.trimEnd()
    if (draft.addHashtags && settings?.defaults.hashtags && !t.includes(settings.defaults.hashtags)) t += `\n\n${settings.defaults.hashtags}`
    if (draft.addSignature && settings?.defaults.signature && !t.includes(settings.defaults.signature)) t += `\n\n${settings.defaults.signature}`
    return t
  }
  const captionFor = (accountId: string) => withDefaults(draft.overrides[accountId] ?? draft.caption)
  const scheduledAt = draft.when === 'schedule' ? fromLocal(draft.date, draft.time) : null

  // ── validation ─────────────────────────────────────────────────────────
  const issues = useMemo(() => {
    const list: { key: string; platform?: Platform; text: string; onFix?: () => void }[] = []
    if (!selected.length) list.push({ key: 'acc', text: 'Choose at least one channel.', onFix: () => document.getElementById('channels')?.scrollIntoView({ behavior: 'smooth' }) })
    for (const a of selected) {
      if (a.status === 'expired') list.push({ key: `exp-${a.id}`, platform: a.platform, text: `${a.name} needs reconnecting.`, onFix: () => navigate('/channels') })
      for (const msg of validateForPlatform(a.platform, captionFor(a.id), draft.media, options))
        list.push({
          key: `${a.id}-${msg}`,
          platform: a.platform,
          text: `${PLATFORM_RULES[a.platform].label}: ${msg}`,
          onFix: () => {
            setPreviewId(a.id)
            if (/caption|hashtag|characters/i.test(msg)) setTab(draft.overrides[a.id] !== undefined ? a.id : 'all')
            document.getElementById(/photo|video|image|media/i.test(msg) ? 'content' : /caption|hashtag|characters/i.test(msg) ? 'content' : 'platform-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          },
        })
    }
    const toWhen = () => document.getElementById('publishing')?.scrollIntoView({ behavior: 'smooth' })
    if (scheduledAt && scheduledAt < new Date()) list.push({ key: 'past', text: 'The scheduled time has passed. Pick a later time.', onFix: toWhen })
    if (draft.repeat !== 'none' && draft.when !== 'schedule') list.push({ key: 'rep', text: 'Repeating posts need a schedule.', onFix: toWhen })
    if (draft.until && scheduledAt && draft.until < draft.date) list.push({ key: 'until', text: 'The repeat end date is before the first post.', onFix: toWhen })
    // Collapse duplicate messages across accounts of the same platform.
    return list.filter((x, i) => list.findIndex((y) => y.text === x.text) === i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, selected, options, settings])

  const canDirect = settings && session ? canPublishDirectly(session.user, settings) : false
  const limits = (tab === 'all' ? selected.filter((a) => draft.overrides[a.id] === undefined) : selected.filter((a) => a.id === tab)).map((a) => ({
    label: PLATFORM_RULES[a.platform].label,
    limit: PLATFORM_RULES[a.platform].captionLimit,
  }))
  const maxMedia = selected.length ? Math.min(...selected.map((a) => PLATFORM_RULES[a.platform].maxMedia)) : 10

  // ── save ───────────────────────────────────────────────────────────────
  const toInput = (): PostInput => ({
    caption: withDefaults(draft.caption),
    media: draft.media,
    targets: draft.accountIds.map((id) => ({ accountId: id, caption: draft.overrides[id] !== undefined ? withDefaults(draft.overrides[id]) : null })),
    options: Object.fromEntries(Object.entries(options).filter(([p]) => platforms.includes(p as Platform))),
    scheduledAt: scheduledAt ? iso(scheduledAt) : null,
    recurrence: draft.repeat !== 'none' && draft.when === 'schedule' ? { frequency: draft.repeat, until: draft.until || null } : null,
    campaignId: draft.campaignId || null,
    ...(!existing && source ? { source } : {}),
  })

  const submit = (intent: SaveIntent) => {
    writePrefs({ lastAccountIds: draft.accountIds })
    save.mutate(
      { id: postId, input: toInput(), intent },
      {
        onSuccess: (post) => {
          const msg = {
            draft: 'Draft saved',
            submit: 'Sent for approval. Reviewers have been notified.',
            publish: post.status === 'scheduled' ? `Scheduled for ${formatWhen(post.scheduledAt!)}` : post.status === 'published' ? 'Published' : 'Published, but some channels failed',
          }[intent]
          if (post.status === 'failed') toast.error(msg)
          else toast.success(msg)
          skipGuard.current = true
          navigate(intent === 'draft' ? '/posts?view=drafts' : `/posts/${post.id}`)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  }

  const backTo = existing ? `/posts/${existing.id}` : '/posts'
  const cancel = () => navigate(backTo)

  // Leaving with unsaved changes (Cancel, sidebar, back button) asks first.
  const skipGuard = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !skipGuard.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    confirm({ title: 'Discard changes?', message: 'You have unsaved changes to this post.', confirmLabel: 'Discard', danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  // Keep the preview + caption tab pointed at selected accounts.
  const previewAccount = selected.find((a) => a.id === previewId) ?? selected[0]
  useEffect(() => {
    if (tab !== 'all' && !draft.accountIds.includes(tab)) setTab('all')
  }, [draft.accountIds, tab])

  const currentCaption = tab === 'all' ? draft.caption : draft.overrides[tab] ?? draft.caption
  const setCaption = (v: string) => (tab === 'all' ? set('caption', v) : set('overrides', { ...draft.overrides, [tab]: v }))
  const tabAccount = selected.find((a) => a.id === tab)

  const publishLabel = draft.when === 'schedule' ? (draft.repeat !== 'none' ? 'Schedule series' : 'Schedule') : 'Publish now'
  const blocking = issues.length > 0
  const title = existing ? (existing.status === 'draft' ? 'Edit draft' : 'Edit post') : 'New post'
  const crumbs: Crumb[] = existing
    ? [{ label: 'Posts', to: '/posts' }, { label: postTitle(existing, 40), to: `/posts/${existing.id}` }, { label: 'Edit' }]
    : [{ label: 'Posts', to: '/posts' }, { label: 'New post' }]

  const previewPane = (
    <div className="space-y-3">
      {selected.length > 1 && (
        <div className="scrollbar-thin flex gap-1.5 overflow-x-auto">
          {selected.map((a) => (
            <button
              key={a.id}
              onClick={() => setPreviewId(a.id)}
              className={clsx(
                'flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium',
                previewAccount?.id === a.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-muted hover:text-ink',
              )}
            >
              <PlatformIcon platform={a.platform} mono={previewAccount?.id === a.id} className="size-3.5" />
              {PLATFORM_RULES[a.platform].label}
            </button>
          ))}
        </div>
      )}
      {previewAccount ? (
        <PostPreview
          account={previewAccount}
          caption={settings && session ? resolvePlaceholders(captionFor(previewAccount.id), settings.placeholders, restaurant, scheduledAt ?? now()) : captionFor(previewAccount.id)}
          media={draft.media}
          options={options}
          timeLabel={scheduledAt ? format(scheduledAt, 'MMM d') : 'Just now'}
        />
      ) : (
        <EmptyState icon={<Eye className="size-5" />} title="Nothing to preview yet" description="Choose a channel to see how your post will look there." className="py-10" />
      )}
      {previewAccount && <p className="text-center text-xs text-ink-subtle">Approximate preview. Placeholders are filled in.</p>}
    </div>
  )

  return (
    <>
      <PageHeader
        sticky
        crumbs={crumbs}
        title={title}
        meta={existing && <StatusBadge status={existing.status} />}
        actions={
          <>
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            <Button onClick={() => submit('draft')} loading={save.isPending && save.variables?.intent === 'draft'} disabled={save.isPending}>
              Save draft
            </Button>
            {canDirect ? (
              <Button
                variant="primary"
                icon={draft.when === 'schedule' ? <CalendarClock className="size-4" /> : <Send className="size-4" />}
                disabled={blocking || save.isPending}
                loading={save.isPending && save.variables?.intent === 'publish'}
                onClick={() => submit('publish')}
              >
                {publishLabel}
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={<Send className="size-4" />}
                disabled={blocking || save.isPending}
                loading={save.isPending && save.variables?.intent === 'submit'}
                onClick={() => submit('submit')}
              >
                {existing?.status === 'changes_requested' ? 'Resubmit for approval' : 'Submit for approval'}
              </Button>
            )}
          </>
        }
      />

      {existing?.status === 'changes_requested' && (
        <div className="mb-5 rounded-xl border border-warning-500/30 bg-warning-50 px-4 py-3 text-[13px] text-warning-700">
          <b>Requested changes:</b> “{[...existing.activity].reverse().find((e) => e.type === 'changes_requested')?.note}” Fix it, then submit again.
        </div>
      )}
      {source?.app === 'content' && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] text-brand-800">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-600" />
          <p>
            <b>From Skipli Content:</b> {source.title}. The caption is filled in; add a photo, pick channels and a time, then post it like any other.
          </p>
        </div>
      )}
      {!canDirect && !existing && (
        <p className="mb-5 rounded-xl bg-review-50 px-4 py-3 text-[13px] text-review-700">Your posts are reviewed before they go live. A reviewer gets notified when you submit.</p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          <Section id="channels" step={1} title="Channels" description="Where this post goes.">
            <AccountPicker accounts={accounts} selected={draft.accountIds} onChange={(ids) => set('accountIds', ids)} />
          </Section>

          <Section id="content" step={2} title="Content" description="One caption for every channel. Customize per channel only if you need to.">
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <CaptionTab active={tab === 'all'} onClick={() => setTab('all')}>
                {Object.keys(draft.overrides).some((id) => draft.accountIds.includes(id)) ? 'Main caption' : 'All channels'}
              </CaptionTab>
              {selected.map((a) => (
                <CaptionTab key={a.id} active={tab === a.id} onClick={() => setTab(a.id)} custom={draft.overrides[a.id] !== undefined}>
                  <PlatformIcon platform={a.platform} mono={tab === a.id} className="size-3.5" />
                  <span className="max-w-28 truncate">{a.platform === 'google' ? 'Google' : a.handle}</span>
                </CaptionTab>
              ))}
            </div>

            {tabAccount && draft.overrides[tab] === undefined ? (
              <div className="rounded-xl border border-dashed border-line-strong p-5 text-center">
                <p className="text-sm text-ink">{PLATFORM_RULES[tabAccount.platform].label} uses the main caption.</p>
                <p className="mt-1 text-[13px] text-ink-muted">{PLATFORM_RULES[tabAccount.platform].note}</p>
                <Button size="sm" className="mt-3" onClick={() => set('overrides', { ...draft.overrides, [tab]: draft.caption })}>
                  Write a different caption for {PLATFORM_RULES[tabAccount.platform].label}
                </Button>
              </div>
            ) : (
              <>
                <CaptionEditor
                  ref={editor}
                  value={currentCaption}
                  onChange={setCaption}
                  limits={limits}
                  placeholder={tab === 'all' ? 'What would you like to share? Try “Write with AI” if you’re stuck.' : `Caption just for ${tabAccount ? PLATFORM_RULES[tabAccount.platform].label : ''}`}
                  extraTools={
                    <>
                      <Popover
                        side="top"
                        className="w-80 p-1.5"
                        trigger={({ toggle }) => (
                          <ToolButton onClick={toggle} label="Use a caption template">
                            <FileText className="size-4" />
                            <span className="hidden sm:inline">Templates</span>
                          </ToolButton>
                        )}
                      >
                        {(closeMenu) => (
                          <div className="scrollbar-thin max-h-72 overflow-y-auto">
                            {templates.length === 0 && <p className="p-3 text-xs text-ink-subtle">No templates yet. Create them in Library → Caption templates.</p>}
                            {templates.map((t) => (
                              <button
                                key={t.id}
                                onClick={() => {
                                  setCaption(t.caption)
                                  closeMenu()
                                }}
                                className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-sunken"
                              >
                                <span className="block text-sm font-medium">{t.name}</span>
                                <span className="line-clamp-2 text-xs text-ink-muted">{t.caption}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </Popover>
                      <ToolButton onClick={() => setAiOpen(true)} label="Write with AI" className="ai-rainbow rounded-full! px-3 font-semibold text-ink hover:bg-transparent hover:text-ink hover:brightness-95">
                        <Sparkles className="size-4" />
                        <span className="hidden sm:inline">Write with AI</span>
                      </ToolButton>
                    </>
                  }
                />
                {tabAccount && (
                  <button
                    onClick={() => {
                      const { [tab]: _removed, ...rest } = draft.overrides
                      void _removed
                      set('overrides', rest)
                    }}
                    className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-ink"
                  >
                    <Undo2 className="size-3.5" /> Use the main caption instead
                  </button>
                )}
              </>
            )}

            {(settings?.defaults.hashtags || settings?.defaults.signature) && (
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                {settings.defaults.hashtags && (
                  <label className="flex items-center gap-2.5 text-[13px] text-ink-muted">
                    <Switch checked={draft.addHashtags} onChange={(v) => set('addHashtags', v)} label="Add default hashtags" />
                    Add default hashtags
                  </label>
                )}
                {settings.defaults.signature && (
                  <label className="flex items-center gap-2.5 text-[13px] text-ink-muted">
                    <Switch checked={draft.addSignature} onChange={(v) => set('addSignature', v)} label="Add signature" />
                    Add signature
                  </label>
                )}
              </div>
            )}

            <div className="mt-6 border-t border-line pt-5">
              <h3 className="mb-3 text-[13px] font-semibold">Photos & videos</h3>
              <MediaSection media={draft.media} onChange={(m) => set('media', m)} max={maxMedia} />
            </div>
          </Section>

          {platforms.length > 0 && (
            <Section id="platform-settings" step={3} title="Platform settings" description="Post type and extras that only one platform has." flush>
              <PlatformSettings platforms={platforms} accounts={selected} options={options} onChange={(o) => set('options', o)} orderUrl={restaurant.orderUrl} />
            </Section>
          )}

          <Section id="publishing" step={platforms.length > 0 ? 4 : 3} title="Publishing" description={canDirect ? 'Post right away or pick a time.' : 'Goes live once approved, or at the time you pick.'}>
            <div className="space-y-4">
              <Segmented
                value={draft.when}
                onChange={(v) => set('when', v)}
                options={[
                  { value: 'now', label: canDirect ? 'Publish now' : 'As soon as approved', icon: <Zap className="size-3.5" /> },
                  { value: 'schedule', label: 'Schedule', icon: <CalendarClock className="size-3.5" /> },
                ]}
              />
              {draft.when === 'schedule' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Date">
                    <Input type="date" value={draft.date} min={format(now(), 'yyyy-MM-dd')} onChange={(e) => set('date', e.target.value)} />
                  </Field>
                  <Field label="Time" hint={`Restaurant time (${zoneLabel()})`}>
                    <Input type="time" value={draft.time} onChange={(e) => set('time', e.target.value)} step={300} />
                  </Field>
                  <Field label="Repeat">
                    <Select value={draft.repeat} onChange={(e) => set('repeat', e.target.value as Draft['repeat'])}>
                      <option value="none">Doesn’t repeat</option>
                      {(['daily', 'weekly', 'monthly'] as const).map((f) => (
                        <option key={f} value={f}>
                          {RECURRENCE_LABELS[f]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {draft.repeat !== 'none' && (
                    <Field label="Repeat until" optional hint="Leave empty to keep repeating">
                      <Input type="date" value={draft.until} min={draft.date} onChange={(e) => set('until', e.target.value)} />
                    </Field>
                  )}
                </div>
              )}
              <Field label="Campaign" optional hint="Group related posts to track them together.">
                <Select value={draft.campaignId} onChange={(e) => (e.target.value === '__new' ? setNewCampaign(true) : set('campaignId', e.target.value))}>
                  <option value="">No campaign</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="__new">+ New campaign…</option>
                </Select>
              </Field>
            </div>
          </Section>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-36">
          <Checklist issues={issues} summary={scheduledAt ? `${canDirect ? 'Publishes' : 'Goes live'} ${formatWhen(scheduledAt)}${draft.repeat !== 'none' ? `, ${RECURRENCE_LABELS[draft.repeat].toLowerCase()}` : ''}` : canDirect ? 'Publishes as soon as you click Publish' : 'Publishes as soon as it’s approved'} />
          <div>
            <h2 className="mb-2 text-[13px] font-semibold text-ink-muted">Preview</h2>
            <div className="scrollbar-thin rounded-2xl bg-sunken p-4 lg:max-h-[calc(100dvh-320px)] lg:overflow-y-auto">{previewPane}</div>
          </div>
        </aside>
      </div>

      <AiAssistant
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        currentCaption={currentCaption}
        platform={tabAccount?.platform ?? (platforms.length === 1 ? platforms[0] : undefined)}
        onUse={setCaption}
      />
      <CampaignModal campaign={newCampaign ? 'new' : null} onClose={() => setNewCampaign(false)} onSaved={(c) => set('campaignId', c.id)} />
    </>
  )
}

function Section({ id, step, title, description, children, flush }: { id: string; step: number; title: string; description?: string; children: React.ReactNode; flush?: boolean }) {
  return (
    <Card id={id} className="scroll-mt-40 overflow-hidden">
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sunken text-xs font-semibold text-ink-muted">{step}</span>
        <div>
          <h2 className="text-[15px] font-semibold leading-6">{title}</h2>
          {description && <p className="text-[13px] text-ink-muted">{description}</p>}
        </div>
      </header>
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </Card>
  )
}

function CaptionTab({ active, onClick, children, custom }: { active: boolean; onClick: () => void; children: React.ReactNode; custom?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'relative flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
        active ? 'bg-ink text-white' : 'text-ink-muted hover:bg-sunken hover:text-ink',
      )}
    >
      {children}
      {custom && <span className={clsx('size-1.5 rounded-full', active ? 'bg-brand-300' : 'bg-brand-600')} title="Custom caption" />}
    </button>
  )
}

function Checklist({ issues, summary }: { issues: { key: string; text: string; platform?: Platform; onFix?: () => void }[]; summary: string }) {
  return (
    <Card className="p-4">
      {issues.length === 0 ? (
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-600" />
          <div>
            <div className="text-sm font-semibold text-success-700">Ready to go</div>
            <p className="text-[13px] text-ink-muted">{summary}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <AlertCircle className="size-4 text-warning-500" /> Before you publish
            <span className="ml-auto rounded-full bg-sunken px-2 text-xs font-medium text-ink-muted">{issues.length} left</span>
          </div>
          <ul className="mt-2 space-y-0.5">
            {issues.map((i) => (
              <li key={i.key}>
                <button onClick={i.onFix} className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink hover:bg-sunken">
                  {i.platform ? <PlatformIcon platform={i.platform} className="mt-0.5 size-3.5 shrink-0" /> : <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning-500" />}
                  {i.text}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

function useMediaForParam(param: string | null): PostMedia[] {
  const { data } = useMedia()
  return useMemo(() => {
    const ids = param?.split(',').filter(Boolean) ?? []
    if (!ids.length || !data) return []
    return ids
      .map((id) => data.find((m) => m.id === id))
      .filter((m) => !!m)
      .map((m) => ({ assetId: m.id, url: m.url, type: m.type, name: m.name }))
  }, [data, param])
}

/** What Skipli Content's draft endpoint returns for one idea of a run. */
interface ContentDraft {
  caption?: string
  hashtags?: string[]
  suggestedAt?: string | null
  source?: { title?: string }
}

const CONTENT_URL = (import.meta.env.VITE_CONTENT_URL as string | undefined)?.replace(/\/$/, '')

/**
 * Reads the "Turn into post" link from Skipli Content. The link may carry the caption and title itself;
 * when it carries only the run, and VITE_CONTENT_URL is set, the draft is fetched from Content
 * (that needs Content to allow this site with credentials).
 */
function useContentHandoff(params: URLSearchParams | null, apply: (d: { caption: string; suggestedAt?: string | null }) => void): PostSource | null {
  const from = params?.get('from')
  const run = params?.get('run')?.slice(0, 80) || undefined
  const idea = params?.get('idea')
  const [title, setTitle] = useState(() => params?.get('title')?.slice(0, 120) || '')
  const fetched = useRef(false)

  useEffect(() => {
    if (from !== 'content' || !run || !CONTENT_URL || fetched.current || params?.get('caption')) return
    fetched.current = true
    const q = idea && /^\d+$/.test(idea) ? `?idea=${idea}` : ''
    fetch(`${CONTENT_URL}/api/content/runs/${encodeURIComponent(run)}/draft${q}`, { credentials: 'include' })
      .then((r) => (r.ok ? (r.json() as Promise<ContentDraft>) : null))
      .then((d) => {
        if (!d) return
        const tags = (d.hashtags ?? []).filter((t) => typeof t === 'string').map((t) => (t.startsWith('#') ? t : `#${t}`))
        const caption = [String(d.caption ?? '').trim(), tags.join(' ')].filter(Boolean).join('\n\n').slice(0, 5000)
        if (d.source?.title) setTitle(String(d.source.title).slice(0, 120))
        apply({ caption, suggestedAt: d.suggestedAt })
      })
      .catch(() => {
        /* Content not reachable: the owner still gets an empty composer with the banner. */
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, run, idea])

  if (from !== 'content') return null
  return { app: 'content', title: title || 'An idea from Skipli Content', ...(run ? { runId: run } : {}) }
}
