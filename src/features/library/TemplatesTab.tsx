import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ArchiveRestore, FileText, MoreHorizontal, Pencil, Plus, Send, Sparkles, Trash2 } from 'lucide-react'
import { useCategories, useTemplateActions, useTemplates } from '@/api/hooks'
import type { CaptionTemplate } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Input, SearchInput, Select } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Overlay'
import { MenuDivider, MenuItem, Popover } from '@/components/ui/Popover'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { CaptionEditor, ToolButton } from '@/components/caption/CaptionEditor'
import { AiAssistant } from '@/components/caption/AiAssistant'
import { PLACEHOLDER_PATTERN } from '@/domain/placeholders'
import { timeAgo } from '@/lib/format'
import { FolderList } from './FolderList'

export function TemplatesTab() {
  const navigate = useNavigate()
  const [categoryId, setCategoryId] = useState('')
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<CaptionTemplate | 'new' | null>(null)
  const { data: categories = [] } = useCategories()
  const { data: templates, isLoading } = useTemplates({ categoryId: categoryId || undefined, search: search || undefined, archived })
  const { data: all = [] } = useTemplates()
  const actions = useTemplateActions()
  const confirm = useConfirm()
  const toast = useToast()

  const counts: Record<string, number> = { '': all.length }
  for (const t of all) if (t.categoryId) counts[t.categoryId] = (counts[t.categoryId] ?? 0) + 1

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="space-y-6">
        <FolderList
          title="Categories"
          allLabel="All templates"
          items={categories}
          counts={counts}
          selected={categoryId}
          onSelect={setCategoryId}
          onSave={(c) => actions.saveCategory.mutateAsync(c).catch((e) => toast.error(errorMessage(e)))}
          onRemove={async (id, name) => {
            if (await confirm({ title: `Delete category “${name}”?`, message: 'Templates inside are kept.', confirmLabel: 'Delete', danger: true })) {
              actions.removeCategory.mutate(id)
              if (categoryId === id) setCategoryId('')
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

      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Search templates" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-48 flex-1" />
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            New template
          </Button>
        </div>
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : !templates?.length ? (
          <Card>
            <EmptyState
              icon={<FileText className="size-5" />}
              title={archived ? 'Nothing archived' : search ? 'No matches' : 'No templates yet'}
              description="Save captions you use often — daily specials, happy hour, holiday hours — and fill in the blanks each time."
              action={
                !archived && (
                  <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
                    New template
                  </Button>
                )
              }
            />
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {templates.map((t) => (
              <Card key={t.id} className="flex flex-col p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold">{t.name}</h3>
                    <p className="text-xs text-ink-subtle">
                      {categories.find((c) => c.id === t.categoryId)?.name ?? 'No category'} · Edited {timeAgo(t.updatedAt)}
                    </p>
                  </div>
                  <Popover
                    align="end"
                    trigger={({ toggle }) => (
                      <button onClick={toggle} aria-label="Template actions" className="rounded-md p-1 text-ink-subtle hover:bg-sunken hover:text-ink">
                        <MoreHorizontal className="size-4" />
                      </button>
                    )}
                  >
                    {(close) => (
                      <>
                        <MenuItem icon={<Pencil className="size-4" />} onClick={() => (close(), setEditing(t))}>
                          Edit
                        </MenuItem>
                        <MenuItem
                          icon={t.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                          onClick={() => {
                            close()
                            actions.setArchived.mutate({ id: t.id, archived: !t.archived }, { onSuccess: () => toast.success(t.archived ? 'Restored' : 'Archived') })
                          }}
                        >
                          {t.archived ? 'Restore' : 'Archive'}
                        </MenuItem>
                        <MenuDivider />
                        <MenuItem
                          danger
                          icon={<Trash2 className="size-4" />}
                          onClick={async () => {
                            close()
                            if (await confirm({ title: `Delete “${t.name}”?`, confirmLabel: 'Delete', danger: true })) actions.remove.mutate(t.id)
                          }}
                        >
                          Delete
                        </MenuItem>
                      </>
                    )}
                  </Popover>
                </div>
                <TemplateText text={t.caption} />
                <div className="mt-auto flex gap-2 pt-4">
                  <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(t)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Send className="size-3.5" />} onClick={() => navigate(`/posts/new?template=${t.id}`)}>
                    Use in post
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {editing && <TemplateEditor template={editing === 'new' ? null : editing} defaultCategory={categoryId} onClose={() => setEditing(null)} />}
    </div>
  )
}

/** Shows {{placeholders}} and [blanks] highlighted so people see what to fill in. */
function TemplateText({ text }: { text: string }) {
  const parts = text.split(/(\{\{\s*[\w.-]+\s*\}\}|\[[^\]]+\])/g)
  return (
    <p className="mt-3 line-clamp-5 rounded-lg bg-canvas p-3 text-[13px] leading-relaxed whitespace-pre-wrap text-ink-muted">
      {parts.map((p, i) =>
        new RegExp(PLACEHOLDER_PATTERN.source).test(p) ? (
          <span key={i} className="rounded bg-info-50 px-1 text-info-700">
            {p}
          </span>
        ) : /^\[[^\]]+\]$/.test(p) ? (
          <span key={i} className="rounded bg-warning-50 px-1 text-warning-700">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </p>
  )
}

function TemplateEditor({ template, defaultCategory, onClose }: { template: CaptionTemplate | null; defaultCategory: string; onClose: () => void }) {
  const [name, setName] = useState(template?.name ?? '')
  const [caption, setCaption] = useState(template?.caption ?? '')
  const [categoryId, setCategoryId] = useState(template?.categoryId ?? defaultCategory)
  const [ai, setAi] = useState(false)
  const { data: categories = [] } = useCategories()
  const { save } = useTemplateActions()
  const toast = useToast()
  const submit = () =>
    save.mutate(
      { id: template?.id, name, caption, categoryId: categoryId || null },
      { onSuccess: () => (toast.success(template ? 'Template saved' : 'Template created'), onClose()), onError: (e) => toast.error(errorMessage(e)) },
    )
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={template ? 'Edit template' : 'New template'}
      description="Use [brackets] for parts to fill in each time, and {{placeholders}} for details Skipli fills in for you."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={!name.trim() || !caption.trim()} onClick={submit}>
            {template ? 'Save' : 'Create template'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <Field label="Name">
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend specials" />
          </Field>
          <Field label="Category">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Caption">
          <CaptionEditor
            value={caption}
            onChange={setCaption}
            minRows={5}
            placeholder="This weekend only: [dish] for $[price] 🍜 Order at {{order_link}}"
            extraTools={
              <ToolButton onClick={() => setAi(true)} label="Write with AI" className="ai-rainbow rounded-full! px-3 font-semibold text-ink hover:bg-transparent hover:text-ink hover:brightness-95">
                <Sparkles className="size-4" /> Write with AI
              </ToolButton>
            }
          />
        </Field>
      </div>
      <AiAssistant open={ai} onClose={() => setAi(false)} currentCaption={caption} onUse={setCaption} />
    </Modal>
  )
}
