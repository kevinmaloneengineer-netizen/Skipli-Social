import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { Bot, Braces, CheckCircle2, FileText, Info, KeyRound, Loader2, LockKeyhole, Pencil, Plus, Trash2, UserCheck, Users } from 'lucide-react'
import { TeamSection } from '@/features/team/TeamSection'
import { SignInSection } from '@/features/team/SignInSection'
import { loginAvailable, useSession, useSettings, useUpdateSettings, useUsers } from '@/api/hooks'
import type { Placeholder, Settings } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Input, Segmented, Select, Switch, Textarea } from '@/components/ui/Field'
import { Avatar, Badge, Card, EmptyState, PageLoader } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Overlay'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { EMOJI_LEVELS, LENGTHS, VOICES } from '@/components/caption/AiAssistant'
import { DYNAMIC_SOURCES, resolvePlaceholders } from '@/domain/placeholders'
import { canManageWorkspace } from '@/domain/permissions'
import { PageHeader } from '@/components/PageHeader'

const SECTIONS = [
  { id: 'ai', label: 'AI assistant', icon: Bot, description: 'How AI writes captions' },
  { id: 'defaults', label: 'Post defaults', icon: FileText, description: 'Hashtags, signature, approvals' },
  { id: 'placeholders', label: 'Placeholders', icon: Braces, description: 'Auto-filled details' },
  { id: 'reviewers', label: 'Approval reviewers', icon: UserCheck, description: 'Who approves posts' },
  { id: 'team', label: 'Team & access', icon: Users, description: 'Give staff a link and PIN' },
  { id: 'sign-in', label: 'Your sign-in', icon: KeyRound, description: 'Email and password' },
] as const

export function SettingsPage() {
  const { section = 'ai' } = useParams()
  const { data: settings } = useSettings()
  const { data: session } = useSession()
  const update = useUpdateSettings()
  const toast = useToast()
  // Email sign-in: real backend only, owners and managers.
  const sections = SECTIONS.filter((s) => s.id !== 'sign-in' || (loginAvailable && session?.user.role !== 'staff'))
  if (!sections.some((s) => s.id === section)) return <Navigate to="/settings/ai" replace />

  const save = (patch: Partial<Settings>) => update.mutate(patch, { onError: (e) => toast.error(errorMessage(e)) })

  return (
    <div>
      <PageHeader
        title="Settings"
        description="How Skipli writes, what every post includes, and who approves. Changes save automatically."
        actions={
        <span className="flex h-9 items-center gap-1.5 text-[13px] text-ink-muted" aria-live="polite">
          {update.isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <CheckCircle2 className="size-4 text-success-600" /> All changes saved
            </>
          )}
        </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Settings sections">
          {sections.map((s) => (
            <NavLink
              key={s.id}
              to={`/settings/${s.id}`}
              className={({ isActive }) =>
                clsx('flex shrink-0 items-start gap-3 rounded-xl px-3 py-2.5 transition-colors', isActive ? 'bg-surface shadow-[var(--shadow-card)] ring-1 ring-line' : 'hover:bg-sunken')
              }
            >
              <s.icon className="mt-0.5 size-4 text-ink-muted" />
              <span>
                <span className="block text-sm font-medium">{s.label}</span>
                <span className="hidden text-xs text-ink-subtle lg:block">{s.description}</span>
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="min-w-0">
          {!settings ? (
            <PageLoader />
          ) : section === 'ai' ? (
            <AiSection settings={settings} save={save} />
          ) : section === 'defaults' ? (
            <DefaultsSection settings={settings} save={save} />
          ) : section === 'placeholders' ? (
            <PlaceholdersSection settings={settings} />
          ) : section === 'team' ? (
            <TeamSection />
          ) : section === 'sign-in' ? (
            <SignInSection />
          ) : (
            <ReviewersSection settings={settings} save={save} />
          )}
        </div>
      </div>
    </div>
  )
}

type SectionProps = { settings: Settings; save: (p: Partial<Settings>) => void }

function Panel({ title, description, children, action }: { title: string; description: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
        </div>
        {action}
      </div>
      <div className="space-y-6">{children}</div>
    </Card>
  )
}

function Row({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 border-t border-line pt-6 first:border-0 first:pt-0 md:grid-cols-[220px_1fr]">
      <div>
        <div className="text-sm font-medium">{title}</div>
        {description && <div className="mt-0.5 text-xs text-ink-subtle">{description}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function AiSection({ settings, save }: SectionProps) {
  const ai = settings.ai
  return (
    <Panel title="AI assistant" description="Your starting point when AI writes captions. You can still change these for each post.">
      <Row title="Voice" description="How your captions sound">
        <div className="flex flex-wrap gap-2">
          {VOICES.map((v) => (
            <button
              key={v.value}
              onClick={() => save({ ai: { ...ai, voice: v.value } })}
              aria-pressed={ai.voice === v.value}
              className={clsx(
                'h-9 rounded-lg border px-3.5 text-[13px] font-medium transition-colors',
                ai.voice === v.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Length" description="How much AI writes by default">
        <Segmented value={ai.length} onChange={(length) => save({ ai: { ...ai, length } })} options={LENGTHS} />
      </Row>
      <Row title="Emoji" description="How expressive captions are">
        <Segmented value={ai.emoji} onChange={(emoji) => save({ ai: { ...ai, emoji } })} options={EMOJI_LEVELS} />
      </Row>
      <Row title="Language" description="Captions are written in this language">
        <Select value={ai.language} onChange={(e) => save({ ai: { ...ai, language: e.target.value } })} className="max-w-60">
          {['English', 'Spanish', 'English + Spanish', 'Vietnamese', 'Chinese'].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </Select>
      </Row>
    </Panel>
  )
}

/** Text field that saves when it loses focus. */
function SavedTextarea({ value, onSave, ...rest }: { value: string; onSave: (v: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <Textarea value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} {...rest} />
}

function DefaultsSection({ settings, save }: SectionProps) {
  const d = settings.defaults
  const { data: session } = useSession()
  const canManage = session ? canManageWorkspace(session.user) : false
  return (
    <Panel title="Post defaults" description="Reusable text and the approval rule for your team.">
      <Row title="Default hashtags" description="Added at the end of a post when switched on">
        <SavedTextarea rows={2} value={d.hashtags} onSave={(hashtags) => save({ defaults: { ...d, hashtags } })} placeholder="#restaurant #food" />
        <label className="mt-3 flex items-center gap-2.5 text-[13px] text-ink-muted">
          <Switch checked={d.useHashtags} onChange={(useHashtags) => save({ defaults: { ...d, useHashtags } })} label="Turn on for new posts" />
          Turn on for every new post
        </label>
      </Row>
      <Row title="Signature" description="Your sign-off, address or ordering link">
        <SavedTextarea rows={2} value={d.signature} onSave={(signature) => save({ defaults: { ...d, signature } })} placeholder="📍 123 Main St · Order at {{order_link}}" />
        <label className="mt-3 flex items-center gap-2.5 text-[13px] text-ink-muted">
          <Switch checked={d.useSignature} onChange={(useSignature) => save({ defaults: { ...d, useSignature } })} label="Turn on for new posts" />
          Turn on for every new post
        </label>
      </Row>
      <Row title="Approval" description="Protect your brand when staff post">
        <div className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
          <div>
            <div className="text-sm font-medium">Staff posts need approval</div>
            <p className="mt-0.5 text-[13px] text-ink-muted">
              Staff can create and schedule, but a reviewer must approve before anything goes live. Owners and reviewers can always publish directly.
            </p>
          </div>
          <Switch checked={d.requireApproval} disabled={!canManage} onChange={(requireApproval) => save({ defaults: { ...d, requireApproval } })} label="Staff posts need approval" />
        </div>
      </Row>
    </Panel>
  )
}

function PlaceholdersSection({ settings }: { settings: Settings }) {
  const [editing, setEditing] = useState<Placeholder | 'new' | null>(null)
  const { data: session } = useSession()
  const update = useUpdateSettings()
  const confirm = useConfirm()
  const toast = useToast()
  const list = settings.placeholders
  return (
    <Panel
      title="Placeholders"
      description="Type {{key}} in a caption and Skipli fills it in when the post is published."
      action={
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Add
        </Button>
      }
    >
      <p className="flex gap-2 rounded-lg bg-info-50 px-3.5 py-2.5 text-[13px] text-info-700">
        <Info className="mt-0.5 size-4 shrink-0" />
        Example: “Order at <code className="font-semibold">{'{{order_link}}'}</code>” becomes “Order at {session?.restaurant.orderUrl}”. Dynamic ones always use your latest info.
      </p>
      {list.length === 0 ? (
        <EmptyState icon={<Braces className="size-5" />} title="No placeholders yet" description="Save details you type often — your ordering link, phone number, Wi-Fi name." />
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line">
          {list.map((p) => (
            <div key={p.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{p.label}</span>
                  <code className="rounded bg-sunken px-1.5 py-0.5 text-xs text-ink-muted">{`{{${p.key}}}`}</code>
                  {p.type === 'dynamic' && <Badge tone="info">Dynamic</Badge>}
                </div>
                <div className="mt-0.5 truncate text-[13px] text-ink-muted">
                  {session ? resolvePlaceholders(`{{${p.key}}}`, list, session.restaurant) : p.value}
                  {p.description && <span className="text-ink-subtle"> · {p.description}</span>}
                </div>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Edit ${p.label}`} className="px-2" onClick={() => setEditing(p)}>
                <Pencil className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete ${p.label}`}
                className="px-2 hover:text-danger-600"
                onClick={async () => {
                  if (await confirm({ title: `Delete {{${p.key}}}?`, message: 'Posts that still use it will show the text {{' + p.key + '}} as-is.', confirmLabel: 'Delete', danger: true }))
                    update.mutate({ placeholders: list.filter((x) => x.id !== p.id) }, { onSuccess: () => toast.success('Placeholder deleted') })
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      {editing && <PlaceholderModal placeholder={editing === 'new' ? null : editing} all={list} onClose={() => setEditing(null)} />}
    </Panel>
  )
}

function PlaceholderModal({ placeholder, all, onClose }: { placeholder: Placeholder | null; all: Placeholder[]; onClose: () => void }) {
  const [v, setV] = useState<Placeholder>(placeholder ?? { id: `ph_${Date.now()}`, key: '', label: '', type: 'static', value: '', description: '' })
  const update = useUpdateSettings()
  const toast = useToast()
  const keyTaken = all.some((p) => p.key === v.key && p.id !== v.id)
  const keyBad = v.key !== '' && !/^[a-z0-9_.-]+$/i.test(v.key)
  const valid = v.key && v.label.trim() && v.value.trim() && !keyTaken && !keyBad
  const submit = () =>
    update.mutate(
      { placeholders: placeholder ? all.map((p) => (p.id === v.id ? v : p)) : [...all, v] },
      { onSuccess: () => (toast.success(placeholder ? 'Placeholder saved' : 'Placeholder added'), onClose()), onError: (e) => toast.error(errorMessage(e)) },
    )
  return (
    <Modal
      open
      onClose={onClose}
      title={placeholder ? 'Edit placeholder' : 'Add placeholder'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} loading={update.isPending} onClick={submit}>
            {placeholder ? 'Save' : 'Add placeholder'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Label">
            <Input
              autoFocus
              value={v.label}
              onChange={(e) => {
                const label = e.target.value
                const autoKey = !placeholder && (v.key === '' || v.key === slug(v.label))
                setV({ ...v, label, key: autoKey ? slug(label) : v.key })
              }}
              placeholder="Brand name"
            />
          </Field>
          <Field label="Key" error={keyTaken ? 'Already used' : keyBad ? 'Letters, numbers, _ . - only' : null}>
            <Input value={v.key} onChange={(e) => setV({ ...v, key: e.target.value.trim() })} placeholder="brand_name" invalid={keyTaken || keyBad} />
          </Field>
        </div>
        <Field label="Value">
          <Segmented
            value={v.type}
            onChange={(type) => setV({ ...v, type, value: type === 'dynamic' ? DYNAMIC_SOURCES[0].value : '' })}
            options={[
              { value: 'static', label: 'Fixed text' },
              { value: 'dynamic', label: 'From your Skipli info' },
            ]}
          />
        </Field>
        {v.type === 'static' ? (
          <Input value={v.value} onChange={(e) => setV({ ...v, value: e.target.value })} placeholder="Text to insert in your post" />
        ) : (
          <Select value={v.value} onChange={(e) => setV({ ...v, value: e.target.value })}>
            {DYNAMIC_SOURCES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        )}
        <Field label="Note" optional>
          <Textarea rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="When should the team use it?" />
        </Field>
        <p className="text-xs text-ink-subtle">
          Insert in a caption as <code className="rounded bg-sunken px-1 py-0.5 font-semibold">{`{{${v.key || 'key'}}}`}</code>
        </p>
      </div>
    </Modal>
  )
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

function ReviewersSection({ settings, save }: SectionProps) {
  const { data: users = [] } = useUsers()
  const { data: session } = useSession()
  const [search, setSearch] = useState('')
  const canManage = session ? canManageWorkspace(session.user) : false
  const list = users.filter((u) => u.name.toLowerCase().includes(search.toLowerCase()))
  const count = users.filter((u) => u.role === 'owner' || settings.reviewerIds.includes(u.id)).length
  return (
    <Panel title="Approval reviewers" description="Reviewers approve or send back posts from staff. They can also create and publish posts themselves.">
      {!canManage && (
        <p className="flex items-center gap-2 rounded-lg bg-sunken px-3.5 py-2.5 text-[13px] text-ink-muted">
          <LockKeyhole className="size-4" /> Only owners and managers can change who reviews posts.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input placeholder="Search team members" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <span className="text-[13px] text-ink-muted">{count} can review</span>
      </div>
      <div className="divide-y divide-line rounded-xl border border-line">
        {list.map((u) => {
          const owner = u.role === 'owner'
          const on = owner || settings.reviewerIds.includes(u.id)
          return (
            <div key={u.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={u.name} hue={u.avatarHue} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">
                  {u.name}
                  {u.id === session?.user.id && <span className="ml-1.5 text-xs font-normal text-ink-subtle">(you)</span>}
                </div>
                <div className="text-xs text-ink-subtle capitalize">{owner ? 'Owner · always reviews' : u.role}</div>
              </div>
              <Switch
                checked={on}
                disabled={owner || !canManage}
                label={`${u.name} can review`}
                onChange={(v) => save({ reviewerIds: v ? [...settings.reviewerIds, u.id] : settings.reviewerIds.filter((x) => x !== u.id) })}
              />
            </div>
          )
        })}
      </div>
      <p className="text-xs text-ink-subtle">
        Add people in{' '}
        <NavLink to="/settings/team" className="font-medium text-brand-700 hover:underline">
          Team & access
        </NavLink>
        .
      </p>
    </Panel>
  )
}
