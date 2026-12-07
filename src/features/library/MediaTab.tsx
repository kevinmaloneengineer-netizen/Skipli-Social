import clsx from 'clsx'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ArchiveRestore, Check, CheckSquare, ImagePlus, Images, LayoutGrid, List, PlayCircle, Send, Tag, Trash2, X } from 'lucide-react'
import { useFolders, useMedia, useMediaActions, useTags } from '@/api/hooks'
import type { MediaAsset, MediaType } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Chip, Field, Input, SearchInput, Segmented, Select } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Overlay'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { ACCEPT } from '@/components/MediaPicker'
import { bytes, formatDay } from '@/lib/format'
import { FolderList } from './FolderList'

export function MediaTab() {
  const navigate = useNavigate()
  const [folderId, setFolderId] = useState('')
  const [search, setSearch] = useState('')
  const [type, setType] = useState<'all' | MediaType>('all')
  const [tag, setTag] = useState('')
  const [archived, setArchived] = useState(false)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const { data: folders = [] } = useFolders()
  const { data: tags = [] } = useTags()
  const { data: media, isLoading } = useMedia({ folderId: folderId || undefined, search: search || undefined, type: type === 'all' ? undefined : type, tag: tag || undefined, archived })
  const { data: everything = [] } = useMedia()
  const actions = useMediaActions()
  const confirm = useConfirm()
  const toast = useToast()

  const counts: Record<string, number> = { '': everything.length }
  for (const m of everything) if (m.folderId) counts[m.folderId] = (counts[m.folderId] ?? 0) + 1

  const upload = async (files: File[]) => {
    let ok = 0
    for (const file of files) {
      try {
        await actions.upload.mutateAsync({ file, folderId: folderId || null })
        ok++
      } catch (e) {
        toast.error(`${file.name}: ${errorMessage(e)}`)
      }
    }
    if (ok) toast.success(`Uploaded ${ok} file${ok > 1 ? 's' : ''}`)
  }

  const toggleSelect = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const endSelect = () => {
    setSelecting(false)
    setSelected([])
  }
  const bulk = async (patch: Partial<Pick<MediaAsset, 'folderId' | 'archived'>>, msg: string) => {
    await Promise.all(selected.map((id) => actions.update.mutateAsync({ id, patch })))
    toast.success(msg)
    endSelect()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="space-y-6">
        <FolderList
          title="Folders"
          allLabel="All media"
          items={folders}
          counts={counts}
          selected={folderId}
          onSelect={setFolderId}
          onSave={(f) => actions.saveFolder.mutateAsync(f).catch((e) => toast.error(errorMessage(e)))}
          onRemove={async (id, name) => {
            if (await confirm({ title: `Delete folder “${name}”?`, message: 'Files inside stay in your Library.', confirmLabel: 'Delete folder', danger: true })) {
              actions.removeFolder.mutate(id)
              if (folderId === id) setFolderId('')
            }
          }}
        />
        <button
          onClick={() => setArchived(!archived)}
          className={clsx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm', archived ? 'bg-sunken font-medium text-ink' : 'text-ink-muted hover:bg-sunken')}
        >
          <Archive className="size-4" /> Archived
        </button>
      </aside>

      <section
        className="min-w-0 space-y-4"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          upload([...e.dataTransfer.files])
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Search by name or tag" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-48 flex-1" />
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'All' },
              { value: 'image', label: 'Photos' },
              { value: 'video', label: 'Videos' },
            ]}
          />
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'grid', label: <LayoutGrid className="size-4" aria-label="Grid" /> },
              { value: 'list', label: <List className="size-4" aria-label="List" /> },
            ]}
          />
          <Button icon={<CheckSquare className="size-4" />} onClick={() => (selecting ? endSelect() : setSelecting(true))}>
            {selecting ? 'Done' : 'Select'}
          </Button>
          <Button variant="primary" icon={<ImagePlus className="size-4" />} loading={actions.upload.isPending} onClick={() => fileRef.current?.click()}>
            Upload
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              upload([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="mr-1 size-3.5 text-ink-subtle" />
            {tags.map((t) => (
              <Chip key={t} selected={tag === t} onClick={() => setTag(tag === t ? '' : t)}>
                {t}
              </Chip>
            ))}
          </div>
        )}

        {selecting && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm text-white">
            <span className="font-medium">{selected.length} selected</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!selected.length} icon={<Send className="size-3.5" />} onClick={() => navigate(`/posts/new?media=${selected.join(',')}`)}>
                Use in post
              </Button>
              <Select
                aria-label="Move to folder"
                value=""
                disabled={!selected.length}
                onChange={(e) => bulk({ folderId: e.target.value === '__none' ? null : e.target.value }, 'Moved')}
                className="w-40 text-ink"
              >
                <option value="" disabled>
                  Move to…
                </option>
                <option value="__none">No folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
              <Button
                size="sm"
                disabled={!selected.length}
                icon={archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
                onClick={() => bulk({ archived: !archived }, archived ? 'Restored' : 'Archived')}
              >
                {archived ? 'Restore' : 'Archive'}
              </Button>
              <button aria-label="Cancel selection" onClick={endSelect} className="rounded-md p-1 text-white/70 hover:text-white">
                <X className="size-4" />
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        ) : !media?.length ? (
          <Card className={clsx(dragging && 'border-brand-500 bg-brand-50')}>
            <EmptyState
              icon={<Images className="size-5" />}
              title={archived ? 'Nothing archived' : search || tag || type !== 'all' ? 'No matches' : 'Your library is empty'}
              description={archived ? 'Archived files are hidden from pickers but not deleted.' : 'Drop photos and videos here, or upload them. Staff can add photos too.'}
              action={
                !archived && (
                  <Button variant="primary" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
                    Upload media
                  </Button>
                )
              }
            />
          </Card>
        ) : view === 'grid' ? (
          <div className={clsx('grid grid-cols-2 gap-4 rounded-xl sm:grid-cols-3 xl:grid-cols-4', dragging && 'ring-2 ring-brand-500 ring-offset-4')}>
            {media.map((m) => {
              const on = selected.includes(m.id)
              return (
                <button
                  key={m.id}
                  onClick={() => (selecting ? toggleSelect(m.id) : setOpenId(m.id))}
                  className={clsx(
                    'group overflow-hidden rounded-xl border bg-surface text-left transition-shadow hover:shadow-pop',
                    on ? 'border-brand-600 ring-2 ring-brand-600' : 'border-line',
                  )}
                >
                  <div className="relative aspect-square bg-sunken">
                    {m.type === 'video' ? <video src={m.url} className="size-full object-cover" muted /> : <img src={m.url} alt={m.name} loading="lazy" className="size-full object-cover" />}
                    {m.type === 'video' && <PlayCircle className="absolute bottom-2 left-2 size-5 text-white drop-shadow" />}
                    {selecting && (
                      <span className={clsx('absolute top-2 right-2 flex size-6 items-center justify-center rounded-full border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-white bg-black/20')}>
                        {on && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    )}
                  </div>
                  <div className="px-3 py-2.5">
                    <div className="truncate text-[13px] font-medium">{m.name}</div>
                    <div className="truncate text-xs text-ink-subtle">{m.tags.length ? m.tags.join(' · ') : formatDay(m.createdAt)}</div>
                  </div>
                </button>
              )
            })}
          </div>
        ) : (
          <Card className="divide-y divide-line">
            {media.map((m) => (
              <button key={m.id} onClick={() => (selecting ? toggleSelect(m.id) : setOpenId(m.id))} className="flex w-full items-center gap-4 px-4 py-2.5 text-left hover:bg-canvas">
                {selecting && (
                  <span className={clsx('flex size-5 items-center justify-center rounded border', selected.includes(m.id) ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong')}>
                    {selected.includes(m.id) && <Check className="size-3" strokeWidth={3} />}
                  </span>
                )}
                {m.type === 'video' ? <video src={m.url} className="size-11 rounded-lg object-cover" muted /> : <img src={m.url} alt="" className="size-11 rounded-lg object-cover" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{m.name}</span>
                  <span className="block truncate text-xs text-ink-subtle">{m.tags.join(' · ') || 'No tags'}</span>
                </span>
                <span className="hidden w-40 truncate text-[13px] text-ink-muted sm:block">{folders.find((f) => f.id === m.folderId)?.name ?? '—'}</span>
                <span className="hidden w-20 text-right text-[13px] text-ink-muted tabular-nums sm:block">{bytes(m.sizeBytes)}</span>
                <span className="hidden w-28 text-right text-[13px] text-ink-muted md:block">{formatDay(m.createdAt)}</span>
              </button>
            ))}
          </Card>
        )}
      </section>

      <AssetDialog asset={media?.find((m) => m.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </div>
  )
}

/** File details: a centered dialog with the preview beside its fields. */
function AssetDialog({ asset, onClose }: { asset: MediaAsset | null; onClose: () => void }) {
  const navigate = useNavigate()
  const { data: folders = [] } = useFolders()
  const actions = useMediaActions()
  const confirm = useConfirm()
  const toast = useToast()
  const [tagInput, setTagInput] = useState('')
  if (!asset) return null
  const update = (patch: Partial<Pick<MediaAsset, 'name' | 'folderId' | 'tags' | 'archived'>>) =>
    actions.update.mutate({ id: asset.id, patch }, { onError: (e) => toast.error(errorMessage(e)) })
  const addTag = () => {
    const t = tagInput.trim().toLowerCase().replace(/^#/, '')
    if (t && !asset.tags.includes(t)) update({ tags: [...asset.tags, t] })
    setTagInput('')
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={asset.name}
      description={`${asset.type === 'video' ? 'Video' : 'Photo'} · ${asset.width}×${asset.height} · ${bytes(asset.sizeBytes)}`}
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto text-danger-600 hover:bg-danger-50 hover:text-danger-700"
            icon={<Trash2 className="size-4" />}
            onClick={async () => {
              if (await confirm({ title: 'Delete this file?', message: 'Scheduled posts that use it keep their copy.', confirmLabel: 'Delete', danger: true })) {
                actions.remove.mutate(asset.id)
                onClose()
              }
            }}
          >
            Delete
          </Button>
          <Button
            icon={asset.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
            onClick={() => {
              update({ archived: !asset.archived })
              onClose()
              toast.success(asset.archived ? 'Restored' : 'Archived')
            }}
          >
            {asset.archived ? 'Restore' : 'Archive'}
          </Button>
          <Button variant="primary" icon={<Send className="size-4" />} onClick={() => navigate(`/posts/new?media=${asset.id}`)}>
            Use in post
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex items-center justify-center overflow-hidden rounded-xl bg-sunken">
          {asset.type === 'video' ? <video src={asset.url} controls className="max-h-[60vh] w-full" /> : <img src={asset.url} alt={asset.name} className="max-h-[60vh] w-full object-contain" />}
        </div>
        <div className="space-y-5">
        <Field label="Name">
          <Input key={asset.id} defaultValue={asset.name} onBlur={(e) => e.target.value.trim() && e.target.value !== asset.name && update({ name: e.target.value.trim() })} />
        </Field>
        <Field label="Folder">
          <Select value={asset.folderId ?? ''} onChange={(e) => update({ folderId: e.target.value || null })}>
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tags" hint="Tags make photos easy to find, e.g. “lunch”, “spicy”, “team”.">
          <div className="flex flex-wrap gap-1.5">
            {asset.tags.map((t) => (
              <span key={t} className="inline-flex h-7 items-center gap-1 rounded-full bg-sunken pr-1 pl-2.5 text-xs font-medium">
                {t}
                <button aria-label={`Remove ${t}`} onClick={() => update({ tags: asset.tags.filter((x) => x !== t) })} className="rounded-full p-0.5 hover:bg-line">
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault()
                  addTag()
                }
              }}
              onBlur={addTag}
              placeholder="Add a tag…"
              className="h-7 min-w-28 flex-1 rounded-full border border-dashed border-line-strong px-2.5 text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
        </Field>
        <p className="text-xs text-ink-subtle">Uploaded {formatDay(asset.createdAt)}</p>
        </div>
      </div>
    </Modal>
  )
}
