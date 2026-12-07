import clsx from 'clsx'
import { FileText, Repeat } from 'lucide-react'
import type { Campaign, Post, User } from '@/api/types'
import { PlatformStack } from './PlatformIcon'
import { STATUS_META, StatusBadge } from './StatusBadge'
import { Avatar } from './ui/Misc'
import { truncate } from '@/lib/format'

export const CAMPAIGN_COLORS = ['bg-brand-500', 'bg-info-600', 'bg-success-600', 'bg-review-600', 'bg-warning-500', 'bg-ink-muted']

export function PostThumb({ post, className }: { post: Post; className?: string }) {
  const m = post.media[0]
  return (
    <span className={clsx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sunken text-ink-subtle', className ?? 'size-14')}>
      {m ? m.type === 'video' ? <video src={m.url} className="size-full object-cover" muted /> : <img src={m.url} alt="" className="size-full object-cover" /> : <FileText className="size-5" />}
      {post.media.length > 1 && <span className="absolute right-1 bottom-1 rounded bg-ink/70 px-1 text-[10px] font-semibold text-white">+{post.media.length - 1}</span>}
    </span>
  )
}

/** Row card used in lists (agenda, planner, insights). */
export function PostRow({
  post,
  onOpen,
  time,
  author,
  campaign,
  isRepeat,
  trailing,
}: {
  post: Post
  onOpen: () => void
  time?: string
  author?: User
  campaign?: Campaign
  isRepeat?: boolean
  trailing?: React.ReactNode
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      className="group flex w-full flex-wrap items-center gap-3.5 rounded-xl sm:flex-nowrap border border-line bg-surface p-3 text-left transition-all hover:border-line-strong hover:shadow-[var(--shadow-card)] focus-visible:outline-2"
    >
      <span className={clsx('w-1 self-stretch rounded-full', STATUS_META[post.status].dot)} aria-hidden />
      <PostThumb post={post} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="line-clamp-2 text-sm leading-snug text-ink">{truncate(post.caption, 160) || <span className="text-ink-subtle">No caption</span>}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          <PlatformStack platforms={post.targets.map((t) => t.platform)} />
          {time && <span className="tabular-nums">{time}</span>}
          {(post.recurrence || isRepeat) && (
            <span className="flex items-center gap-1">
              <Repeat className="size-3" /> {isRepeat ? 'Repeat' : 'Repeats'}
            </span>
          )}
          {campaign && (
            <span className="flex items-center gap-1.5">
              <span className={clsx('size-2 rounded-full', CAMPAIGN_COLORS[campaign.colorIndex % CAMPAIGN_COLORS.length])} />
              {campaign.name}
            </span>
          )}
          {author && (
            <span className="flex items-center gap-1.5">
              <Avatar name={author.name} hue={author.avatarHue} size="sm" />
              {author.name}
            </span>
          )}
        </div>
      </div>
      <div className="flex w-full shrink-0 flex-row-reverse items-center justify-between gap-2 pl-5 sm:w-auto sm:flex-col sm:items-end sm:pl-0">{trailing ?? <StatusBadge status={isRepeat ? 'scheduled' : post.status} />}</div>
    </div>
  )
}
