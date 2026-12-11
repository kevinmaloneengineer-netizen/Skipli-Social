import { KeyRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { loginAvailable } from '@/api/hooks'
import { Logo } from '@/components/Logo'
import { BRAND } from '@/lib/brand'

/** Shown when there's no session (real backend): people get in through their access link. */
export function SignedOutPage() {
  const reason = (useLocation().state as { reason?: string } | null)?.reason
  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Logo className="size-7" />
          <span className="text-lg font-semibold">{BRAND.full}</span>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <KeyRound className="mx-auto size-7 text-ink-subtle" />
          <h1 className="mt-3 text-lg font-semibold">Open your access link to sign in</h1>
          <p className="mt-1 text-sm text-ink-muted">{reason ?? 'Use the link and PIN the owner sent you. Lost them? Ask the owner to make you a new one in Team & access.'}</p>
          {loginAvailable && (
            <Link to="/login" className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl border border-line text-sm font-medium hover:bg-sunken">
              Owner or manager? Sign in with email
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
