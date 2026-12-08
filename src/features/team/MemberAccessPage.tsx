import { KeyRound, RefreshCw, UserX } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useAccessActions, useAccessLinks, useSession, useUsers } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { useConfirm } from '@/components/ui/Confirm'
import { Avatar, Card, PageLoader } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { PageHeader } from '@/components/PageHeader'
import { formatDay, timeAgo } from '@/lib/format'
import { AccessShare } from './AccessShare'
import { canChange, ROLE_INFO } from './TeamSection'

/** Settings → Team & access → <member>: their link and PIN, a new link, or turning access off. */
export function MemberAccessPage() {
  const { userId } = useParams()
  const { data: session } = useSession()
  const { data: users } = useUsers()
  const { data: links } = useAccessLinks()
  const { renew, revoke } = useAccessActions()
  const confirm = useConfirm()
  const toast = useToast()

  if (!session || !users || !links) return <PageLoader />
  const user = users.find((u) => u.id === userId)
  const crumbs = [
    { label: 'Settings', to: '/settings' },
    { label: 'Team & access', to: '/settings/team' },
    { label: user?.name ?? 'Team member' },
  ]
  if (!user || !canChange(session.user, user)) {
    return (
      <>
        <PageHeader crumbs={crumbs} title={user?.name ?? 'Team member'} />
        <Card className="mx-auto max-w-xl p-8 text-sm text-ink-muted">{user ? 'You can’t change this person’s access.' : 'This team member no longer exists.'}</Card>
      </>
    )
  }
  const link = links.find((l) => l.userId === user.id)
  const first = user.name.split(' ')[0]

  const makeNew = async () => {
    if (link && !(await confirm({ title: `Make a new link for ${first}?`, message: 'Their current link and PIN stop working right away. Send them the new ones.', confirmLabel: 'Make new link' })))
      return
    renew.mutate(user.id, { onSuccess: () => toast.success(`New link and PIN ready for ${first}`), onError: (e) => toast.error(errorMessage(e)) })
  }
  const turnOff = async () => {
    if (!(await confirm({ title: `Turn off ${first}’s access?`, message: 'Their link stops working right away. Their posts and history stay.', confirmLabel: 'Turn off access', danger: true }))) return
    revoke.mutate(user.id, { onSuccess: () => toast.success(`${first} can no longer get in`), onError: (e) => toast.error(errorMessage(e)) })
  }

  return (
    <>
      <PageHeader crumbs={crumbs} title={user.name} description={`${ROLE_INFO[user.role].label} · ${ROLE_INFO[user.role].can}`} />
      <Card className="mx-auto max-w-xl p-8">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} hue={user.avatarHue} size="lg" />
          <div>
            <div className="font-semibold">{user.name}</div>
            <div className="text-[13px] text-ink-muted">
              {link ? `Link made ${formatDay(link.createdAt)} · ${link.lastUsedAt ? `last used ${timeAgo(link.lastUsedAt)}` : 'not used yet'}` : 'No access link'}
            </div>
          </div>
        </div>

        <div className="mt-6">
          {link ? (
            <AccessShare link={link} name={user.name} restaurant={session.restaurant.name} />
          ) : (
            <div className="rounded-xl bg-canvas p-5 text-center">
              <KeyRound className="mx-auto size-6 text-ink-subtle" />
              <p className="mt-2 text-sm text-ink-muted">{first} can’t get in right now. Make a link and PIN to give them access.</p>
              <Button className="mt-4" variant="primary" loading={renew.isPending} onClick={makeNew}>
                Make link and PIN
              </Button>
            </div>
          )}
        </div>

        {link && (
          <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-5">
            <Button variant="ghost" icon={<UserX className="size-4" />} className="text-danger-700 hover:text-danger-700" loading={revoke.isPending} onClick={turnOff}>
              Turn off access
            </Button>
            <Button icon={<RefreshCw className="size-4" />} loading={renew.isPending} onClick={makeNew}>
              Make new link and PIN
            </Button>
          </div>
        )}
      </Card>
    </>
  )
}
