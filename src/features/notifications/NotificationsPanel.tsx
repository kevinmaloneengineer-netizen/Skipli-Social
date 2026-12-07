import clsx from 'clsx'
import { AlertTriangle, BellOff, CheckCircle2, Clock3, MessageSquareWarning, Unplug } from 'lucide-react'
import { useNotificationActions, useNotifications } from '@/api/hooks'
import type { AppNotification, NotificationType } from '@/api/types'
import { EmptyState, Spinner } from '@/components/ui/Misc'
import { useNavigate } from 'react-router-dom'
import { timeAgo } from '@/lib/format'

const ICONS: Record<NotificationType, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  approval_requested: { icon: Clock3, cls: 'bg-review-50 text-review-600' },
  approved: { icon: CheckCircle2, cls: 'bg-success-50 text-success-600' },
  changes_requested: { icon: MessageSquareWarning, cls: 'bg-warning-50 text-warning-700' },
  publish_failed: { icon: AlertTriangle, cls: 'bg-danger-50 text-danger-600' },
  account_expired: { icon: Unplug, cls: 'bg-warning-50 text-warning-700' },
}

export function NotificationsPanel({ onNavigate }: { onNavigate: () => void }) {
  const { data, isLoading } = useNotifications()
  const { markRead, markAllRead } = useNotificationActions()
  const navigate = useNavigate()
  const unread = data?.filter((n) => !n.read).length ?? 0

  const go = (n: AppNotification) => {
    if (!n.read) markRead.mutate(n.id)
    onNavigate()
    if (n.postId) navigate(`/posts/${n.postId}`)
    else if (n.accountId) navigate('/channels')
  }

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="font-semibold">Notifications</span>
        {unread > 0 && (
          <button className="text-[13px] font-medium text-brand-600 hover:text-brand-700" onClick={() => markAllRead.mutate()}>
            Mark all as read
          </button>
        )}
      </div>
      <div className="scrollbar-thin max-h-[420px] overflow-y-auto p-1.5">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : !data?.length ? (
          <EmptyState icon={<BellOff className="size-5" />} title="You’re all caught up" className="py-8" />
        ) : (
          data.map((n) => {
            const { icon: Icon, cls } = ICONS[n.type]
            return (
              <button key={n.id} onClick={() => go(n)} className="flex w-full gap-3 rounded-lg p-2.5 text-left hover:bg-sunken">
                <span className={clsx('flex size-8 shrink-0 items-center justify-center rounded-full', cls)}>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={clsx('block text-[13px] leading-snug', n.read ? 'text-ink-muted' : 'font-medium text-ink')}>{n.message}</span>
                  <span className="mt-0.5 block text-xs text-ink-subtle">{timeAgo(n.at)}</span>
                </span>
                {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
