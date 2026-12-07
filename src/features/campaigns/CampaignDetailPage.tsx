import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCampaignActions, useCampaigns, usePosts } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { Card, EmptyState, PageLoader } from '@/components/ui/Misc'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { CAMPAIGN_COLORS, PostRow } from '@/components/PostCard'
import { PageHeader } from '@/components/PageHeader'
import { postDate } from '@/domain/recurrence'
import { formatWhen } from '@/lib/format'
import { CampaignModal, campaignPhase, campaignRange } from './CampaignModal'
import { campaignStats } from './CampaignsPage'

export function CampaignDetailPage() {
  const { campaignId } = useParams()
  const { data: campaigns, isLoading } = useCampaigns()
  const { data: posts = [] } = usePosts({ campaignId })
  const { remove } = useCampaignActions()
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()
  const confirm = useConfirm()
  const toast = useToast()
  const campaign = campaigns?.find((c) => c.id === campaignId)
  const sorted = useMemo(() => [...posts].sort((a, b) => postDate(a).getTime() - postDate(b).getTime()), [posts])

  if (isLoading) return <PageLoader />
  if (!campaign)
    return (
      <>
        <PageHeader crumbs={[{ label: 'Campaigns', to: '/campaigns' }, { label: 'Not found' }]} title="Campaign not found" />
        <Card>
          <EmptyState icon={<FolderKanban className="size-5" />} title="This campaign doesn’t exist anymore" action={<Button onClick={() => navigate('/campaigns')}>Back to campaigns</Button>} />
        </Card>
      </>
    )

  const stats = campaignStats(posts)
  const phase = campaignPhase(campaign)
  const del = async () => {
    if (await confirm({ title: `Delete “${campaign.name}”?`, message: 'Its posts stay in your calendar, just without a campaign.', confirmLabel: 'Delete', danger: true }))
      remove.mutate(campaign.id, { onSuccess: () => (toast.success('Campaign deleted'), navigate('/campaigns')) })
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Campaigns', to: '/campaigns' }, { label: campaign.name }]}
        title={
          <span className="flex items-center gap-2.5">
            <span className={clsx('size-3 rounded-full', CAMPAIGN_COLORS[campaign.colorIndex % CAMPAIGN_COLORS.length])} />
            {campaign.name}
          </span>
        }
        description={
          <>
            {campaignRange(campaign)}
            {phase === 'current' && <span className="ml-1.5 font-medium text-success-600">· Running</span>}
            {phase === 'upcoming' && <span className="ml-1.5">· Upcoming</span>}
            {phase === 'past' && <span className="ml-1.5">· Ended</span>}
          </>
        }
        actions={
          <>
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={del}>
              Delete
            </Button>
            <Button icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Edit details
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate(`/posts/new?campaign=${campaign.id}`)}>
              Add post
            </Button>
          </>
        }
      />
      {campaign.description && <p className="-mt-2 mb-6 max-w-2xl text-sm text-ink-muted">{campaign.description}</p>}

      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {[
          ['Posts', posts.length],
          ['Published', stats.published],
          ['Scheduled', stats.scheduled],
          ['In review', stats.review],
        ].map(([label, v]) => (
          <div key={label} className="bg-surface px-4 py-3">
            <div className="text-xs text-ink-subtle">{label}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      <h2 className="mb-3 text-[15px] font-semibold">Posts in this campaign</h2>
      {sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="size-5" />}
            title="No posts yet"
            description="Add a post here, or pick this campaign when creating one."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate(`/posts/new?campaign=${campaign.id}`)}>
                Add post
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {sorted.map((p) => (
            <PostRow key={p.id} post={p} time={p.scheduledAt ? formatWhen(p.scheduledAt) : 'No date'} onOpen={() => navigate(`/posts/${p.id}`)} />
          ))}
        </div>
      )}
      <CampaignModal campaign={editing ? campaign : null} onClose={() => setEditing(false)} />
    </>
  )
}
