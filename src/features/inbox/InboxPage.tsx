import clsx from 'clsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, MessageCircle, Sparkles, Star } from 'lucide-react'
import { useAccounts, useInbox, useInboxReply, usePosts, useSuggestReplies } from '@/api/hooks'
import type { Post, PostComment, SocialAccount } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton, Tabs } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { PageHeader } from '@/components/PageHeader'
import { PlatformIcon } from '@/components/PlatformIcon'
import { postTitle } from '@/domain/posts'
import { PLATFORM_RULES } from '@/domain/platforms'
import { timeAgo } from '@/lib/format'

type View = 'open' | 'reviews' | 'comments' | 'all'

const isReview = (c: PostComment) => c.kind === 'review'

/** Comments on every channel and Google reviews in one list, so nothing waits days for an answer. */
export function InboxPage() {
  const { data: items = [], isLoading } = useInbox()
  const { data: accounts = [] } = useAccounts()
  const { data: posts = [] } = usePosts()
  const [view, setView] = useState<View>('open')

  const match = (v: View) => (c: PostComment) => v === 'all' || (v === 'open' ? !c.reply : v === 'reviews' ? isReview(c) : !isReview(c))
  const list = items.filter(match(view))
  const reviews = items.filter(isReview)
  const average = reviews.length ? reviews.reduce((s, r) => s + (r.rating ?? 0), 0) / reviews.length : null

  return (
    <>
      <PageHeader
        title="Inbox"
        description="Comments from your channels and Google reviews in one place. Reply yourself or let AI suggest an answer."
        meta={
          average !== null && (
            <span className="flex items-center gap-1 rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-muted">
              <Star className="size-3.5 fill-warning-500 text-warning-500" />
              {average.toFixed(1)} on Google
            </span>
          )
        }
      />
      <Tabs
        value={view}
        onChange={setView}
        className="mb-5"
        tabs={[
          { value: 'open', label: 'Needs reply', count: items.filter(match('open')).length },
          { value: 'reviews', label: 'Reviews', count: reviews.length },
          { value: 'comments', label: 'Comments', count: items.length - reviews.length },
          { value: 'all', label: 'All' },
        ]}
      />
      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="size-5" />}
            title={view === 'open' ? 'All caught up' : 'Nothing here yet'}
            description={view === 'open' ? 'Every comment and review has an answer. New ones show up here.' : 'Comments and reviews show up here as people leave them.'}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <InboxItem key={c.id} item={c} account={accounts.find((a) => a.id === c.accountId)} post={posts.find((p) => p.id === c.postId)} />
          ))}
        </ul>
      )}
    </>
  )
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={clsx('size-3.5', n <= rating ? 'fill-warning-500 text-warning-500' : 'text-line-strong')} />
      ))}
    </span>
  )
}

function InboxItem({ item, account, post }: { item: PostComment; account?: SocialAccount; post?: Post }) {
  const toast = useToast()
  const reply = useInboxReply()
  const suggest = useSuggestReplies()
  const [text, setText] = useState('')
  const [ideas, setIdeas] = useState<string[]>([])
  // The reply box opens on demand, so the list stays easy to scan.
  const [open, setOpen] = useState(false)
  const review = isReview(item)
  const low = review && (item.rating ?? 5) <= 2

  const askAi = () => {
    setOpen(true)
    suggest.mutate(item.id, {
      onSuccess: (list) => {
        setIdeas(list)
        if (!text.trim() && list[0]) setText(list[0])
      },
      onError: (e) => toast.error(errorMessage(e)),
    })
  }

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    reply.mutate({ commentId: item.id, text }, { onSuccess: () => toast.success(review ? 'Reply posted on Google' : 'Reply posted'), onError: (err) => toast.error(errorMessage(err)) })
  }

  return (
    <li>
      <Card className={clsx('p-4', low && !item.reply && 'border-danger-600/30')}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
          {account && <PlatformIcon platform={account.platform} className="size-4" />}
          <span className="font-semibold text-ink">{item.author}</span>
          {review && item.rating ? <Stars rating={item.rating} /> : null}
          <span className="text-ink-subtle">{timeAgo(item.at)}</span>
          <span className="ml-auto text-xs text-ink-subtle">
            {review ? (
              `Review on ${account?.name ?? 'Google'}`
            ) : post ? (
              <>
                On{' '}
                <Link to={`/posts/${post.id}`} className="text-ink-muted hover:text-brand-700 hover:underline">
                  “{postTitle(post, 40)}”
                </Link>
              </>
            ) : (
              `Comment on ${account ? PLATFORM_RULES[account.platform].label : 'a post'}`
            )}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-ink">{item.text}</p>

        {item.reply ? (
          <div className="mt-3 border-l-2 border-brand-200 pl-3 text-sm">
            <div className="text-xs font-semibold text-ink-muted">You replied · {timeAgo(item.reply.at)}</div>
            <p className="mt-0.5">{item.reply.text}</p>
          </div>
        ) : !open ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" icon={<MessageCircle className="size-4" />} onClick={() => setOpen(true)}>
              Reply
            </Button>
            <Button size="sm" variant="ghost" icon={<Sparkles className="size-4" />} onClick={askAi} loading={suggest.isPending}>
              Reply with AI
            </Button>
            {low && <span className="text-xs text-danger-600">Unhappy guest: worth answering today.</span>}
          </div>
        ) : (
          <form className="mt-3 space-y-2" onSubmit={send}>
            {ideas.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-muted">AI suggestions. Pick one, then edit it if you like.</span>
                {ideas.map((idea, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setText(idea)}
                    aria-pressed={text === idea}
                    className={clsx(
                      'rounded-lg border px-3 py-2 text-left text-[13px] transition-colors',
                      text === idea ? 'border-brand-500 bg-brand-50 text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {idea}
                  </button>
                ))}
              </div>
            )}
            <Textarea rows={3} autoFocus={!ideas.length} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Reply to ${item.author}…`} aria-label={`Reply to ${item.author}`} />
            {low && <p className="text-xs text-danger-600">Unhappy guest. Apologise, don’t argue, and offer a way to make it right.</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => (setOpen(false), setText(''), setIdeas([]))}>
                Cancel
              </Button>
              <Button type="button" variant="ghost" icon={<Sparkles className="size-4" />} onClick={askAi} loading={suggest.isPending}>
                {ideas.length ? 'More ideas' : 'Reply with AI'}
              </Button>
              <Button type="submit" variant="primary" icon={<MessageCircle className="size-4" />} disabled={!text.trim()} loading={reply.isPending}>
                Reply
              </Button>
            </div>
          </form>
        )}
      </Card>
    </li>
  )
}
