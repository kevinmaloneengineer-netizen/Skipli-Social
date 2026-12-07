import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Anchored popover with click-outside + Escape to close. */
export function Popover({
  trigger,
  children,
  align = 'start',
  side = 'bottom',
  className,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'start' | 'end'
  side?: 'bottom' | 'top'
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = controlledOpen ?? innerOpen
  const setOpen = (v: boolean) => {
    setInnerOpen(v)
    onOpenChange?.(v)
  }
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const close = () => setOpen(false)
  return (
    <div ref={ref} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen(!open) })}
      {open && (
        <div
          className={clsx(
            'absolute z-40 min-w-48 rounded-xl border border-line bg-surface p-1 shadow-pop animate-pop',
            align === 'end' ? 'right-0' : 'left-0',
            side === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5',
            className,
          )}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  )
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  description,
  disabled,
  active,
}: {
  icon?: ReactNode
  children: ReactNode
  onClick: () => void
  danger?: boolean
  description?: ReactNode
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors disabled:opacity-40',
        danger ? 'text-danger-600 hover:bg-danger-50' : 'text-ink hover:bg-sunken',
        active && 'bg-sunken',
      )}
    >
      {icon && <span className={clsx('mt-0.5 shrink-0', danger ? 'text-danger-600' : 'text-ink-muted')}>{icon}</span>}
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{children}</span>
        {description && <span className="text-xs text-ink-subtle">{description}</span>}
      </span>
    </button>
  )
}

export const MenuDivider = () => <div className="my-1 h-px bg-line" />
