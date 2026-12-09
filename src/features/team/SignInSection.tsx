import { CheckCircle2, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useLoginActions, useLoginStatus, useSession } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Card, PageLoader } from '@/components/ui/Misc'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'

/** Settings → Your sign-in: owners and managers can sign in with email + password instead of their link + PIN. */
export function SignInSection() {
  const { data: session } = useSession()
  const status = useLoginStatus()
  const { setUp, remove } = useLoginActions()
  const confirm = useConfirm()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (status.isLoading || !session) return <PageLoader />
  const current = status.data?.email ?? null

  const submit = () => {
    setError(null)
    setUp.mutate(
      { email, password },
      {
        onSuccess: (r) => {
          toast.success(`You can now sign in with ${r.email}`)
          setEditing(false)
          setPassword('')
        },
        onError: (e) => setError(errorMessage(e)),
      },
    )
  }

  const turnOff = async () => {
    const ok = await confirm({
      title: 'Turn off email sign-in?',
      message: 'You’ll sign in with your access link and PIN again. If you’re signed in with your email right now, you’ll be signed out.',
      confirmLabel: 'Turn off',
      danger: true,
    })
    if (ok) remove.mutate(undefined, { onSuccess: () => toast.success('Email sign-in turned off'), onError: (e) => toast.error(errorMessage(e)) })
  }

  return (
    <Card className="p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold">Your sign-in</h2>
        <p className="mt-0.5 text-sm text-ink-muted">Sign in with your email and password on any device, instead of your link and PIN. Staff keep using their link and PIN.</p>
      </div>

      {!status.data?.available ? (
        <p className="rounded-xl bg-sunken p-4 text-sm text-ink-muted">Email sign-in isn’t set up on this server yet.</p>
      ) : current && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 text-success-600" />
            <div>
              <div className="text-sm font-medium">{current}</div>
              <div className="text-xs text-ink-muted">Sign in at {location.host}/login</div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => (setEmail(current), setEditing(true))}>
              Change
            </Button>
            <Button size="sm" variant="ghost" onClick={turnOff} loading={remove.isPending}>
              Turn off
            </Button>
          </div>
        </div>
      ) : !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong p-4">
          <div className="flex items-center gap-3">
            <KeyRound className="size-5 text-ink-subtle" />
            <div className="text-sm text-ink-muted">Email sign-in is off.</div>
          </div>
          <Button size="sm" variant="primary" onClick={() => setEditing(true)}>
            Set up email sign-in
          </Button>
        </div>
      ) : (
        <form
          className="max-w-sm space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@restaurant.com" autoFocus />
          </Field>
          <Field label="Password" hint="At least 8 characters. Already have a Skipli account with this email? Use its password.">
            <Input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && (
            <p className="text-[13px] text-danger-600" aria-live="polite">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" loading={setUp.isPending} disabled={!email || password.length < 8}>
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={() => (setEditing(false), setError(null))}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}
