import clsx from 'clsx'
import type { Platform, SocialAccount } from '@/api/types'
import { PLATFORM_RULES } from '@/domain/platforms'

/** Simplified platform marks (drawn here so we don't depend on brand icon packs). */
const PATHS: Record<Platform, React.ReactNode> = {
  facebook: (
    <path
      fill="currentColor"
      d="M13.5 21v-7.4h2.5l.4-2.9h-2.9V8.9c0-.8.2-1.4 1.4-1.4h1.5V4.9c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8v2.9h2.5V21h3z"
    />
  ),
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <circle cx="12" cy="12" r="3.6" />
      <circle cx="16.9" cy="7.1" r=".6" fill="currentColor" stroke="none" />
    </g>
  ),
  threads: (
    <path
      fill="currentColor"
      d="M16.3 11.2c-.1 0-.2-.1-.3-.1-.2-2.9-1.8-4.6-4.4-4.6h-.1c-1.6 0-2.9.7-3.7 1.9l1.5 1c.6-.9 1.5-1.1 2.2-1.1 1 0 1.7.3 2.1.9.3.4.5 1 .6 1.7a11 11 0 0 0-2.5-.1c-2.5.1-4.1 1.6-4 3.6.1 1 .6 1.9 1.4 2.5.7.5 1.7.7 2.7.7 1.3-.1 2.3-.6 3-1.5.5-.7.9-1.6 1-2.7.6.4 1.1.9 1.3 1.5.4 1 .4 2.5-.8 3.8-1.1 1.1-2.4 1.6-4.4 1.6-2.2 0-3.9-.7-5-2.1C6.9 17 6.3 15 6.3 12.5s.6-4.5 1.7-5.9c1.1-1.4 2.8-2.1 5-2.1s3.9.7 5.1 2.1c.6.7 1 1.6 1.3 2.6l1.8-.5c-.4-1.3-.9-2.4-1.7-3.3C17.9 3.8 15.8 3 13 3c-2.8 0-4.9.9-6.3 2.6-1.3 1.6-2 3.9-2 6.8s.7 5.2 2 6.8C8.1 20.9 10.2 21.8 13 21.8c2.5 0 4.2-.7 5.7-2.1 1.9-1.9 1.8-4.3 1.2-5.8-.5-1.1-1.4-2-2.6-2.6zm-4.3 4.2c-1 .1-2.1-.4-2.1-1.4 0-.7.5-1.6 2.3-1.6h.6c.6 0 1.1 0 1.6.2-.2 2.3-1.3 2.7-2.4 2.8z"
    />
  ),
  tiktok: (
    <path
      fill="currentColor"
      d="M16.6 3h-3v12.2a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.6h-.8a5.7 5.7 0 1 0 5.7 5.7V9.1a7.2 7.2 0 0 0 4.1 1.3v-3a4.2 4.2 0 0 1-4.2-4.4z"
    />
  ),
  google: (
    <g>
      <path fill="#4285F4" d="M20.6 12.2c0-.6-.1-1.2-.2-1.8H12v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" />
      <path fill="#34A853" d="M12 21c2.4 0 4.5-.8 5.9-2.2L15 16.6c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H4v2.3A9 9 0 0 0 12 21z" />
      <path fill="#FBBC05" d="M7 13.8a5.4 5.4 0 0 1 0-3.5V8H4a9 9 0 0 0 0 8.1l3-2.3z" />
      <path fill="#EA4335" d="M12 6.6c1.3 0 2.5.5 3.4 1.3L18 5.4A9 9 0 0 0 4 8l3 2.3c.7-2.1 2.7-3.7 5-3.7z" />
    </g>
  ),
}

const COLORS: Record<Platform, string> = {
  facebook: 'text-facebook',
  instagram: 'text-instagram',
  threads: 'text-threads',
  tiktok: 'text-tiktok',
  google: '',
}

export function PlatformIcon({ platform, className, mono }: { platform: Platform; className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0', !mono && COLORS[platform], className)} aria-label={PLATFORM_RULES[platform].label} role="img">
      {PATHS[platform]}
    </svg>
  )
}

/** Small round platform badge, used on top of avatars. */
export function PlatformBadge({ platform, className }: { platform: Platform; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center justify-center rounded-full bg-surface ring-2 ring-surface', className ?? 'size-4')}>
      <PlatformIcon platform={platform} className="size-full" />
    </span>
  )
}

export function AccountAvatar({ account, size = 'md' }: { account: Pick<SocialAccount, 'avatarUrl' | 'platform' | 'name'>; size?: 'sm' | 'md' | 'lg' }) {
  const dim = { sm: 'size-7', md: 'size-9', lg: 'size-11' }[size]
  const badge = { sm: 'size-3.5', md: 'size-4', lg: 'size-[18px]' }[size]
  return (
    <span className={clsx('relative inline-flex shrink-0', dim)}>
      {account.avatarUrl ? (
        <img src={account.avatarUrl} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-sunken text-xs font-semibold text-ink-muted">{account.name[0]}</span>
      )}
      <span className="absolute -right-0.5 -bottom-0.5">
        <PlatformBadge platform={account.platform} className={badge} />
      </span>
    </span>
  )
}

export function PlatformStack({ platforms, size = 'sm' }: { platforms: Platform[]; size?: 'sm' | 'md' }) {
  const unique = [...new Set(platforms)]
  return (
    <span className="inline-flex items-center -space-x-1">
      {unique.map((p) => (
        <span key={p} className={clsx('inline-flex items-center justify-center rounded-full bg-surface ring-1 ring-line', size === 'sm' ? 'size-5' : 'size-6')}>
          <PlatformIcon platform={p} className={size === 'sm' ? 'size-3' : 'size-3.5'} />
        </span>
      ))}
    </span>
  )
}
