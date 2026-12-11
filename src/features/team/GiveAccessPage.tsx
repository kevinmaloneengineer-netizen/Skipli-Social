import clsx from 'clsx'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAccessActions, useSession } from '@/api/hooks'
import type { AccessLink, Role, User } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Card, PageLoader } from '@/components/ui/Misc'
import { errorMessage } from '@/components/ui/Toast'
import { PageHeader } from '@/components/PageHeader'
import { canManageWorkspace } from '@/domain/permissions'
import { AccessShare } from './AccessShare'
import { ROLE_INFO } from './TeamSection'
import { BRAND } from '@/lib/brand'

const CRUMBS = [
  { label: 'Settings', to: '/settings' },
  { label: 'Team & access', to: '/settings/team' },
]

/** Settings → Team & access → Give access: name + role, then the link and PIN to send. */
export function GiveAccessPage() {
  const { data: session } = useSession()
  const { create } = useAccessActions()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('staff')
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<{ user: User; link: AccessLink } | null>(null)

  if (!session) return <PageLoader />
  if (!canManageWorkspace(session.user)) {
    return (
      <>
        <PageHeader crumbs={[...CRUMBS, { label: 'Give access' }]} title="Give access" />
        <Card className="mx-auto max-w-xl p-8 text-sm text-ink-muted">Only owners and managers can give access.</Card>
      </>
    )
  }
  const roles: Exclude<Role, 'owner'>[] = session.user.role === 'owner' ? ['staff', 'manager'] : ['staff']

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter their name.')
    create.mutate({ name, role }, { onSuccess: setMade, onError: (err) => setError(errorMessage(err)) })
  }

  if (made) {
    return (
      <>
        <PageHeader crumbs={[...CRUMBS, { label: 'Give access' }]} title="Give access" />
        <Card className="mx-auto max-w-xl p-8">
          <div className="flex items-center gap-2 text-[13px] font-medium text-success-700">
            <CheckCircle2 className="size-4" /> {made.user.name} was added as {ROLE_INFO[made.user.role].label.toLowerCase()}
          </div>
          <h2 className="mt-2 text-lg font-semibold">Send {made.user.name.split(' ')[0]} this link and PIN</h2>
          <p className="mb-5 text-[13px] text-ink-muted">They open the link, type the PIN, and they’re in. You can see the PIN again later or make a new link from Team & access.</p>
          <AccessShare link={made.link} name={made.user.name} restaurant={session.restaurant.name} revealPin />
          <div className="mt-8 flex justify-between gap-3 border-t border-line pt-5">
            <Button
              variant="ghost"
              onClick={() => {
                setMade(null)
                setName('')
              }}
            >
              Give someone else access
            </Button>
            <Button variant="primary" onClick={() => navigate('/settings/team')}>
              Done
            </Button>
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        crumbs={[...CRUMBS, { label: 'Give access' }]}
        title="Give access"
        description="Add a team member. They get their own link and PIN, so you never share your social media passwords."
      />
      <Card className="mx-auto max-w-xl p-8">
        <form onSubmit={submit} className="space-y-6">
          <Field label="Their name" htmlFor="member-name" error={error}>
            <Input
              id="member-name"
              autoFocus
              value={name}
              invalid={!!error}
              placeholder="e.g. Diego Ramirez"
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
            />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium">What can they do?</legend>
            <div className="space-y-2">
              {roles.map((r) => (
                <label
                  key={r}
                  className={clsx(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                    role === r ? 'border-brand-600 bg-brand-50/60' : 'border-line hover:border-line-strong',
                  )}
                >
                  <input type="radio" name="role" className="mt-1 accent-brand-600" checked={role === r} onChange={() => setRole(r)} />
                  <span>
                    <span className="block text-sm font-medium">{ROLE_INFO[r].label}</span>
                    <span className="block text-[13px] text-ink-muted">{ROLE_INFO[r].can}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="flex items-start gap-2 rounded-lg bg-canvas px-3.5 py-3 text-xs text-ink-muted">
            <ShieldCheck className="mt-px size-4 shrink-0 text-success-600" />
            They only get into {BRAND.full}. Your Facebook, Instagram, TikTok and Google logins stay with you, and you can turn their access off any time.
          </p>
          <div className="flex justify-between gap-3">
            <Button variant="ghost" onClick={() => navigate('/settings/team')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="lg" loading={create.isPending}>
              Create link and PIN
            </Button>
          </div>
        </form>
      </Card>
    </>
  )
}
