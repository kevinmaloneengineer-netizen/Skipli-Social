import clsx from 'clsx'
import { now, zoned } from '@/lib/zone'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderKanban,
  Loader2,
  MessageCircle,
  MessageSquareWarning,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  Send,
  Trash2,
  User as UserIcon,
  XCircle,
  Lightbulb,
} from 'lucide-react'
import { useAccountActions, useAccounts, useCampaigns, useComments, usePost, usePostActions, useReplyToComment, useSession, useSettings, useUsers } from '@/api/hooks'
import type { ActivityEvent, Post, PostMetrics, SocialAccount, User } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Avatar, Badge, Card, EmptyState, PageLoader, Tabs } from '@/components/ui/Misc'
import { Textarea } from '@/components/ui/Field'
import { MenuDivider, MenuItem, Popover } from '@/components/ui/Popover'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { AccountAvatar, PlatformIcon } from '@/components/PlatformIcon'
import { PostPreview } from '@/components/PostPreview'
import { StatusBadge } from '@/components/StatusBadge'
import { PLATFORM_RULES } from '@/domain/platforms'
import { canChangePost, isReviewer } from '@/domain/permissions'
import { RECURRENCE_LABELS } from '@/domain/recurrence'
import { resolvePlaceholders } from '@/domain/placeholders'
import { compact, formatWhen, timeAgo } from '@/lib/format'
import { PageHeader } from '@/components/PageHeader'
import { isEditable, postTitle } from '@/domain/posts'

export function PostDetailPage() {
  const { postId } = useParams()
  const { data: post, isLoading, isError } = usePost(postId)
  const navigate = useNavigate()
  if (isLoading) return <PageLoader />
  if (isError || !post)
    return (
      <>
        <PageHeader crumbs={[{ label: 'Posts', to: '/posts' }, { label: 'Not found' }]} title="Post not found" />
        <Card>
          <EmptyState
            icon={<XCircle className="size-5" />}
            title="This post doesn’t exist anymore"
            description="It may have been deleted by someone on your team."
            action={<Button onClick={() => navigate('/posts')}>Back to posts</Button>}
          />
        </Card>
      </>
    )
  return <PostDetails post={post} />
}

function PostDetails({ post }: { post: Post }) {
  const navigate = useNavigate()
  const { data: accounts = [] } = useAccounts()
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const { data: users = [] } = useUsers()
  const { data: comments = [] } = useComments(post.id)
  const actions = usePostActions()
  const confirm = useConfirm()
  const toast = useToast()
  const [tab, setTab] = useState<'comments' | 'activity'>(post.status === 'published' ? 'comments' : 'activity')
  const [previewIdx, setPreviewIdx] = useState(0)
  const fail = (e: unknown) => toast.error(errorMessage(e))

  const targets = post.targets.map((t) => ({ target: t, account: accounts.find((a) => a.id === t.accountId) }))
  const shown = targets[Math.min(previewIdx, targets.length - 1)]
  const previewAccount: SocialAccount | undefined =
    shown?.account ??
    (shown ? { id: shown.target.accountId, platform: shown.target.platform, name: 'Disconnected account', handle: 'account', avatarUrl: null, status: 'expired', connectedAt: '', followers: 0 } : undefined)
  const caption = shown ? shown.target.caption ?? post.caption : post.caption
  const resolved = settings && session ? resolvePlaceholders(caption, settings.placeholders, session.restaurant, post.scheduledAt ? zoned(post.scheduledAt) : now()) : caption
  const reviewer = session && settings ? isReviewer(session.user, settings) : false
  const mine = session && settings ? canChangePost(session.user, settings, post) : false
  const lastChange = [...post.activity].reverse().find((e) => e.type === 'changes_requested')
  const edit = () => navigate(`/posts/${post.id}/edit`)

  const duplicate = () =>
    actions.duplicate.mutate(post.id, {
      onSuccess: (copy) => {
        toast.success('Copied to a new draft')
        navigate(`/posts/${copy.id}/edit`)
      },
      onError: fail,
    })
  const remove = async () => {
    if (await confirm({ title: 'Delete this post?', message: 'It will be removed from Skipli. Posts already live on social media stay there.', confirmLabel: 'Delete', danger: true }))
      actions.remove.mutate(post.id, { onSuccess: () => (toast.success('Post deleted'), navigate('/posts')), onError: fail })
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Posts', to: '/posts' }, { label: postTitle(post, 40) }]}
        title={postTitle(post, 60)}
        meta={
          <>
            <StatusBadge status={post.status} />
            {post.recurrence && (
              <Badge icon={<Repeat className="size-3" />}>
                {RECURRENCE_LABELS[post.recurrence.frequency]}
                {post.recurrence.until ? ` until ${post.recurrence.until}` : ''}
              </Badge>
            )}
          </>
        }
        actions={
          <>
            <Button icon={<Copy className="size-4" />} onClick={duplicate} loading={actions.duplicate.isPending}>
              Duplicate
            </Button>
            {isEditable(post) && mine && (
              <Button variant="primary" icon={<Pencil className="size-4" />} onClick={edit}>
                Edit post
              </Button>
            )}
            {mine && (
            <Popover
              align="end"
              trigger={({ toggle }) => (
                <Button onClick={toggle} aria-label="More actions" className="px-2.5">
                  <MoreHorizontal className="size-4" />
                </Button>
              )}
            >
              {(close) => (
                <>
                  {post.status === 'scheduled' && (
                    <MenuItem icon={<Pause className="size-4" />} description="Keep it, but don’t publish yet" onClick={() => (close(), actions.setPaused.mutate({ id: post.id, paused: true }, { onSuccess: () => toast.success('Post paused'), onError: fail }))}>
                      Pause
                    </MenuItem>
                  )}
                  {post.status === 'paused' && (
                    <MenuItem icon={<Play className="size-4" />} onClick={() => (close(), actions.setPaused.mutate({ id: post.id, paused: false }, { onSuccess: () => toast.success('Post resumed'), onError: fail }))}>
                      Resume
                    </MenuItem>
                  )}
                  {['scheduled', 'paused', 'awaiting_approval'].includes(post.status) && (
                    <MenuItem icon={<XCircle className="size-4" />} onClick={() => (close(), actions.cancel.mutate(post.id, { onSuccess: () => toast.success('Post cancelled'), onError: fail }))}>
                      Cancel publishing
                    </MenuItem>
                  )}
                  {['scheduled', 'paused', 'awaiting_approval'].includes(post.status) && <MenuDivider />}
                  <MenuItem danger icon={<Trash2 className="size-4" />} onClick={() => (close(), remove())}>
                    Delete
                  </MenuItem>
                </>
              )}
            </Popover>
            )}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {post.status === 'awaiting_approval' && reviewer && <ReviewBox post={post} />}
          {post.status === 'awaiting_approval' && !reviewer && (
            <p className="rounded-xl bg-review-50 px-4 py-3 text-[13px] text-review-700">Waiting for a reviewer. You’ll get a notification when it’s approved or sent back.</p>
          )}
          {post.status === 'changes_requested' && lastChange && (
            <div className="rounded-xl border border-warning-500/30 bg-warning-50 p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-warning-700">
                <MessageSquareWarning className="size-4" />
                {users.find((u) => u.id === lastChange.userId)?.name ?? 'A reviewer'} asked for changes
              </div>
              <p className="mt-1.5 text-sm text-ink">“{lastChange.note}”</p>
              {mine && (
                <Button size="sm" variant="primary" className="mt-3" icon={<Pencil className="size-3.5" />} onClick={edit}>
                  Edit and resubmit
                </Button>
              )}
            </div>
          )}
          <Card className="p-5">
            <Summary post={post} accounts={accounts} />
          </Card>
          <Card className="p-5">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'comments', label: 'Comments', count: comments.length },
                { value: 'activity', label: 'Activity' },
              ]}
              className="mb-5"
            />
            {tab === 'comments' && <Comments post={post} accounts={accounts} />}
            {tab === 'activity' && <Activity post={post} />}
          </Card>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-8">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-ink-muted">Preview</h2>
          </div>
          {targets.length > 1 && (
            <div className="scrollbar-thin mb-3 flex gap-1.5 overflow-x-auto">
              {targets.map(({ target, account }, i) => (
                <button
                  key={target.accountId}
                  onClick={() => setPreviewIdx(i)}
                  className={clsx(
                    'flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium',
                    i === previewIdx ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-muted hover:text-ink',
                  )}
                >
                  <PlatformIcon platform={target.platform} mono={i === previewIdx} className="size-3.5" />
                  {account ? (account.platform === 'google' ? 'Google' : account.handle) : 'Removed'}
                </button>
              ))}
            </div>
          )}
          <div className="rounded-2xl bg-sunken p-4">
            {previewAccount ? (
              <PostPreview
                account={previewAccount}
                caption={resolved}
                media={post.media}
                options={post.options}
                timeLabel={shown?.target.publishedAt ? timeAgo(shown.target.publishedAt) : 'Scheduled'}
              />
            ) : (
              <p className="py-10 text-center text-ink-subtle">No channels selected</p>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}

function Summary({ post, accounts }: { post: Post; accounts: SocialAccount[] }) {
  const { data: users = [] } = useUsers()
  const { data: campaigns = [] } = useCampaigns()
  const actions = usePostActions()
  const accountActions = useAccountActions()
  const toast = useToast()
  const author = users.find((u) => u.id === post.createdBy)
  const campaign = campaigns.find((c) => c.id === post.campaignId)
  const published = post.targets.filter((t) => t.metrics)
  const fail = (e: unknown) => toast.error(errorMessage(e))

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
        <Meta icon={<CalendarClock className="size-4" />} label={post.status === 'published' ? 'Published' : 'Publish time'}>
          {post.scheduledAt ? formatWhen(post.scheduledAt) : post.status === 'awaiting_approval' ? 'As soon as approved' : 'Not scheduled'}
        </Meta>
        <Meta icon={<UserIcon className="size-4" />} label="Created by">
          {author ? (
            <span className="flex items-center gap-1.5">
              <Avatar name={author.name} hue={author.avatarHue} size="sm" />
              {author.name}
            </span>
          ) : (
            'Unknown'
          )}
        </Meta>
        <Meta icon={<FolderKanban className="size-4" />} label="Campaign">
          {campaign ? (
            <Link to={`/campaigns/${campaign.id}`} className="hover:text-brand-700 hover:underline">
              {campaign.name}
            </Link>
          ) : (
            '—'
          )}
        </Meta>
        <Meta icon={<Send className="size-4" />} label="Channels">
          {post.targets.length}
        </Meta>
      </dl>
      {post.source && (
        <p className="flex items-center gap-2 rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-muted">
          <Lightbulb className="size-4 shrink-0 text-brand-600" />
          {post.source.app === 'content' ? 'Idea from Skipli Content' : 'Planned with AI'}: <span className="text-ink">{post.source.title}</span>
        </p>
      )}

      <div>
        <h3 className="mb-2.5 text-[13px] font-semibold text-ink-muted">Delivery</h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {post.targets.map((t) => {
            const a = accounts.find((x) => x.id === t.accountId)
            return (
              <li key={t.accountId} className="flex items-start gap-3 p-3">
                {a ? <AccountAvatar account={a} size="sm" /> : <PlatformIcon platform={t.platform} className="mt-1 size-5" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a?.name ?? `${PLATFORM_RULES[t.platform].label} (disconnected)`}</div>
                  {t.status === 'failed' && <p className="mt-0.5 text-xs text-danger-600">{t.error}</p>}
                  {t.status === 'published' && t.publishedAt && <p className="text-xs text-ink-subtle">{formatWhen(t.publishedAt)}</p>}
                  {t.caption !== null && <p className="text-xs text-ink-subtle">Custom caption</p>}
                </div>
                {t.status === 'published' ? (
                  <a href={t.externalUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[13px] font-medium text-brand-600 hover:text-brand-700">
                    View <ExternalLink className="size-3.5" />
                  </a>
                ) : t.status === 'failed' ? (
                  a?.status === 'expired' ? (
                    <Button
                      size="sm"
                      icon={<RotateCcw className="size-3.5" />}
                      loading={accountActions.reconnect.isPending}
                      onClick={() => accountActions.reconnect.mutate(a.id, { onSuccess: () => toast.success(`${a.name} reconnected. Retry to publish.`) })}
                    >
                      Reconnect
                    </Button>
                  ) : (
                    <Badge tone="danger" icon={<AlertTriangle className="size-3" />}>
                      Failed
                    </Badge>
                  )
                ) : (
                  <Badge>Pending</Badge>
                )}
              </li>
            )
          })}
        </ul>
        {post.status === 'failed' && (
          <Button
            className="mt-3"
            size="sm"
            icon={<RotateCcw className="size-3.5" />}
            loading={actions.retry.isPending}
            onClick={() =>
              actions.retry.mutate(post.id, {
                onSuccess: (p) => (p.status === 'published' ? toast.success('Published on every channel') : toast.error('Still failing. Check the errors above.')),
                onError: fail,
              })
            }
          >
            Retry failed channels
          </Button>
        )}
      </div>

      {published.length > 0 && <Performance metrics={published.map((t) => t.metrics!)} platforms={published.map((t) => t.platform)} />}
    </div>
  )
}

function Meta({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-ink-subtle">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 font-medium text-ink">{children}</dd>
    </div>
  )
}

function ReviewBox({ post }: { post: Post }) {
  const [note, setNote] = useState('')
  const [mode, setMode] = useState<'idle' | 'changes'>('idle')
  const actions = usePostActions()
  const toast = useToast()
  const future = post.scheduledAt && new Date(post.scheduledAt) > new Date()
  return (
    <div className="rounded-xl border border-review-600/25 bg-review-50 p-4">
      <div className="text-[13px] font-semibold text-review-700">Waiting for your review</div>
      <p className="mt-0.5 text-[13px] text-ink-muted">
        {future ? `Approving schedules it for ${formatWhen(post.scheduledAt!)}.` : 'Approving publishes it right away.'}
      </p>
      {mode === 'changes' && (
        <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should be changed? e.g. Use the newer photo and add the price." className="mt-3 bg-surface" rows={3} />
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {mode === 'idle' ? (
          <>
            <Button
              variant="success"
              icon={<Check className="size-4" />}
              loading={actions.approve.isPending}
              onClick={() =>
                actions.approve.mutate(
                  { id: post.id },
                  {
                    onSuccess: (p) => toast.success(p.status === 'scheduled' ? 'Approved and scheduled' : p.status === 'published' ? 'Approved and published' : 'Approved, but some accounts failed'),
                    onError: (e) => toast.error(errorMessage(e)),
                  },
                )
              }
            >
              {future ? 'Approve & schedule' : 'Approve & publish'}
            </Button>
            <Button icon={<MessageSquareWarning className="size-4" />} onClick={() => setMode('changes')}>
              Request changes
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="review"
              disabled={!note.trim()}
              loading={actions.requestChanges.isPending}
              onClick={() =>
                actions.requestChanges.mutate({ id: post.id, note }, { onSuccess: () => toast.success('Sent back with your notes'), onError: (e) => toast.error(errorMessage(e)) })
              }
            >
              Send request
            </Button>
            <Button variant="ghost" onClick={() => setMode('idle')}>
              Cancel
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function Performance({ metrics, platforms }: { metrics: PostMetrics[]; platforms: string[] }) {
  const sum = (k: keyof PostMetrics) => metrics.reduce((a, m) => a + m[k], 0)
  const [all, setAll] = useState(false)
  const main: [string, number][] = [
    ['Reach', sum('reach')],
    ['Likes', sum('likes')],
    ['Comments', sum('comments')],
    ['Shares', sum('shares')],
  ]
  const more: [string, number][] = [
    ['Impressions', sum('impressions')],
    ['Saves', sum('saves')],
    ['Link clicks', sum('clicks')],
  ]
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-ink-muted">Performance</h3>
        <span className="text-xs text-ink-subtle">Across {platforms.length} account{platforms.length > 1 ? 's' : ''}</span>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {[...main, ...(all ? more : [])].map(([label, v]) => (
          <div key={label} className="bg-surface p-3">
            <div className="text-xs text-ink-subtle">{label}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{compact(v)}</div>
          </div>
        ))}
      </div>
      <button className="mt-2 text-[13px] font-medium text-ink-muted hover:text-ink" onClick={() => setAll(!all)}>
        {all ? 'Show less' : 'Show all metrics'}
      </button>
    </div>
  )
}

function Comments({ post, accounts }: { post: Post; accounts: SocialAccount[] }) {
  const { data: comments = [], isLoading } = useComments(post.id)
  const reply = useReplyToComment(post.id)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const toast = useToast()
  if (isLoading) return <PageLoader />
  if (!comments.length)
    return (
      <EmptyState
        icon={<MessageCircle className="size-5" />}
        title="No comments yet"
        description={post.status === 'published' ? 'Comments from Facebook, Instagram and TikTok show up here so you can reply in one place.' : 'Comments appear once the post is live.'}
      />
    )
  return (
    <ul className="space-y-4">
      {comments.map((c) => {
        const a = accounts.find((x) => x.id === c.accountId)
        return (
          <li key={c.id} className="rounded-xl border border-line p-3.5">
            <div className="flex items-center gap-2 text-[13px]">
              {a && <PlatformIcon platform={a.platform} className="size-3.5" />}
              <span className="font-semibold">{c.author}</span>
              <span className="text-ink-subtle">{timeAgo(c.at)}</span>
            </div>
            <p className="mt-1 text-sm">{c.text}</p>
            {c.reply ? (
              <div className="mt-3 border-l-2 border-brand-200 pl-3 text-sm">
                <div className="text-xs font-semibold text-ink-muted">You replied · {timeAgo(c.reply.at)}</div>
                <p className="mt-0.5">{c.reply.text}</p>
              </div>
            ) : (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  reply.mutate(
                    { commentId: c.id, text: drafts[c.id] ?? '' },
                    { onSuccess: () => (setDrafts((d) => ({ ...d, [c.id]: '' })), toast.success('Reply posted')), onError: (e) => toast.error(errorMessage(e)) },
                  )
                }}
              >
                <input
                  value={drafts[c.id] ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                  placeholder={`Reply to ${c.author}…`}
                  className="h-9 flex-1 rounded-lg border border-line px-3 text-sm focus:border-brand-500 focus:ring-3 focus:ring-brand-100 focus:outline-none"
                />
                <Button type="submit" size="md" disabled={!drafts[c.id]?.trim()} loading={reply.isPending && reply.variables?.commentId === c.id}>
                  Reply
                </Button>
              </form>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const ACTIVITY_COPY: Record<ActivityEvent['type'], string> = {
  submitted: 'sent it for approval',
  approved: 'approved it',
  changes_requested: 'asked for changes',
  published: 'Published',
  failed: 'Publishing problem',
  edited: 'edited the post',
}

function Activity({ post }: { post: Post }) {
  const { data: users = [] } = useUsers()
  const created: ActivityEvent = { id: 'created', type: 'edited', userId: post.createdBy, at: post.createdAt }
  const events: (ActivityEvent & { user?: User })[] = [created, ...post.activity].map((e) => ({ ...e, user: users.find((u) => u.id === e.userId) }))
  return (
    <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-line">
      {events.map((e, i) => (
        <li key={e.id} className="relative flex gap-3">
          <span className="z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface ring-1 ring-line">
            {e.type === 'published' ? (
              <CheckCircle2 className="size-4 text-success-600" />
            ) : e.type === 'failed' ? (
              <AlertTriangle className="size-4 text-danger-600" />
            ) : e.user ? (
              <Avatar name={e.user.name} hue={e.user.avatarHue} size="sm" />
            ) : (
              <Loader2 className="size-4 text-ink-subtle" />
            )}
          </span>
          <div className="min-w-0 pt-1">
            <div className="text-sm">
              {e.user && <span className="font-medium">{e.user.name} </span>}
              {i === 0 ? 'created the post' : ACTIVITY_COPY[e.type]}
            </div>
            {e.note && <p className="mt-1 rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-muted">{e.note}</p>}
            <div className="mt-0.5 text-xs text-ink-subtle">{formatWhen(e.at)}</div>
          </div>
        </li>
      ))}
    </ol>
  )
}
