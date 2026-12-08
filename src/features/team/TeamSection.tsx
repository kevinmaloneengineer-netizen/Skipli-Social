import { ChevronRight, KeyRound, LockKeyhole, UserPlus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAccessLinks, useSession, useUsers } from '@/api/hooks'
import type { AccessLink, Role, User } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Avatar, Badge } from '@/components/ui/Misc'
import { canManageWorkspace } from '@/domain/permissions'
import { timeAgo } from '@/lib/format'

export const ROLE_INFO: Record<Role, { label: string; can: string }> = {
  owner: { label: 'Owner', can: 'Everything, including billing and managers.' },
  manager: { label: 'Manager', can: 'Create and publish posts, connect channels and give staff access.' },
  staff: { label: 'Staff', can: 'Create posts and drafts. Posts go to a reviewer before they go live.' },
}

/** Settings → Team & access: everyone on the team and how they get in. */
export function TeamSection() {
  const { data: session } = useSession()
  const canManage = session ? canManageWorkspace(session.user) : false
  const { data: users = [] } = useUsers()
  const { data: links = [] } = useAccessLinks(canManage)
  const navigate = useNavigate()
  const byUser = new Map(links.map((l) => [l.userId, l]))

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Team & access</h2>
          <p className="mt-0.5 max-w-xl text-[13px] text-ink-muted">
            Give each person their own link and PIN. They post to your connected channels without ever getting your Facebook, Instagram or Google logins.
          </p>
        </div>
        {canManage && (
          <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => navigate('/settings/team/new')}>
            Give access
          </Button>
        )}
      </div>

      {!canManage && (
        <p className="mt-5 flex items-center gap-2 rounded-lg bg-sunken px-3.5 py-2.5 text-[13px] text-ink-muted">
          <LockKeyhole className="size-4" /> Only owners and managers can give or remove access.
        </p>
      )}

      <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
        {users.map((u) => (
          <MemberRow key={u.id} user={u} link={byUser.get(u.id)} me={u.id === session?.user.id} canManage={canManage && canChange(session?.user, u)} />
        ))}
      </ul>
    </section>
  )
}

/** Owners can change anyone but themselves; managers can change staff. */
export function canChange(me: User | undefined, u: User) {
  if (!me || u.id === me.id || u.role === 'owner') return false
  return me.role === 'owner' || (me.role === 'manager' && u.role === 'staff')
}

function MemberRow({ user, link, me, canManage }: { user: User; link?: AccessLink; me: boolean; canManage: boolean }) {
  const status =
    user.role === 'owner' ? (
      <span className="text-xs text-ink-subtle">Signs in with their Skipli account</span>
    ) : link ? (
      <Badge tone="success" icon={<KeyRound className="size-3" />}>
        Link active{link.lastUsedAt ? ` · used ${timeAgo(link.lastUsedAt)}` : ' · not used yet'}
      </Badge>
    ) : (
      <Badge>No access link</Badge>
    )
  const body = (
    <>
      <Avatar name={user.name} hue={user.avatarHue} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">
          {user.name}
          {me && <span className="ml-1.5 text-xs font-normal text-ink-subtle">(you)</span>}
        </div>
        <div className="text-xs text-ink-subtle">{ROLE_INFO[user.role].label}</div>
      </div>
      <div className="hidden sm:block">{status}</div>
      {canManage && <ChevronRight className="size-4 text-ink-subtle" />}
    </>
  )
  return (
    <li>
      {canManage ? (
        <Link to={`/settings/team/${user.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas">
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3">{body}</div>
      )}
    </li>
  )
}
