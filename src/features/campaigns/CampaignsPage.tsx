import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCampaignActions, useCampaigns, usePosts } from '@/api/hooks'
import type { Campaign, Post } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { SearchInput, Segmented } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton } from '@/components/ui/Misc'
import { MenuItem, Popover } from '@/components/ui/Popover'
import { useConfirm } from '@/components/ui/Confirm'
import { CAMPAIGN_COLORS } from '@/components/PostCard'
import { PageHeader } from '@/components/PageHeader'
import { pluralize } from '@/lib/format'
import { CampaignModal, campaignPhase, campaignRange, type CampaignPhase } from './CampaignModal'

type When = CampaignPhase | 'all'

export function CampaignsPage() {
  const { data: campaigns, isLoading } = useCampaigns()
  const { data: posts = [] } = usePosts()
  const [when, setWhen] = useState<When>('current')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null)
  const navigate = useNavigate()

  const count = (w: When) => (campaigns ?? []).filter((c) => w === 'all' || campaignPhase(c) === w).length
  const list = (campaigns ?? [])
    .filter((c) => when === 'all' || campaignPhase(c) === when)
    .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))

  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Group posts for a promotion, a season or an event, and track them together."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            New campaign
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          value={when}
          onChange={setWhen}
          options={[
            { value: 'current', label: `Running (${count('current')})` },
            { value: 'upcoming', label: `Upcoming (${count('upcoming')})` },
            { value: 'past', label: `Past (${count('past')})` },
            { value: 'all', label: 'All' },
          ]}
        />
        <SearchInput placeholder="Find a campaign" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:ml-auto sm:w-64" />
      </div>
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="size-5" />}
            title={search ? 'No campaigns match your search' : `No ${when === 'all' ? '' : when === 'current' ? 'running' : when} campaigns`}
            description="Campaigns group posts for a promotion, a season or an event, so you can see them together."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
                New campaign
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <CampaignCard key={c.id} campaign={c} posts={posts.filter((p) => p.campaignId === c.id)} onOpen={() => navigate(`/campaigns/${c.id}`)} onEdit={() => setEditing(c)} />
          ))}
        </div>
      )}
      <CampaignModal campaign={editing} onClose={() => setEditing(null)} onSaved={(c) => editing === 'new' && navigate(`/campaigns/${c.id}`)} />
    </>
  )
}

export function campaignStats(posts: Post[]) {
  const published = posts.filter((p) => p.status === 'published').length
  const scheduled = posts.filter((p) => p.status === 'scheduled').length
  const review = posts.filter((p) => p.status === 'awaiting_approval' || p.status === 'changes_requested').length
  const pct = posts.length ? Math.round((published / posts.length) * 100) : 0
  return { published, scheduled, review, pct }
}

function CampaignCard({ campaign: c, posts, onOpen, onEdit }: { campaign: Campaign; posts: Post[]; onOpen: () => void; onEdit: () => void }) {
  const { remove } = useCampaignActions()
  const confirm = useConfirm()
  const { published, scheduled, review, pct } = campaignStats(posts)
  const color = CAMPAIGN_COLORS[c.colorIndex % CAMPAIGN_COLORS.length]
  return (
    <Card
      role="link"
      tabIndex={0}
      aria-label={`Open campaign ${c.name}`}
      onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      className="group flex cursor-pointer flex-col p-5 transition-shadow hover:shadow-pop focus-visible:ring-3 focus-visible:ring-brand-100 focus-visible:outline-none"
      onClick={onOpen}
    >
      <div className="flex items-start gap-3">
        <span className={clsx('mt-1.5 size-2.5 shrink-0 rounded-full', color)} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold group-hover:text-brand-700">{c.name}</h3>
          <p className="text-xs text-ink-muted">
            {campaignRange(c)}
            {campaignPhase(c) === 'current' && <span className="ml-1.5 font-medium text-success-600">· Running</span>}
          </p>
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <Popover
            align="end"
            trigger={({ toggle }) => (
              <button onClick={toggle} aria-label="Campaign actions" className="rounded-md p-1 text-ink-subtle hover:bg-sunken hover:text-ink">
                <MoreHorizontal className="size-4" />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem icon={<Pencil className="size-4" />} onClick={() => (close(), onEdit())}>
                  Edit details
                </MenuItem>
                <MenuItem
                  danger
                  icon={<Trash2 className="size-4" />}
                  onClick={async () => {
                    close()
                    if (await confirm({ title: `Delete “${c.name}”?`, message: 'Its posts stay in your calendar, just without a campaign.', confirmLabel: 'Delete', danger: true }))
                      remove.mutate(c.id)
                  }}
                >
                  Delete
                </MenuItem>
              </>
            )}
          </Popover>
        </div>
      </div>
      {c.description && <p className="mt-3 line-clamp-2 text-[13px] text-ink-muted">{c.description}</p>}
      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>{pluralize(posts.length, 'post')}</span>
          <span>{pct}% published</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
          <div className={clsx('h-full rounded-full', color)} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 flex gap-4 text-xs">
          <span>
            <b className="font-semibold">{published}</b> <span className="text-ink-muted">published</span>
          </span>
          <span>
            <b className="font-semibold">{scheduled}</b> <span className="text-ink-muted">scheduled</span>
          </span>
          {review > 0 && (
            <span className="text-review-700">
              <b className="font-semibold">{review}</b> in review
            </span>
          )}
        </div>
      </div>
    </Card>
  )
}
