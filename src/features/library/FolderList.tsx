import clsx from 'clsx'
import { useState } from 'react'
import { Check, Folder, FolderOpen, MoreHorizontal, Pencil, Plus, Trash2, X } from 'lucide-react'
import { MenuItem, Popover } from '@/components/ui/Popover'

/** Sidebar list used for media folders and template categories. */
export function FolderList({
  title,
  allLabel,
  items,
  counts,
  selected,
  onSelect,
  onSave,
  onRemove,
}: {
  title: string
  allLabel: string
  items: { id: string; name: string }[]
  counts?: Record<string, number>
  selected: string
  onSelect: (id: string) => void
  onSave: (item: { id?: string; name: string }) => Promise<unknown>
  onRemove: (id: string, name: string) => void
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [name, setName] = useState('')

  const commit = async () => {
    if (!name.trim()) return setEditing(null)
    await onSave({ id: editing === 'new' ? undefined : editing!, name })
    setEditing(null)
  }

  const Row = ({ id, label, count }: { id: string; label: string; count?: number }) => (
    <button
      onClick={() => onSelect(id)}
      className={clsx(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
        selected === id ? 'bg-brand-50 font-medium text-brand-700' : 'text-ink-muted hover:bg-sunken hover:text-ink',
      )}
    >
      {selected === id ? <FolderOpen className="size-4 shrink-0" /> : <Folder className="size-4 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-xs text-ink-subtle tabular-nums">{count}</span>}
    </button>
  )

  const editor = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        commit()
      }}
      className="flex items-center gap-1 px-1"
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
        placeholder="Name"
        className="h-8 min-w-0 flex-1 rounded-md border border-brand-500 px-2 text-sm focus:ring-3 focus:ring-brand-100 focus:outline-none"
      />
      <button type="submit" aria-label="Save" className="rounded-md p-1.5 text-success-600 hover:bg-sunken">
        <Check className="size-4" />
      </button>
      <button type="button" aria-label="Cancel" onClick={() => setEditing(null)} className="rounded-md p-1.5 text-ink-subtle hover:bg-sunken">
        <X className="size-4" />
      </button>
    </form>
  )

  return (
    <nav aria-label={title}>
      <div className="mb-1.5 flex items-center justify-between px-2.5">
        <span className="text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">{title}</span>
        <button
          aria-label={`New ${title.toLowerCase().replace(/s$/, '')}`}
          onClick={() => {
            setName('')
            setEditing('new')
          }}
          className="rounded-md p-1 text-ink-subtle hover:bg-sunken hover:text-ink"
        >
          <Plus className="size-4" />
        </button>
      </div>
      <Row id="" label={allLabel} count={counts?.['']} />
      {items.map((f) =>
        editing === f.id ? (
          <div key={f.id}>{editor}</div>
        ) : (
          <div key={f.id} className="group relative">
            <Row id={f.id} label={f.name} count={counts?.[f.id]} />
            <div className="absolute top-1/2 right-1.5 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
              <Popover
                align="end"
                trigger={({ toggle }) => (
                  <button aria-label={`Options for ${f.name}`} onClick={toggle} className="rounded-md bg-surface p-1 text-ink-subtle shadow-sm hover:text-ink">
                    <MoreHorizontal className="size-3.5" />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    <MenuItem
                      icon={<Pencil className="size-4" />}
                      onClick={() => {
                        close()
                        setName(f.name)
                        setEditing(f.id)
                      }}
                    >
                      Rename
                    </MenuItem>
                    <MenuItem danger icon={<Trash2 className="size-4" />} onClick={() => (close(), onRemove(f.id, f.name))}>
                      Delete
                    </MenuItem>
                  </>
                )}
              </Popover>
            </div>
          </div>
        ),
      )}
      {editing === 'new' && <div className="mt-1">{editor}</div>}
    </nav>
  )
}
