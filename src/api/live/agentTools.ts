import { addDays, format, subDays } from 'date-fns'
import type { AgentToolName } from '../ai-protocol'
import type { SocialApi } from '../client'
import type { ChatMessage, Platform, Post, PostStatus } from '../types'
import { defaultOptions, PLATFORM_RULES } from '@/domain/platforms'
import { postTitle } from '@/domain/posts'
import { zoned } from '@/lib/zone'

/**
 * Runs the tools the AI asks for, against the app's own data layer, so the
 * same code works with the mock today and the real backend later.
 * Each tool returns data for the model plus optional buttons for the chat.
 */
export interface ToolOutcome {
  result: unknown
  links?: NonNullable<ChatMessage['links']>
}

type Args = Record<string, unknown>
const num = (v: unknown, fallback: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback)
/** In the restaurant's time zone, like the rest of the app. */
const when = (iso: string | null) => (iso ? format(zoned(iso), 'EEE, MMM d, h:mm a') : null)
const STATUS_LINK: Partial<Record<PostStatus, { label: string; to: string }>> = {
  awaiting_approval: { label: 'Open Approvals', to: '/approvals' },
  changes_requested: { label: 'Posts that need changes', to: '/approvals?view=changes_requested' },
  failed: { label: 'See problems', to: '/posts?view=problems' },
  draft: { label: 'Open drafts', to: '/posts?view=drafts' },
  scheduled: { label: 'Open calendar', to: '/calendar' },
  published: { label: 'Published posts', to: '/posts?view=published' },
}

export async function runAgentTool(api: SocialApi, name: AgentToolName | string, args: Args): Promise<ToolOutcome> {
  switch (name) {
    case 'list_posts': {
      const status = typeof args.status === 'string' ? (args.status as PostStatus) : undefined
      const search = typeof args.search === 'string' && args.search.trim() ? args.search.trim() : undefined
      const [posts, users] = await Promise.all([api.posts.list({ statuses: status ? [status] : undefined, search }), api.session.listUsers()])
      const limit = num(args.limit, 10, 1, 25)
      const byId = new Map(users.map((u) => [u.id, u.name]))
      const sorted = [...posts].sort((a, b) => (b.scheduledAt ?? b.updatedAt).localeCompare(a.scheduledAt ?? a.updatedAt))
      const link = status ? STATUS_LINK[status] : { label: 'Open Posts', to: '/posts' }
      return {
        result: { total: posts.length, posts: sorted.slice(0, limit).map((p) => summary(p, byId.get(p.createdBy))) },
        links: [...(posts.length === 1 ? [{ label: 'Open post', to: `/posts/${posts[0].id}` }] : []), ...(link ? [link] : [])],
      }
    }
    case 'get_schedule': {
      const days = num(args.days, 7, 1, 31)
      const now = new Date()
      const posts = await api.posts.list({ from: now.toISOString(), to: addDays(now, days).toISOString(), statuses: ['scheduled', 'awaiting_approval'] })
      const upcoming = posts.filter((p) => p.scheduledAt).sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))
      return { result: { days, count: upcoming.length, posts: upcoming.slice(0, 15).map((p) => summary(p)) }, links: [{ label: 'Open calendar', to: '/calendar' }] }
    }
    case 'list_channels': {
      const accounts = await api.accounts.list()
      const expired = accounts.filter((a) => a.status !== 'connected')
      return {
        result: accounts.map((a) => ({ platform: PLATFORM_RULES[a.platform].label, name: a.name, status: a.status === 'connected' ? 'connected' : 'needs reconnecting' })),
        links: [{ label: expired.length ? 'Reconnect channels' : 'Open Channels', to: '/channels' }],
      }
    }
    case 'get_post_results': {
      const days = num(args.days, 30, 1, 365)
      const posts = await api.posts.list({ from: subDays(new Date(), days).toISOString(), statuses: ['published'] })
      const rows = posts
        .map((p) => {
          const t = { reach: 0, likes: 0, comments: 0, shares: 0, clicks: 0 }
          for (const target of p.targets) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += target.metrics?.[k] ?? 0
          return { title: postTitle(p, 60), publishedAt: when(p.targets.find((t) => t.publishedAt)?.publishedAt ?? p.scheduledAt ?? p.updatedAt), platforms: platforms(p), ...t }
        })
        .sort((a, b) => b.reach + b.likes * 10 - (a.reach + a.likes * 10))
      return { result: { days, publishedPosts: rows.length, posts: rows.slice(0, 10) }, links: [{ label: 'Open Insights', to: '/insights' }] }
    }
    case 'create_draft': {
      const caption = typeof args.caption === 'string' ? args.caption.trim() : ''
      if (!caption) return { result: { error: 'caption is required' } }
      const wanted = Array.isArray(args.platforms) ? (args.platforms.filter((p) => typeof p === 'string') as Platform[]) : []
      const accounts = (await api.accounts.list()).filter((a) => a.status === 'connected' && (wanted.length ? wanted.includes(a.platform) : ['facebook', 'instagram'].includes(a.platform)))
      const post = await api.posts.create(
        {
          caption,
          media: [],
          targets: accounts.map((a) => ({ accountId: a.id, caption: null })),
          options: Object.assign({}, ...accounts.map((a) => defaultOptions(a.platform))),
          scheduledAt: null,
          recurrence: null,
          campaignId: null,
        },
        'draft',
      )
      return {
        result: { saved: true, platforms: accounts.map((a) => PLATFORM_RULES[a.platform].label), note: 'Saved as a draft. It still needs a photo or video before it can be published.' },
        links: [
          { label: 'Open draft', to: `/posts/${post.id}` },
          { label: 'Edit draft', to: `/posts/${post.id}/edit` },
        ],
      }
    }
    default:
      return { result: { error: `Unknown tool ${name}` } }
  }
}

const platforms = (p: Post) => [...new Set(p.targets.map((t) => PLATFORM_RULES[t.platform].label))]

function summary(p: Post, author?: string) {
  return {
    title: postTitle(p, 80),
    status: p.status.replace('_', ' '),
    when: when(p.scheduledAt),
    platforms: platforms(p),
    ...(author ? { createdBy: author } : {}),
    ...(p.status === 'failed' ? { error: p.targets.find((t) => t.error)?.error } : {}),
  }
}
