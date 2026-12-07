import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, BarChart3, LockKeyhole, MoreHorizontal, Plus, RefreshCw, Share2, Unplug } from 'lucide-react'
import { useAccountActions, useAccounts, useSession } from '@/api/hooks'
import type { SocialAccount } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { MenuDivider, MenuItem, Popover } from '@/components/ui/Popover'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { AccountAvatar, PlatformIcon } from '@/components/PlatformIcon'
import { PageHeader } from '@/components/PageHeader'
import { PLATFORMS, PLATFORM_RULES } from '@/domain/platforms'
import { canManageWorkspace } from '@/domain/permissions'
import { compact, formatDay } from '@/lib/format'

export function ChannelsPage() {
  const navigate = useNavigate()
  const { data: accounts, isLoading } = useAccounts()
  const { data: session } = useSession()
  const canManage = session ? canManageWorkspace(session.user) : false
  const expired = accounts?.filter((a) => a.status === 'expired') ?? []
  const missing = PLATFORMS.filter((p) => !accounts?.some((a) => a.platform === p))

  return (
    <>
      <PageHeader
        title="Channels"
        description="The social accounts Skipli publishes to. Your team posts here without ever seeing a password."
        actions={
          canManage && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/channels/connect')}>
              Connect channel
            </Button>
          )
        }
      />

      {!canManage && (
        <p className="mb-5 flex items-center gap-2 rounded-xl bg-sunken px-4 py-3 text-[13px] text-ink-muted">
          <LockKeyhole className="size-4" /> Only owners and managers can connect or remove channels.
        </p>
      )}

      {expired.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-warning-500/30 bg-warning-50 px-4 py-3 text-sm text-warning-700">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="flex-1">
            <b>{expired.length === 1 ? `${expired[0].name} on ${PLATFORM_RULES[expired[0].platform].label}` : `${expired.length} channels`}</b> need to be reconnected. Posts to{' '}
            {expired.length === 1 ? 'it' : 'them'} will fail until then.
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : !accounts?.length ? (
        <Card>
          <EmptyState
            icon={<Share2 className="size-5" />}
            title="No channels yet"
            description="Connect Facebook, Instagram, Threads, TikTok or Google Business Profile to start posting from one place."
            action={
              canManage && (
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/channels/connect')}>
                  Connect your first channel
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1fr)_120px_140px_150px_88px] gap-4 border-b border-line bg-canvas px-5 py-2.5 text-xs font-medium text-ink-subtle md:grid">
            <span>Channel</span>
            <span className="text-right">Audience</span>
            <span>Status</span>
            <span>Connected</span>
            <span />
          </div>
          <ul className="divide-y divide-line">
            {accounts.map((a) => (
              <ChannelRow key={a.id} account={a} canManage={canManage} />
            ))}
          </ul>
        </Card>
      )}

      {canManage && missing.length > 0 && !!accounts?.length && (
        <section className="mt-8">
          <h2 className="text-[15px] font-semibold">Not connected yet</h2>
          <p className="mt-0.5 mb-3 text-[13px] text-ink-muted">Reach more customers by adding these.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {missing.map((p) => (
              <Link key={p} to={`/channels/connect?platform=${p}`} className="group flex items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface p-4 hover:border-brand-500">
                <span className="flex size-10 items-center justify-center rounded-xl bg-sunken">
                  <PlatformIcon platform={p} className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-medium">{PLATFORM_RULES[p].label}</span>
                  <span className="block text-xs text-ink-subtle">Connect</span>
                </span>
                <Plus className="size-4 text-ink-subtle group-hover:text-brand-600" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function ChannelRow({ account: a, canManage }: { account: SocialAccount; canManage: boolean }) {
  const { reconnect, disconnect } = useAccountActions()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const expired = a.status === 'expired'

  const doDisconnect = async () => {
    const ok = await confirm({
      title: `Disconnect ${a.name}?`,
      message: 'Upcoming posts will stop publishing to this channel. Published posts and their history stay in Skipli.',
      confirmLabel: 'Disconnect',
      danger: true,
    })
    if (ok) disconnect.mutate(a.id, { onSuccess: () => toast.success('Channel disconnected'), onError: (e) => toast.error(errorMessage(e)) })
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_120px_140px_150px_88px]">
      <div className="flex min-w-0 items-center gap-3">
        <AccountAvatar account={a} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{a.name}</div>
          <div className="truncate text-xs text-ink-muted">
            {PLATFORM_RULES[a.platform].label}
            {a.platform !== 'google' && ` · @${a.handle}`}
          </div>
          {a.platform === 'tiktok' && a.publicPostingAllowed === false && (
            <div className="mt-1 text-xs text-ink-subtle">Public posts unlock after TikTok approves Skipli’s app.</div>
          )}
        </div>
      </div>
      <div className="hidden text-right text-sm tabular-nums md:block">{a.followers ? `${compact(a.followers)} followers` : '—'}</div>
      <div className="hidden md:block">
        {expired ? (
          <Badge tone="warning" icon={<AlertTriangle className="size-3" />}>
            Reconnect needed
          </Badge>
        ) : (
          <Badge tone="success">Connected</Badge>
        )}
      </div>
      <div className="hidden text-[13px] text-ink-muted md:block">{formatDay(a.connectedAt)}</div>
      <div className="flex items-center justify-end gap-1">
        {expired && (
          <Button
            size="sm"
            icon={<RefreshCw className="size-3.5" />}
            loading={reconnect.isPending && reconnect.variables === a.id}
            onClick={() => reconnect.mutate(a.id, { onSuccess: () => toast.success(`${a.name} reconnected`) })}
          >
            Reconnect
          </Button>
        )}
        <Popover
          align="end"
          trigger={({ toggle }) => (
            <Button size="sm" variant="ghost" onClick={toggle} aria-label={`Actions for ${a.name}`} className="px-2">
              <MoreHorizontal className="size-4" />
            </Button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<BarChart3 className="size-4" />} onClick={() => (close(), navigate(`/insights/${a.id}`))}>
                View insights
              </MenuItem>
              {canManage && (
                <>
                  <MenuItem icon={<RefreshCw className="size-4" />} onClick={() => (close(), reconnect.mutate(a.id, { onSuccess: () => toast.success('Permissions refreshed') }))}>
                    Refresh permissions
                  </MenuItem>
                  <MenuDivider />
                  <MenuItem danger icon={<Unplug className="size-4" />} onClick={() => (close(), doDisconnect())}>
                    Disconnect
                  </MenuItem>
                </>
              )}
            </>
          )}
        </Popover>
      </div>
    </li>
  )
}
