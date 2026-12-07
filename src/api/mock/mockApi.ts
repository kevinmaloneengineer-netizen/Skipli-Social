import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns'
import { ApiError, type SocialApi } from '../client'
import type {
  ActivityEvent,
  AppNotification,
  ID,
  MediaAsset,
  NotificationType,
  Platform,
  Post,
  PostInput,
  PostQuery,
  PostTarget,
  SaveIntent,
  SocialAccount,
  User,
} from '../types'
import { PLATFORM_RULES, validateForPlatform } from '@/domain/platforms'
import { canPublishDirectly, canManageWorkspace, isReviewer } from '@/domain/permissions'
import { resolvePlaceholders } from '@/domain/placeholders'
import { nextOccurrence } from '@/domain/recurrence'
import { createSeed, DB_VERSION, fakeMetrics, seeded, type Db } from './seed'
import { writeCaptions } from './ai'
import { logoArt } from './art'

const STORAGE_KEY = 'skipli-social:db'

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
const nowIso = () => new Date().toISOString()
const clone = <T,>(v: T): T => structuredClone(v)
const wait = (ms = 140 + Math.random() * 160) => new Promise((r) => setTimeout(r, ms))

/**
 * localStorage-backed implementation of SocialApi.
 * Behaves like the future backend: enforces permissions, validates per platform,
 * runs the publishing queue (scheduled → published / failed) and sends notifications.
 */
export class MockSocialApi implements SocialApi {
  private db: Db

  constructor() {
    this.db = this.load()
  }

  // ── storage ────────────────────────────────────────────────────────────
  private load(): Db {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Db
        if (parsed.version === DB_VERSION) return parsed
      }
    } catch {
      /* fall through to a fresh seed */
    }
    const fresh = createSeed()
    this.persist(fresh)
    return fresh
  }

  private persist(db: Db = this.db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
    } catch {
      throw new ApiError('Demo storage is full. Delete some media from the Library and try again.', 'quota')
    }
  }

  /** Every call goes through here: simulated latency, queue processing, save. */
  private async run<T>(fn: () => T, mutate = false): Promise<T> {
    await wait()
    this.processQueue()
    const result = fn()
    if (mutate) this.persist()
    return clone(result)
  }

  /** Reset demo data (exposed on window for convenience). */
  reset() {
    this.db = createSeed()
    this.persist()
  }

  // ── helpers ────────────────────────────────────────────────────────────
  private get me(): User {
    return this.db.users.find((u) => u.id === this.db.currentUserId)!
  }

  private post(id: ID): Post {
    const p = this.db.posts.find((x) => x.id === id)
    if (!p) throw new ApiError('This post no longer exists.', 'not_found')
    return p
  }

  private account(id: ID): SocialAccount | undefined {
    return this.db.accounts.find((a) => a.id === id)
  }

  private event(type: ActivityEvent['type'], note?: string, userId: ID | null = this.me.id): ActivityEvent {
    return { id: uid('ev'), type, userId, note, at: nowIso() }
  }

  private notify(type: NotificationType, message: string, extra: Partial<AppNotification> = {}) {
    this.db.notifications.unshift({ id: uid('n'), type, message, postId: null, accountId: null, userId: null, at: nowIso(), read: false, ...extra })
  }

  private snippet(post: Post) {
    const s = post.caption.replace(/\s+/g, ' ').trim()
    return s.length > 42 ? `${s.slice(0, 42)}…` : s || 'Untitled post'
  }

  private assertReviewer() {
    if (!isReviewer(this.me, this.db.settings)) throw new ApiError('Only reviewers can approve posts.', 'forbidden')
  }

  /** Publish every pending/failed target of a post right now. */
  private publish(post: Post, at = new Date()) {
    let failed = 0
    post.targets = post.targets.map((t): PostTarget => {
      if (t.status === 'published') return t
      const acc = this.account(t.accountId)
      const label = PLATFORM_RULES[t.platform].label
      let error: string | undefined
      if (!acc) error = `The ${label} account was disconnected.`
      else if (acc.status === 'expired') error = `${label} connection expired. Reconnect the account, then retry.`
      else {
        const caption = t.caption ?? post.caption
        const problems = validateForPlatform(t.platform, caption, post.media, post.options)
        if (problems.length) error = problems[0]
        else if (t.platform === 'tiktok' && !acc.publicPostingAllowed && post.options.tiktok?.privacy === 'public')
          error = 'TikTok only allows private posts until Skipli’s app audit is approved. Set privacy to “Only me” or “Followers”, then retry.'
      }
      if (error) {
        failed++
        return { ...t, status: 'failed', error }
      }
      const publishedAt = at.toISOString()
      return {
        ...t,
        status: 'published',
        error: undefined,
        publishedAt,
        externalUrl: `https://${t.platform}.example/${acc!.handle}/${post.id}`,
        metrics: fakeMetrics(post.id + t.accountId, acc!.followers || 2000, 0),
      }
    })
    post.status = failed ? 'failed' : 'published'
    post.updatedAt = nowIso()
    post.activity.push(this.event(failed ? 'failed' : 'published', failed ? `${failed} of ${post.targets.length} accounts failed` : undefined, null))
    if (failed) this.notify('publish_failed', `A post failed on ${failed} account${failed > 1 ? 's' : ''}: "${this.snippet(post)}"`, { postId: post.id })
  }

  /** Resolve {{placeholders}} in what actually goes out. */
  private resolveForPublish(post: Post, at: Date): Post {
    const r = (s: string) => resolvePlaceholders(s, this.db.settings.placeholders, this.db.restaurant, at)
    return { ...post, caption: r(post.caption), targets: post.targets.map((t) => ({ ...t, caption: t.caption === null ? null : r(t.caption) })) }
  }

  /** The publishing queue: what a backend worker would do on a timer. */
  private processQueue() {
    const now = new Date()
    let changed = false
    const children: Post[] = []
    for (const post of this.db.posts) {
      while (post.status === 'scheduled' && post.scheduledAt && parseISO(post.scheduledAt) <= now) {
        changed = true
        const at = parseISO(post.scheduledAt)
        const next = post.recurrence ? nextOccurrence(at, post.recurrence) : null
        if (next) {
          // Publish a copy for this occurrence, keep the recurring post for the next one.
          const child: Post = { ...clone(this.resolveForPublish(post, at)), id: uid('post'), recurrence: null, recurrenceParentId: post.id, activity: [] }
          this.publish(child, at)
          children.push(child)
          post.scheduledAt = next.toISOString()
        } else {
          const resolved = this.resolveForPublish(post, at)
          post.caption = resolved.caption
          post.targets = resolved.targets
          this.publish(post, at)
        }
      }
      if (post.status === 'awaiting_approval' && post.scheduledAt && parseISO(post.scheduledAt) < now) {
        changed = true
        post.status = 'expired'
        post.activity.push(this.event('failed', 'Not approved before its scheduled time.', null))
      }
    }
    if (children.length) this.db.posts.push(...children)
    if (changed) this.persist()
  }

  private applyInput(post: Post, input: PostInput) {
    const targets = input.targets.map((t): PostTarget => {
      const acc = this.account(t.accountId)
      if (!acc) throw new ApiError('One of the selected accounts is no longer connected.', 'bad_request')
      return { accountId: acc.id, platform: acc.platform, caption: t.caption, status: 'pending' }
    })
    Object.assign(post, {
      caption: input.caption,
      media: input.media,
      options: input.options,
      scheduledAt: input.scheduledAt,
      recurrence: input.recurrence,
      campaignId: input.campaignId,
      targets,
      updatedAt: nowIso(),
    })
  }

  private validateForSend(post: Post) {
    if (!post.targets.length) throw new ApiError('Choose at least one account.', 'invalid')
    for (const t of post.targets) {
      const problems = validateForPlatform(t.platform, t.caption ?? post.caption, post.media, post.options)
      if (problems.length) throw new ApiError(`${PLATFORM_RULES[t.platform].label}: ${problems[0]}`, 'invalid')
    }
    if (post.scheduledAt && parseISO(post.scheduledAt) < new Date(Date.now() - 60_000))
      throw new ApiError('The scheduled time is in the past. Pick a later time or publish now.', 'invalid')
  }

  private applyIntent(post: Post, intent: SaveIntent, isNew: boolean) {
    const settings = this.db.settings
    if (intent === 'draft') {
      post.status = 'draft'
      if (!isNew) post.activity.push(this.event('edited'))
      return
    }
    this.validateForSend(post)
    if (intent === 'submit') {
      const wasChanges = post.status === 'changes_requested'
      post.status = 'awaiting_approval'
      post.activity.push(this.event('submitted', wasChanges ? 'Resubmitted with changes' : undefined))
      this.notify('approval_requested', `${this.me.name} sent a post for approval: "${this.snippet(post)}"`, { postId: post.id })
      return
    }
    if (!canPublishDirectly(this.me, settings)) throw new ApiError('Your posts need approval. Use “Submit for approval”.', 'forbidden')
    if (post.scheduledAt && parseISO(post.scheduledAt) > new Date()) {
      post.status = 'scheduled'
      if (!isNew) post.activity.push(this.event('edited'))
    } else {
      post.scheduledAt = post.scheduledAt ?? nowIso()
      const resolved = this.resolveForPublish(post, new Date())
      post.caption = resolved.caption
      post.targets = resolved.targets
      this.publish(post)
    }
  }

  // ── API ────────────────────────────────────────────────────────────────
  session: SocialApi['session'] = {
    get: () => this.run(() => ({ user: this.me, restaurant: this.db.restaurant })),
    listUsers: () => this.run(() => this.db.users),
    switchUser: (userId) =>
      this.run(() => {
        if (!this.db.users.some((u) => u.id === userId)) throw new ApiError('Unknown user')
        this.db.currentUserId = userId
        return { user: this.me, restaurant: this.db.restaurant }
      }, true),
  }

  accounts: SocialApi['accounts'] = {
    list: () => this.run(() => this.db.accounts),
    authorize: async (platform: Platform) => {
      await wait(900) // the platform's sign-in window
      return this.run(() => {
        if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can connect channels.', 'forbidden')
        return candidatesFor(platform, this.db.restaurant.name).map((c) => ({
          ...c,
          connected: this.db.accounts.some((a) => a.platform === platform && a.handle === c.handle),
        }))
      })
    },
    connect: (platform: Platform, candidateIds: ID[]) =>
      this.run(() => {
        if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can connect channels.', 'forbidden')
        if (!candidateIds.length) throw new ApiError('Pick at least one to connect.', 'invalid')
        const added: SocialAccount[] = []
        for (const c of candidatesFor(platform, this.db.restaurant.name).filter((c) => candidateIds.includes(c.id))) {
          const existing = this.db.accounts.find((a) => a.platform === platform && a.handle === c.handle)
          if (existing) {
            existing.status = 'connected'
            existing.connectedAt = nowIso()
            added.push(existing)
            continue
          }
          const acc: SocialAccount = {
            id: uid('acc'),
            platform,
            name: c.name,
            handle: c.handle,
            avatarUrl: c.avatarUrl,
            status: 'connected',
            connectedAt: nowIso(),
            followers: c.followers,
            ...(platform === 'tiktok' ? { publicPostingAllowed: false } : {}),
          }
          this.db.accounts.push(acc)
          added.push(acc)
        }
        return added
      }, true),
    reconnect: (accountId) =>
      this.run(() => {
        const acc = this.account(accountId)
        if (!acc) throw new ApiError('Account not found', 'not_found')
        acc.status = 'connected'
        acc.connectedAt = nowIso()
        this.db.notifications = this.db.notifications.filter((n) => !(n.type === 'account_expired' && n.accountId === accountId))
        return acc
      }, true),
    disconnect: (accountId) =>
      this.run(() => {
        if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can disconnect accounts.', 'forbidden')
        this.db.accounts = this.db.accounts.filter((a) => a.id !== accountId)
        // Upcoming posts lose that destination; history keeps it.
        for (const p of this.db.posts) {
          if (['draft', 'scheduled', 'awaiting_approval', 'changes_requested', 'paused'].includes(p.status))
            p.targets = p.targets.filter((t) => t.accountId !== accountId)
        }
      }, true),
  }

  posts: SocialApi['posts'] = {
    list: (q: PostQuery = {}) =>
      this.run(() => {
        const search = q.search?.toLowerCase().trim()
        return this.db.posts.filter((p) => {
          if (q.statuses?.length && !q.statuses.includes(p.status)) return false
          if (q.platforms?.length && !p.targets.some((t) => q.platforms!.includes(t.platform))) return false
          if (q.accountIds?.length && !p.targets.some((t) => q.accountIds!.includes(t.accountId))) return false
          if (q.campaignId && p.campaignId !== q.campaignId) return false
          if (q.campaignIds?.length && !q.campaignIds.includes(p.campaignId ?? '')) return false
          if (q.createdBy && p.createdBy !== q.createdBy) return false
          if (search && !p.caption.toLowerCase().includes(search)) return false
          if (q.from || q.to) {
            const at = p.scheduledAt ?? p.targets.find((t) => t.publishedAt)?.publishedAt ?? p.updatedAt
            // Recurring posts can have repeats inside any later window.
            if (q.to && at > q.to) return false
            if (q.from && at < q.from && !(p.recurrence && (p.status === 'scheduled' || p.status === 'paused'))) return false
          }
          return true
        })
      }),
    get: (id) => this.run(() => this.post(id)),
    create: (input, intent) =>
      this.run(() => {
        const post: Post = {
          id: uid('post'),
          caption: '',
          media: [],
          targets: [],
          options: {},
          status: 'draft',
          scheduledAt: null,
          recurrence: null,
          recurrenceParentId: null,
          campaignId: null,
          createdBy: this.me.id,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          activity: [],
        }
        this.applyInput(post, input)
        this.applyIntent(post, intent, true)
        this.db.posts.push(post)
        return post
      }, true),
    update: (id, input, intent) =>
      this.run(() => {
        const post = this.post(id)
        if (post.status === 'published') throw new ApiError('Published posts can’t be edited. Duplicate it instead.', 'invalid')
        const before = clone(post)
        try {
          this.applyInput(post, input)
          this.applyIntent(post, intent, false)
        } catch (e) {
          Object.assign(post, before)
          throw e
        }
        return post
      }, true),
    remove: (id) =>
      this.run(() => {
        this.db.posts = this.db.posts.filter((p) => p.id !== id)
        this.db.comments = this.db.comments.filter((c) => c.postId !== id)
      }, true),
    duplicate: (id) =>
      this.run(() => {
        const src = this.post(id)
        const copy: Post = {
          ...clone(src),
          id: uid('post'),
          status: 'draft',
          scheduledAt: null,
          recurrenceParentId: null,
          createdBy: this.me.id,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          activity: [],
          targets: src.targets
            .filter((t) => this.account(t.accountId))
            .map((t) => ({ accountId: t.accountId, platform: t.platform, caption: t.caption, status: 'pending' })),
        }
        this.db.posts.push(copy)
        return copy
      }, true),
    approve: (id, note) =>
      this.run(() => {
        this.assertReviewer()
        const post = this.post(id)
        if (post.status !== 'awaiting_approval') throw new ApiError('This post is not waiting for approval.', 'invalid')
        post.activity.push(this.event('approved', note))
        this.notify('approved', `${this.me.name} approved "${this.snippet(post)}"`, { postId: post.id, userId: post.createdBy })
        if (post.scheduledAt && parseISO(post.scheduledAt) > new Date()) post.status = 'scheduled'
        else {
          post.scheduledAt = nowIso()
          const resolved = this.resolveForPublish(post, new Date())
          post.caption = resolved.caption
          post.targets = resolved.targets
          this.publish(post)
        }
        return post
      }, true),
    requestChanges: (id, note) =>
      this.run(() => {
        this.assertReviewer()
        if (!note.trim()) throw new ApiError('Tell your teammate what to change.', 'invalid')
        const post = this.post(id)
        post.status = 'changes_requested'
        post.activity.push(this.event('changes_requested', note.trim()))
        this.notify('changes_requested', `${this.me.name} asked for changes on "${this.snippet(post)}"`, { postId: post.id, userId: post.createdBy })
        return post
      }, true),
    retry: (id) =>
      this.run(() => {
        const post = this.post(id)
        if (post.status !== 'failed') throw new ApiError('Only failed posts can be retried.', 'invalid')
        this.publish(post)
        return post
      }, true),
    setPaused: (id, paused) =>
      this.run(() => {
        const post = this.post(id)
        if (paused && post.status !== 'scheduled') throw new ApiError('Only scheduled posts can be paused.', 'invalid')
        if (!paused && post.status !== 'paused') throw new ApiError('This post is not paused.', 'invalid')
        if (!paused && post.scheduledAt && parseISO(post.scheduledAt) < new Date()) {
          // Paused past its slot: move recurring posts to their next slot, others need a new time.
          if (post.recurrence) {
            let next: Date | null = parseISO(post.scheduledAt)
            while (next && next < new Date()) next = nextOccurrence(next, post.recurrence)
            if (!next) throw new ApiError('This recurring post has no upcoming dates left.', 'invalid')
            post.scheduledAt = next.toISOString()
          } else throw new ApiError('Its scheduled time has passed. Edit the post to pick a new time.', 'invalid')
        }
        post.status = paused ? 'paused' : 'scheduled'
        post.updatedAt = nowIso()
        return post
      }, true),
    cancel: (id) =>
      this.run(() => {
        const post = this.post(id)
        post.status = 'cancelled'
        post.updatedAt = nowIso()
        return post
      }, true),
  }

  campaigns: SocialApi['campaigns'] = {
    list: () => this.run(() => [...this.db.campaigns].sort((a, b) => a.startDate.localeCompare(b.startDate))),
    create: (input) =>
      this.run(() => {
        if (!input.name.trim()) throw new ApiError('Give the campaign a name.', 'invalid')
        const c = { ...input, id: uid('cmp'), createdAt: nowIso() }
        this.db.campaigns.push(c)
        return c
      }, true),
    update: (id, input) =>
      this.run(() => {
        const c = this.db.campaigns.find((x) => x.id === id)
        if (!c) throw new ApiError('Campaign not found', 'not_found')
        Object.assign(c, input)
        return c
      }, true),
    remove: (id) =>
      this.run(() => {
        this.db.campaigns = this.db.campaigns.filter((c) => c.id !== id)
        for (const p of this.db.posts) if (p.campaignId === id) p.campaignId = null
      }, true),
  }

  media: SocialApi['media'] = {
    list: (q = {}) =>
      this.run(() => {
        const s = q.search?.toLowerCase().trim()
        return this.db.media
          .filter((m) => m.archived === (q.archived ?? false))
          .filter((m) => q.folderId === undefined || q.folderId === null || m.folderId === q.folderId)
          .filter((m) => !q.tag || m.tags.includes(q.tag))
          .filter((m) => !q.type || m.type === q.type)
          .filter((m) => !s || m.name.toLowerCase().includes(s) || m.tags.some((t) => t.includes(s)))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      }),
    upload: async (file, folderId) => {
      const asset = await readAsset(file)
      return this.run(() => {
        const m: MediaAsset = { ...asset, id: uid('med'), folderId, tags: [], archived: false, createdAt: nowIso() }
        this.db.media.push(m)
        try {
          this.persist()
        } catch (e) {
          this.db.media.pop()
          throw e
        }
        return m
      })
    },
    update: (id, patch) =>
      this.run(() => {
        const m = this.db.media.find((x) => x.id === id)
        if (!m) throw new ApiError('File not found', 'not_found')
        Object.assign(m, patch)
        return m
      }, true),
    remove: (id) =>
      this.run(() => {
        this.db.media = this.db.media.filter((m) => m.id !== id)
      }, true),
    listFolders: () => this.run(() => this.db.folders),
    saveFolder: ({ id, name }) =>
      this.run(() => {
        if (!name.trim()) throw new ApiError('Folder name can’t be empty.', 'invalid')
        if (id) {
          const f = this.db.folders.find((x) => x.id === id)!
          f.name = name.trim()
          return f
        }
        const f = { id: uid('fold'), name: name.trim() }
        this.db.folders.push(f)
        return f
      }, true),
    removeFolder: (id) =>
      this.run(() => {
        this.db.folders = this.db.folders.filter((f) => f.id !== id)
        for (const m of this.db.media) if (m.folderId === id) m.folderId = null
      }, true),
    listTags: () => this.run(() => [...new Set(this.db.media.filter((m) => !m.archived).flatMap((m) => m.tags))].sort()),
  }

  templates: SocialApi['templates'] = {
    list: (q = {}) =>
      this.run(() => {
        const s = q.search?.toLowerCase().trim()
        return this.db.templates
          .filter((t) => t.archived === (q.archived ?? false))
          .filter((t) => !q.categoryId || t.categoryId === q.categoryId)
          .filter((t) => !s || t.name.toLowerCase().includes(s) || t.caption.toLowerCase().includes(s))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      }),
    save: ({ id, name, caption, categoryId }) =>
      this.run(() => {
        if (!name.trim()) throw new ApiError('Give the template a name.', 'invalid')
        if (!caption.trim()) throw new ApiError('The caption can’t be empty.', 'invalid')
        if (id) {
          const t = this.db.templates.find((x) => x.id === id)!
          Object.assign(t, { name: name.trim(), caption, categoryId, updatedAt: nowIso() })
          return t
        }
        const t = { id: uid('tpl'), name: name.trim(), caption, categoryId, archived: false, createdAt: nowIso(), updatedAt: nowIso() }
        this.db.templates.push(t)
        return t
      }, true),
    setArchived: (id, archived) =>
      this.run(() => {
        const t = this.db.templates.find((x) => x.id === id)!
        t.archived = archived
        return t
      }, true),
    remove: (id) =>
      this.run(() => {
        this.db.templates = this.db.templates.filter((t) => t.id !== id)
      }, true),
    listCategories: () => this.run(() => this.db.categories),
    saveCategory: ({ id, name }) =>
      this.run(() => {
        if (!name.trim()) throw new ApiError('Category name can’t be empty.', 'invalid')
        if (id) {
          const c = this.db.categories.find((x) => x.id === id)!
          c.name = name.trim()
          return c
        }
        const c = { id: uid('cat'), name: name.trim() }
        this.db.categories.push(c)
        return c
      }, true),
    removeCategory: (id) =>
      this.run(() => {
        this.db.categories = this.db.categories.filter((c) => c.id !== id)
        for (const t of this.db.templates) if (t.categoryId === id) t.categoryId = null
      }, true),
  }

  comments: SocialApi['comments'] = {
    list: (postId) => this.run(() => this.db.comments.filter((c) => c.postId === postId).sort((a, b) => a.at.localeCompare(b.at))),
    reply: (commentId, text) =>
      this.run(() => {
        const c = this.db.comments.find((x) => x.id === commentId)
        if (!c) throw new ApiError('Comment not found', 'not_found')
        if (!text.trim()) throw new ApiError('Write a reply first.', 'invalid')
        c.reply = { text: text.trim(), at: nowIso() }
        return c
      }, true),
  }

  insights: SocialApi['insights'] = {
    account: (accountId, rangeDays) =>
      this.run(() => {
        const acc = this.account(accountId)
        if (!acc) throw new ApiError('Account not found', 'not_found')
        const rand = seeded(accountId + rangeDays)
        const base = acc.followers || 1800
        const today = startOfDay(new Date())
        const posts = this.db.posts.filter((p) => p.targets.some((t) => t.accountId === accountId && t.status === 'published'))
        const series = Array.from({ length: rangeDays }, (_, i) => {
          const date = addDays(today, i - rangeDays + 1)
          const postBoost = posts.some((p) => p.targets.some((t) => t.accountId === accountId && t.publishedAt && differenceInCalendarDays(parseISO(t.publishedAt), date) === 0)) ? 1.8 : 1
          const weekend = [5, 6].includes(date.getDay()) ? 1.25 : 1
          const reach = Math.round(base * (0.04 + rand() * 0.05) * postBoost * weekend)
          return {
            date: format(date, 'yyyy-MM-dd'),
            reach,
            engagement: Math.round(reach * (0.05 + rand() * 0.05)),
            followers: Math.round(base - (rangeDays - i) * base * 0.0009 * (0.5 + rand())),
          }
        })
        const sum = (k: 'reach' | 'engagement') => series.reduce((a, p) => a + p[k], 0)
        const first = series[0]?.followers ?? base
        const inRange = posts.filter((p) => p.targets.some((t) => t.accountId === accountId && t.publishedAt && parseISO(t.publishedAt) >= addDays(today, -rangeDays)))
        return {
          accountId,
          rangeDays,
          followers: base,
          followersDelta: base - first,
          reach: sum('reach'),
          reachDelta: Math.round((rand() - 0.3) * 30),
          engagement: sum('engagement'),
          engagementDelta: Math.round((rand() - 0.35) * 40),
          postsPublished: inRange.length,
          series,
        }
      }),
  }

  settings: SocialApi['settings'] = {
    get: () => this.run(() => this.db.settings),
    update: (patch) =>
      this.run(() => {
        if (patch.reviewerIds && !canManageWorkspace(this.me))
          throw new ApiError('Only owners and managers can change reviewer access.', 'forbidden')
        if (patch.placeholders) {
          const keys = patch.placeholders.map((p) => p.key)
          if (keys.some((k) => !/^[a-z0-9_.-]+$/i.test(k))) throw new ApiError('Keys can use letters, numbers, dots, dashes and underscores.', 'invalid')
          if (new Set(keys).size !== keys.length) throw new ApiError('Each placeholder needs a unique key.', 'invalid')
        }
        this.db.settings = { ...this.db.settings, ...patch }
        return this.db.settings
      }, true),
  }

  notifications: SocialApi['notifications'] = {
    list: () =>
      this.run(() => {
        const me = this.me
        const reviewer = isReviewer(me, this.db.settings)
        const expired = this.db.accounts.filter((a) => a.status === 'expired')
        for (const a of expired) {
          if (!this.db.notifications.some((n) => n.type === 'account_expired' && n.accountId === a.id))
            this.notify('account_expired', `${PLATFORM_RULES[a.platform].label} (${a.name}) needs to be reconnected.`, { accountId: a.id, at: a.connectedAt })
        }
        return this.db.notifications
          .filter((n) => n.userId === me.id || (n.userId === null && (n.type !== 'approval_requested' || reviewer)))
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 50)
      }, true),
    markRead: (id) =>
      this.run(() => {
        const n = this.db.notifications.find((x) => x.id === id)
        if (n) n.read = true
      }, true),
    markAllRead: () =>
      this.run(() => {
        for (const n of this.db.notifications) n.read = true
      }, true),
  }

  ai: SocialApi['ai'] = {
    generateCaptions: async (req) => {
      await wait(700)
      return writeCaptions(req)
    },
  }
}

/** What the mock "finds" after signing in with each platform. */
function candidatesFor(platform: Platform, restaurant: string) {
  const logo = logoArt('B', '#2f62d6')
  const list: Record<Platform, { name: string; handle: string; followers: number }[]> = {
    facebook: [
      { name: restaurant, handle: 'bluebirdnoodlehouse', followers: 4820 },
      { name: 'Bluebird Catering', handle: 'bluebirdcatering', followers: 640 },
    ],
    instagram: [
      { name: 'bluebirdnoodles', handle: 'bluebirdnoodles', followers: 7310 },
      { name: 'bluebird.desserts', handle: 'bluebird.desserts', followers: 980 },
    ],
    threads: [{ name: 'bluebirdnoodles', handle: 'bluebirdnoodles', followers: 1260 }],
    tiktok: [{ name: 'bluebirdnoodles', handle: 'bluebirdnoodles', followers: 3105 }],
    google: [
      { name: `${restaurant} – South Lamar`, handle: 'South Lamar', followers: 0 },
      { name: `${restaurant} – Downtown`, handle: 'Downtown', followers: 0 },
    ],
  }
  return list[platform].map((c) => ({ ...c, id: `${platform}:${c.handle}`, platform, avatarUrl: logo }))
}

// ── file reading (demo only: real backend uploads to storage) ────────────
const MAX_VIDEO_BYTES = 4 * 1024 * 1024

async function readAsset(file: File): Promise<Pick<MediaAsset, 'name' | 'url' | 'type' | 'width' | 'height' | 'sizeBytes'>> {
  if (file.type.startsWith('image/')) {
    const url = await downscaleImage(file, 1440)
    const img = await loadImage(url)
    return { name: file.name, url, type: 'image', width: img.naturalWidth, height: img.naturalHeight, sizeBytes: Math.round(url.length * 0.75) }
  }
  if (file.type.startsWith('video/')) {
    if (file.size > MAX_VIDEO_BYTES) throw new ApiError('In this demo, videos must be under 4 MB.', 'too_large')
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.onerror = () => reject(new ApiError('Could not read this file.'))
      r.readAsDataURL(file)
    })
    return { name: file.name, url, type: 'video', width: 1080, height: 1920, sizeBytes: file.size }
  }
  throw new ApiError('Upload a photo (JPG, PNG, WebP) or a video (MP4, MOV).', 'unsupported')
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new ApiError('This image could not be opened.'))
    img.src = src
  })
}

async function downscaleImage(file: File, max: number): Promise<string> {
  const src = URL.createObjectURL(file)
  try {
    const img = await loadImage(src)
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(src)
  }
}
