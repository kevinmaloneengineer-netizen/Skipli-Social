import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { AlertTriangle, Check, Plus } from 'lucide-react'
import type { SocialAccount } from '@/api/types'
import { AccountAvatar } from '@/components/PlatformIcon'
import { PLATFORM_RULES } from '@/domain/platforms'

/** Channels as selectable cards. Expired channels show why they can't be used and link to fix it. */
export function AccountPicker({ accounts, selected, onChange }: { accounts: SocialAccount[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const usable = accounts.filter((a) => a.status === 'connected')
  const allOn = usable.length > 0 && usable.every((a) => selected.includes(a.id))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  if (!accounts.length)
    return (
      <Link to="/channels/connect" className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong p-6 text-sm font-medium text-brand-700 hover:border-brand-500">
        <Plus className="size-4" /> Connect your first channel
      </Link>
    )

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-[13px]">
        <span className="text-ink-muted">
          {selected.length} of {accounts.length} selected
        </span>
        <button className="font-medium text-brand-600 hover:text-brand-700" onClick={() => onChange(allOn ? [] : usable.map((a) => a.id))}>
          {allOn ? 'Clear' : 'Select all'}
        </button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => {
          const on = selected.includes(a.id)
          const expired = a.status === 'expired'
          return (
            <li key={a.id}>
              <button
                onClick={() => toggle(a.id)}
                aria-pressed={on}
                className={clsx(
                  'flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors',
                  on ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-line hover:border-line-strong',
                )}
              >
                <AccountAvatar account={a} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{a.platform === 'google' ? a.handle : a.name}</span>
                  <span className={clsx('flex items-center gap-1 text-xs', expired ? 'text-warning-700' : 'text-ink-subtle')}>
                    {expired && <AlertTriangle className="size-3" />}
                    {expired ? 'Needs reconnecting' : PLATFORM_RULES[a.platform].label}
                  </span>
                </span>
                <span className={clsx('flex size-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong')}>
                  {on && <Check className="size-3" strokeWidth={3} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <Link to="/channels" className="mt-3 inline-block text-[13px] font-medium text-ink-muted hover:text-ink">
        Manage channels
      </Link>
    </div>
  )
}
