import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  CircleSlash,
  Clock3,
  MessageSquareWarning,
  PauseCircle,
  TimerOff,
} from 'lucide-react'
import type { PostStatus } from '@/api/types'
import { Badge, type BadgeTone } from './ui/Misc'

export const STATUS_META: Record<PostStatus, { label: string; tone: BadgeTone; dot: string; icon: React.ComponentType<{ className?: string }> }> = {
  draft: { label: 'Draft', tone: 'neutral', dot: 'bg-ink-subtle', icon: CircleDashed },
  awaiting_approval: { label: 'Needs approval', tone: 'review', dot: 'bg-review-600', icon: Clock3 },
  changes_requested: { label: 'Changes requested', tone: 'warning', dot: 'bg-warning-500', icon: MessageSquareWarning },
  scheduled: { label: 'Scheduled', tone: 'info', dot: 'bg-info-600', icon: CalendarClock },
  paused: { label: 'Paused', tone: 'neutral', dot: 'bg-ink-muted', icon: PauseCircle },
  published: { label: 'Published', tone: 'success', dot: 'bg-success-600', icon: CheckCircle2 },
  failed: { label: 'Failed', tone: 'danger', dot: 'bg-danger-600', icon: AlertTriangle },
  cancelled: { label: 'Cancelled', tone: 'neutral', dot: 'bg-line-strong', icon: CircleSlash },
  expired: { label: 'Expired', tone: 'neutral', dot: 'bg-line-strong', icon: TimerOff },
}

/** Order used in filters and legends. */
export const STATUS_ORDER: PostStatus[] = ['draft', 'awaiting_approval', 'changes_requested', 'scheduled', 'paused', 'published', 'failed', 'cancelled', 'expired']

export function StatusBadge({ status }: { status: PostStatus }) {
  const m = STATUS_META[status]
  const Icon = m.icon
  return (
    <Badge tone={m.tone} icon={<Icon className="size-3.5" />}>
      {m.label}
    </Badge>
  )
}
