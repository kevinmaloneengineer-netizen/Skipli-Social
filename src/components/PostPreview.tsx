import clsx from 'clsx'
import { useState } from 'react'
import {
  Bookmark,
  Globe2,
  Heart,
  ImageOff,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  CalendarDays,
  Tag,
} from 'lucide-react'
import type { PlatformOptions, PostMedia, SocialAccount } from '@/api/types'
import { GOOGLE_CTA_LABELS } from '@/domain/platforms'

/** Highlight hashtags, mentions and links the way platforms do. */
export function RichCaption({ text, linkClass = 'text-info-600', className }: { text: string; linkClass?: string; className?: string }) {
  const parts = text.split(/(\s+)/)
  return (
    <p className={clsx('break-words whitespace-pre-wrap', className)}>
      {parts.map((p, i) =>
        /^#[\p{L}\p{N}_]+/u.test(p) || /^@[\w.]+/.test(p) || /^https?:\/\//.test(p) ? (
          <span key={i} className={linkClass}>
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </p>
  )
}

function MediaView({ media, className, fit = 'cover' }: { media: PostMedia; className?: string; fit?: 'cover' | 'contain' }) {
  return media.type === 'video' ? (
    <video src={media.url} className={clsx('bg-black', className, fit === 'cover' ? 'object-cover' : 'object-contain')} muted playsInline />
  ) : (
    <img src={media.url} alt="" className={clsx(className, fit === 'cover' ? 'object-cover' : 'object-contain')} />
  )
}

function Carousel({ media, aspect }: { media: PostMedia[]; aspect: string }) {
  const [i, setI] = useState(0)
  const idx = Math.min(i, media.length - 1)
  return (
    <div className={clsx('relative overflow-hidden bg-sunken', aspect)}>
      <MediaView media={media[idx]} className="absolute inset-0 size-full" />
      {media.length > 1 && (
        <>
          <span className="absolute top-2.5 right-2.5 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-white">
            {idx + 1}/{media.length}
          </span>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {media.map((_, n) => (
              <button
                key={n}
                aria-label={`Show media ${n + 1}`}
                onClick={() => setI(n)}
                className={clsx('size-1.5 rounded-full', n === idx ? 'bg-white' : 'bg-white/50')}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

interface PreviewProps {
  account: SocialAccount
  caption: string
  media: PostMedia[]
  options: PlatformOptions
  timeLabel?: string
}

export function PostPreview(props: PreviewProps) {
  switch (props.account.platform) {
    case 'facebook':
      return <FacebookPreview {...props} />
    case 'instagram':
      return <InstagramPreview {...props} />
    case 'threads':
      return <ThreadsPreview {...props} />
    case 'tiktok':
      return <TikTokPreview {...props} />
    case 'google':
      return <GooglePreview {...props} />
  }
}

const Avatar = ({ account, size = 'size-9' }: { account: SocialAccount; size?: string }) =>
  account.avatarUrl ? <img src={account.avatarUrl} alt="" className={clsx(size, 'shrink-0 rounded-full object-cover')} /> : <span className={clsx(size, 'rounded-full bg-sunken')} />

function FacebookPreview({ account, caption, media, timeLabel = 'Just now' }: PreviewProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white text-[14px] text-[#050505]">
      <div className="flex items-center gap-2.5 px-3.5 pt-3">
        <Avatar account={account} size="size-10" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{account.name}</div>
          <div className="flex items-center gap-1 text-xs text-[#65676b]">
            {timeLabel} · <Globe2 className="size-3" />
          </div>
        </div>
        <MoreHorizontal className="size-5 text-[#65676b]" />
      </div>
      {caption && <RichCaption text={caption} className="px-3.5 py-2.5 leading-snug" linkClass="text-[#1877f2]" />}
      {media.length > 0 && (
        <div className={clsx('grid gap-0.5', media.length > 1 && 'grid-cols-2')}>
          {media.slice(0, 4).map((m, i) => (
            <div key={i} className={clsx('relative bg-sunken', media.length === 1 ? 'aspect-[4/5]' : 'aspect-square', media.length === 3 && i === 0 && 'col-span-2 aspect-[2/1]')}>
              <MediaView media={m} className="absolute inset-0 size-full" />
              {i === 3 && media.length > 4 && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-semibold text-white">+{media.length - 4}</div>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="mx-3.5 mt-1 grid grid-cols-3 border-t border-[#ced0d4] py-1 text-[13px] font-semibold text-[#65676b]">
        <span className="flex items-center justify-center gap-1.5 py-1.5"><ThumbsUp className="size-4" /> Like</span>
        <span className="flex items-center justify-center gap-1.5 py-1.5"><MessageCircle className="size-4" /> Comment</span>
        <span className="flex items-center justify-center gap-1.5 py-1.5"><Share2 className="size-4" /> Share</span>
      </div>
    </div>
  )
}

function InstagramPreview({ account, caption, media, options }: PreviewProps) {
  const [expanded, setExpanded] = useState(false)
  const short = caption.length > 125 && !expanded
  const isStory = options.instagram?.format === 'story'
  const isReel = options.instagram?.format === 'reel'
  if (isStory || isReel) return <VerticalPreview account={account} caption={isStory ? '' : caption} media={media} label={isStory ? 'Story' : 'Reel'} />
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white text-[13.5px] text-[#0f1419]">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className="rounded-full bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] p-[2px]">
          <span className="block rounded-full bg-white p-[1.5px]">
            <Avatar account={account} size="size-7" />
          </span>
        </span>
        <span className="flex-1 font-semibold">{account.handle}</span>
        <MoreHorizontal className="size-5" />
      </div>
      {media.length ? (
        <Carousel media={media} aspect="aspect-[4/5]" />
      ) : (
        <div className="flex aspect-[4/5] flex-col items-center justify-center gap-2 bg-sunken text-ink-subtle">
          <ImageOff className="size-6" />
          <span className="text-xs">Instagram needs a photo or video</span>
        </div>
      )}
      <div className="flex items-center gap-3.5 px-3 pt-2.5">
        <Heart className="size-6" />
        <MessageCircle className="size-6 -scale-x-100" />
        <Send className="size-6" />
        <Bookmark className="ml-auto size-6" />
      </div>
      <div className="px-3 pt-2 pb-3 leading-snug">
        <span className="mr-1.5 font-semibold">{account.handle}</span>
        <span className="whitespace-pre-wrap">
          <RichCaption text={short ? `${caption.slice(0, 125).trimEnd()}… ` : caption} className="inline" linkClass="text-[#00376b]" />
        </span>
        {short && (
          <button className="text-[#737373]" onClick={() => setExpanded(true)}>
            more
          </button>
        )}
        {options.instagram?.firstComment && (
          <p className="mt-1.5 text-[#737373]">
            <span className="mr-1.5 font-semibold text-[#0f1419]">{account.handle}</span>
            {options.instagram.firstComment}
          </p>
        )}
      </div>
    </div>
  )
}

function ThreadsPreview({ account, caption, media }: PreviewProps) {
  return (
    <div className="rounded-xl border border-line bg-white p-3.5 text-[14px] text-black">
      <div className="flex gap-3">
        <Avatar account={account} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold">{account.handle}</span>
            <span className="text-[#999]">now</span>
            <MoreHorizontal className="ml-auto size-4 text-[#999]" />
          </div>
          {caption && <RichCaption text={caption} className="mt-0.5 leading-snug" linkClass="text-[#0095f6]" />}
          {media.length > 0 && (
            <div className="scrollbar-thin mt-2.5 flex gap-1.5 overflow-x-auto">
              {media.map((m, i) => (
                <MediaView key={i} media={m} className={clsx('shrink-0 rounded-lg border border-line', media.length === 1 ? 'max-h-72 w-full' : 'h-44 w-36')} />
              ))}
            </div>
          )}
          <div className="mt-3 flex gap-4 text-[#424242]">
            <Heart className="size-[18px]" />
            <MessageCircle className="size-[18px] -scale-x-100" />
            <Repeat2 className="size-[18px]" />
            <Send className="size-[18px]" />
          </div>
        </div>
      </div>
    </div>
  )
}

function VerticalPreview({ account, caption, media, label }: { account: SocialAccount; caption: string; media: PostMedia[]; label: string }) {
  return (
    <div className="relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-2xl bg-black text-white">
      {media[0] ? (
        <MediaView media={media[0]} className="absolute inset-0 size-full" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/60">
          <ImageOff className="size-6" />
          <span className="text-xs">Add a video or photos</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
      <span className="absolute top-3 left-3 rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-semibold">{label}</span>
      <div className="absolute right-2.5 bottom-24 flex flex-col items-center gap-4">
        <Avatar account={account} size="size-9 ring-2 ring-white" />
        <Heart className="size-7 fill-white" />
        <MessageCircle className="size-7 fill-white" />
        <Bookmark className="size-7 fill-white" />
        <Share2 className="size-7" />
      </div>
      <div className="absolute inset-x-3 bottom-3 pr-12 text-[13px] leading-snug">
        <div className="font-semibold">@{account.handle}</div>
        {caption && <RichCaption text={caption.length > 150 ? `${caption.slice(0, 150)}…` : caption} className="mt-1" linkClass="font-semibold" />}
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <Music2 className="size-3.5" /> Original sound – {account.handle}
        </div>
      </div>
    </div>
  )
}

function TikTokPreview({ account, caption, media, options }: PreviewProps) {
  return (
    <div className="space-y-2">
      <VerticalPreview account={account} caption={caption} media={media} label={media.some((m) => m.type === 'video') ? 'Video' : 'Photo post'} />
      {options.tiktok && options.tiktok.privacy !== 'public' && (
        <p className="text-center text-xs text-ink-subtle">Visible to {options.tiktok.privacy === 'followers' ? 'followers only' : 'you only'}</p>
      )}
    </div>
  )
}

function GooglePreview({ account, caption, media, options }: PreviewProps) {
  const g = options.google
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white text-[14px] text-[#202124]">
      <div className="flex items-center gap-2.5 px-4 pt-3.5">
        <Avatar account={account} size="size-8" />
        <div className="min-w-0">
          <div className="truncate font-medium">{account.name.split(' – ')[0]}</div>
          <div className="text-xs text-[#70757a]">Just now</div>
        </div>
      </div>
      {media[0] && <MediaView media={media[0]} className="mt-3 aspect-[4/3] w-full" />}
      <div className="space-y-2 px-4 py-3">
        {g && g.type !== 'update' && (
          <div>
            <div className="text-[16px] font-medium">{g.title || (g.type === 'offer' ? 'Offer title' : 'Event title')}</div>
            {(g.startDate || g.endDate) && (
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#70757a]">
                <CalendarDays className="size-3.5" />
                {g.startDate || '…'} – {g.endDate || '…'}
              </div>
            )}
          </div>
        )}
        {caption && <p className="line-clamp-6 whitespace-pre-wrap leading-snug text-[#3c4043]">{caption}</p>}
        {g?.type === 'offer' && g.couponCode && (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#dadce0] px-3 py-2 text-xs">
            <Tag className="size-3.5 text-[#1a73e8]" /> Code <span className="font-semibold tracking-wide">{g.couponCode}</span>
          </div>
        )}
        {g && g.cta !== 'NONE' && (
          <span className="inline-flex h-9 items-center rounded-full bg-[#1a73e8] px-4 text-[13px] font-medium text-white">{GOOGLE_CTA_LABELS[g.cta]}</span>
        )}
      </div>
    </div>
  )
}
