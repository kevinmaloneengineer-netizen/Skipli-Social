import { LinkIcon, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAccessInvite, useRedeemAccess } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Misc'
import { errorMessage } from '@/components/ui/Toast'
import { Logo } from '@/components/Logo'
import { ROLE_INFO } from './TeamSection'
import { BRAND } from '@/lib/brand'

/** Public page a team member lands on from their access link: type the PIN, get in. */
export function JoinPage() {
  const { code = '' } = useParams()
  const invite = useAccessInvite(code)
  const redeem = useRedeemAccess()
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (value = pin) => {
    if (value.length !== 5 || redeem.isPending) return
    redeem.mutate(
      { code, pin: value },
      {
        onSuccess: () => navigate('/overview', { replace: true }),
        onError: (e) => {
          setError(errorMessage(e))
          setPin('')
        },
      },
    )
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Logo className="size-7" />
          <span className="text-lg font-semibold">{BRAND.full}</span>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-8 shadow-[var(--shadow-card)]">
          {invite.isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : invite.isError || !invite.data ? (
            <div className="text-center">
              <LinkIcon className="mx-auto size-7 text-ink-subtle" />
              <h1 className="mt-3 text-lg font-semibold">This link doesn’t work anymore</h1>
              <p className="mt-1 text-sm text-ink-muted">{errorMessage(invite.error)}</p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <p className="text-center text-[13px] text-ink-muted">{invite.data.restaurantName}</p>
              <h1 className="mt-1 text-center text-xl font-semibold">Hi {invite.data.userName.split(' ')[0]}, enter your PIN</h1>
              <p className="mt-1 text-center text-[13px] text-ink-muted">
                You’re joining as {ROLE_INFO[invite.data.role].label.toLowerCase()}. The PIN came with your link.
              </p>
              <input
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="5-digit PIN"
                maxLength={5}
                value={pin}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 5)
                  setPin(v)
                  setError(null)
                  if (v.length === 5) submit(v)
                }}
                placeholder="•••••"
                className="mt-6 h-16 w-full rounded-xl border border-line bg-canvas text-center font-mono text-3xl font-semibold tracking-[0.5em] indent-[0.5em] placeholder:text-line-strong focus:border-brand-500 focus:ring-3 focus:ring-brand-100 focus:outline-none"
              />
              <p className="mt-2 min-h-5 text-center text-[13px] text-danger-600" aria-live="polite">
                {error}
              </p>
              <Button type="submit" variant="primary" size="lg" className="mt-2 w-full" disabled={pin.length !== 5} loading={redeem.isPending}>
                Continue
              </Button>
            </form>
          )}
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink-subtle">
          <LockKeyhole className="size-3.5" /> Don’t share your link or PIN. Ask the owner if you lost them.
        </p>
      </div>
    </div>
  )
}
