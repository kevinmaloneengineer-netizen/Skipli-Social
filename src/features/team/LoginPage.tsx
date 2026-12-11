import { LockKeyhole, MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { loginAvailable, useEmailSignIn, usePasswordReset } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { errorMessage } from '@/components/ui/Toast'
import { Logo } from '@/components/Logo'
import { BRAND } from '@/lib/brand'

/** Public: owners and managers sign in with email + password. Staff use their link + PIN. */
export function LoginPage() {
  const signIn = useEmailSignIn()
  const reset = usePasswordReset()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'signin' | 'reset' | 'sent'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    setError(null)
    if (mode === 'reset')
      return reset.mutate(email, { onSuccess: () => setMode('sent'), onError: (e) => setError(errorMessage(e)) })
    signIn.mutate({ email, password }, { onSuccess: () => navigate('/overview', { replace: true }), onError: (e) => setError(errorMessage(e)) })
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Logo className="size-7" />
          <span className="text-lg font-semibold">{BRAND.full}</span>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-8 shadow-[var(--shadow-card)]">
          {!loginAvailable ? (
            <p className="text-center text-sm text-ink-muted">Email sign-in works with the real backend only. This is the offline demo.</p>
          ) : mode === 'sent' ? (
            <div className="text-center">
              <MailCheck className="mx-auto size-7 text-success-600" />
              <h1 className="mt-3 text-lg font-semibold">Check your email</h1>
              <p className="mt-1 text-sm text-ink-muted">If {email} has a Skipli account, a link to set a new password is on its way.</p>
              <Button className="mt-6 w-full" onClick={() => setMode('signin')}>
                Back to sign in
              </Button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <div className="text-center">
                <h1 className="text-xl font-semibold">{mode === 'reset' ? 'Reset your password' : 'Sign in'}</h1>
                <p className="mt-1 text-[13px] text-ink-muted">{mode === 'reset' ? 'We’ll email you a link to set a new one.' : 'For owners and managers.'}</p>
              </div>
              <Field label="Email">
                <Input type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => (setEmail(e.target.value), setError(null))} />
              </Field>
              {mode === 'signin' && (
                <Field label="Password">
                  <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => (setPassword(e.target.value), setError(null))} />
                </Field>
              )}
              <p className="min-h-5 text-[13px] text-danger-600" aria-live="polite">
                {error}
              </p>
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={signIn.isPending || reset.isPending} disabled={!email || (mode === 'signin' && !password)}>
                {mode === 'reset' ? 'Send reset link' : 'Sign in'}
              </Button>
              <button type="button" className="block w-full text-center text-[13px] font-medium text-brand-700 hover:underline" onClick={() => (setMode(mode === 'reset' ? 'signin' : 'reset'), setError(null))}>
                {mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}
              </button>
            </form>
          )}
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink-subtle">
          <LockKeyhole className="size-3.5" /> Staff: open the link the owner sent you and enter your PIN.
        </p>
      </div>
    </div>
  )
}
