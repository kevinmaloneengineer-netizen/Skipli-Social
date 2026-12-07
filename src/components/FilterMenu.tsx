import clsx from 'clsx'
import type { ReactNode } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { Popover } from './ui/Popover'

export interface FilterOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  count?: number
}

/**
 * Inline filter dropdown ("Status ▾"). Shows the picked value(s) in the button,
 * so the active filters are always visible where they were set.
 */
export function FilterMenu<T extends string>({
  label,
  options,
  value,
  onChange,
  multiple = true,
}: {
  label: string
  options: FilterOption<T>[]
  value: T[]
  onChange: (v: T[]) => void
  multiple?: boolean
}) {
  const picked = options.filter((o) => value.includes(o.value))
  const summary = picked.length === 0 ? null : picked.length === 1 ? picked[0].label : `${picked.length} selected`
  const toggle = (v: T) => onChange(multiple ? (value.includes(v) ? value.filter((x) => x !== v) : [...value, v]) : value[0] === v ? [] : [v])

  return (
    <Popover
      className="w-64 p-1.5"
      trigger={({ toggle: open, open: isOpen }) => (
        <span
          className={clsx(
            'inline-flex h-9 items-center rounded-lg border text-[13px] font-medium transition-colors',
            summary ? 'border-brand-600/40 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink',
            isOpen && 'ring-3 ring-brand-100',
          )}
        >
          <button onClick={open} className="flex h-full items-center gap-1.5 pr-2 pl-3" aria-haspopup="listbox">
            <span className={clsx(summary && 'text-brand-600/80')}>{label}</span>
            {summary && <span className="max-w-36 truncate font-semibold">{summary}</span>}
            {!summary && <ChevronDown className="size-3.5" />}
          </button>
          {summary && (
            <button onClick={() => onChange([])} aria-label={`Clear ${label} filter`} className="mr-1 rounded p-1 hover:bg-brand-100">
              <X className="size-3.5" />
            </button>
          )}
        </span>
      )}
    >
      {(close) => (
        <div role="listbox" aria-multiselectable={multiple}>
          {options.map((o) => {
            const on = value.includes(o.value)
            return (
              <button
                key={o.value}
                role="option"
                aria-selected={on}
                onClick={() => {
                  toggle(o.value)
                  if (!multiple) close()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-sunken"
              >
                <span className={clsx('flex size-4 shrink-0 items-center justify-center rounded border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong')}>
                  {on && <Check className="size-3" strokeWidth={3} />}
                </span>
                {o.icon}
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.count !== undefined && <span className="text-xs text-ink-subtle tabular-nums">{o.count}</span>}
              </button>
            )
          })}
          {value.length > 0 && (
            <div className="mt-1 border-t border-line pt-1">
              <button onClick={() => (onChange([]), close())} className="w-full rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-ink-muted hover:bg-sunken">
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </Popover>
  )
}
