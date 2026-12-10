import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCampaigns, usePostActions, usePosts, useSession, useSettings, useUsers } from '@/api/hooks'
import { canChangePost } from '@/domain/permissions'
import type { Post, PostStatus } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { SearchInput } from '@/components/ui/Field'
import { Card, EmptyState, Skeleton, Tabs } from '@/components/ui/Misc'
import { useConfirm } from '@/components/ui/Confirm'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { PostRow } from '@/components/PostCard'
import { PageHeader } from '@/components/PageHeader'
import { countFilters, EMPTY_FILTERS, PostFilterBar, type PostFilterValue } from '@/components/PostFilterBar'
import { postDate } from '@/domain/recurrence'
import { formatWhen, timeAgo } from '@/lib/format'

type View = 'all' | 'drafts' | 'scheduled' | 'published' | 'problems'

const VIEWS: Record<View, { label: string; statuses?: PostStatus[]; empty: string }> = {
  all: { label: 'All', empty: 'No posts yet' },
  drafts: { label: 'Drafts', statuses: ['draft'], empty: 'No drafts. Save a post as a draft to finish it later.' },
  scheduled: { label: 'Scheduled', statuses: ['scheduled', 'paused'], empty: 'Nothing scheduled. Plan a few posts ahead and Skipli publishes them on time.' },
  published: { label: 'Published', statuses: ['published'], empty: 'Nothing published yet.' },
  problems: { label: 'Needs attention', statuses: ['failed', 'expired', 'cancelled'], empty: 'No failed or expired posts. All good.' },
}

/** Sort: upcoming first by date ascending, history by date descending, drafts by last edit. */
function sortFor(view: View, posts: Post[]): Post[] {
  const list = [...posts]
  if (view === 'drafts') return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (view === 'scheduled') return list.sort((a, b) => postDate(a).getTime() - postDate(b).getTime())
  return list.sort((a, b) => postDate(b).getTime() - postDate(a).getTime())
}

export function PostsPage() {
  const [params, setParams] = useSearchParams()
  const view = ((params.get('view') as View) in VIEWS ? params.get('view') : 'all') as View
  const [filters, setFilters] = useState<PostFilterValue>(EMPTY_FILTERS)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const { data: users = [] } = useUsers()
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const canChange = (p: Post) => !!session && !!settings && canChangePost(session.user, settings, p)
  const { data: campaigns = [] } = useCampaigns()
  const { data: all = [] } = usePosts()
  const { data: posts, isLoading } = usePosts({
    statuses: filters.statuses.length ? filters.statuses : VIEWS[view].statuses,
    accountIds: filters.accountIds.length ? filters.accountIds : undefined,
    campaignIds: filters.campaignIds.length ? filters.campaignIds : undefined,
    search: search.trim() || undefined,
  })
  const list = useMemo(() => sortFor(view, posts ?? []), [view, posts])
  const count = (v: View) => (VIEWS[v].statuses ? all.filter((p) => VIEWS[v].statuses!.includes(p.status)).length : all.length)
  const filtered = countFilters(filters) > 0 || !!search.trim()

  return (
    <>
      <PageHeader
        title="Posts"
        description="Every post across your channels: drafts, upcoming and published."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
            New post
          </Button>
        }
      />
      <Tabs
        value={view}
        onChange={(v) => setParams(v === 'all' ? {} : { view: v })}
        tabs={(Object.keys(VIEWS) as View[]).map((v) => ({ value: v, label: VIEWS[v].label, count: v === 'all' ? undefined : count(v) }))}
        className="mb-4"
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <PostFilterBar value={filters} onChange={setFilters} showStatus={view === 'all'} />
        <SearchInput placeholder="Search captions" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:ml-auto sm:w-64" />
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="size-5" />}
            title={filtered ? 'No posts match' : VIEWS[view].label === 'All' ? 'No posts yet' : `No ${VIEWS[view].label.toLowerCase()} posts`}
            description={filtered ? 'Try another search or remove a filter.' : VIEWS[view].empty}
            action={
              !filtered && (
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/posts/new')}>
                  New post
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {list.map((p) => (
            <PostRow
              key={p.id}
              post={p}
              author={users.find((u) => u.id === p.createdBy)}
              campaign={campaigns.find((c) => c.id === p.campaignId)}
              time={p.status === 'draft' ? `Edited ${timeAgo(p.updatedAt)}` : p.scheduledAt ? formatWhen(p.scheduledAt) : 'No date'}
              onOpen={() => navigate(p.status === 'draft' && canChange(p) ? `/posts/${p.id}/edit` : `/posts/${p.id}`)}
              trailing={p.status === 'draft' && canChange(p) ? <DraftActions post={p} /> : undefined}
            />
          ))}
        </div>
      )}
    </>
  )
}

function DraftActions({ post }: { post: Post }) {
  const navigate = useNavigate()
  const { remove } = usePostActions()
  const confirm = useConfirm()
  const toast = useToast()
  return (
    <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={() => navigate(`/posts/${post.id}/edit`)}>
        Continue
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label="Delete draft"
        className="px-2"
        onClick={async () => {
          if (await confirm({ title: 'Delete this draft?', confirmLabel: 'Delete', danger: true })) remove.mutate(post.id, { onSuccess: () => toast.success('Draft deleted'), onError: (e) => toast.error(errorMessage(e)) })
        }}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  )
}
