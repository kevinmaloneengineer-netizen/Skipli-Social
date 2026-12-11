import { TZDate } from '@date-fns/tz'
import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns'
import { ApiError, type SocialApi } from '../client'
import type {
  AccessLink,
  ConnectCandidate,
  ActivityEvent,
  AppNotification,
  ChatMessage,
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
import { defaultOptions, PLATFORM_RULES, validateForPlatform } from '@/domain/platforms'
import { canChangePost, canPublishDirectly, canManageWorkspace, isReviewer } from '@/domain/permissions'
import { resolvePlaceholders } from '@/domain/placeholders'
import { nextOccurrence } from '@/domain/recurrence'
import { zoned } from '@/lib/zone'
import { createSeed, DB_VERSION, fakeMetrics, seeded, type Db } from './seed'
import { postTitle } from '@/domain/posts'
import { planWeekOffline, suggestRepliesOffline, writeCaptions } from './ai'
import { logoArt } from './art'
import { readAsset } from '../files'

const STORAGE_KEY = 'skipli-social:db'

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
const nowIso = () => new Date().toISOString()
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
const randomCode = (n: number) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => ALPHABET[x % ALPHABET.length]).join('')
const randomPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000).padStart(5, '0')
/** Wrong-PIN attempts per link (memory only, shared by all instances): 5 tries, then a 10-minute pause. */
const pinFailures = new Map<string, { count: number; until: number }>()
const clone = <T,>(v: T): T => structuredClone(v)
const wait = (ms = 140 + Math.random() * 160) => new Promise((r) => setTimeout(r, ms))

/** Where the data lives: localStorage in the browser demo, Firestore on the server (server/data). */
export interface DbStore {
  load(): Db | null
  save(db: Db): void
}

const localStore: DbStore = {
  load: () => {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Db) : null
  },
  save: (db) => localStorage.setItem(STORAGE_KEY, JSON.stringify(db)),
}

/**
 * localStorage-backed implementation of SocialApi.
 * Behaves like the future backend: enforces permissions, validates per platform,
 * runs the publishing queue (scheduled → published / failed) and sends notifications.
 */
export class MockSocialApi implements SocialApi {
  private db: Db

  /** Pages/locations found by a real platform sign-in (see api/live/liveGoogle.ts), so connect() can add them. */
  rememberCandidates(list: Omit<ConnectCandidate, 'connected'>[]): Promise<void> {
    if (!Array.isArray(list)) return Promise.reject(new ApiError('Invalid list.', 'invalid'))
    return this.run(() => {
      if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can connect channels.', 'forbidden')
      list = list.filter((c) => c && c.platform in PLATFORM_RULES && typeof c.id === "string" && typeof c.name === "string" && c.id.startsWith(`${c.platform}:`)).slice(0, 100)
      this.db.connectCandidates = [...(this.db.connectCandidates ?? []).filter((c) => !list.some((n) => n.id === c.id)), ...list]
    }, true)
  }

  private markConnected(platform: Platform, list: Omit<ConnectCandidate, 'connected'>[]): ConnectCandidate[] {
    return list.map((c) => ({ ...c, connected: this.db.accounts.some((a) => a.platform === platform && a.handle === c.handle) }))
  }

  constructor(
    private readonly store: DbStore = localStore,
    /** Fake network delay; off on the server. */
    private readonly latency = true,
  ) {
    this.db = this.load()
  }

  // ── storage ────────────────────────────────────────────────────────────
  private load(): Db {
    try {
      const parsed = this.store.load()
      if (parsed?.version === DB_VERSION) {
        parsed.accessLinks ??= []
        return parsed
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
      this.store.save(db)
    } catch {
      throw new ApiError('Demo storage is full. Delete some media from the Library and try again.', 'quota')
    }
  }

  /** Every call goes through here: simulated latency, queue processing, save. */
  private async run<T>(fn: () => T, mutate = false): Promise<T> {
    if (this.latency) await wait()
    const due = this.processQueue()
    const result = fn()
    if (mutate || due) this.persist()
    return clone(result)
  }

  /** Server: act as the signed-in member for this request. */
  actAs(userId: ID) {
    if (!this.db.users.some((u) => u.id === userId)) throw new ApiError('Your access was removed. Ask the owner for a new link.', 'unauthenticated')
    this.db.currentUserId = userId
  }

  /** Server worker: publish whatever is due. True if anything changed. */
  publishDue() {
    const due = this.processQueue()
    if (due) this.persist()
    return due
  }

  /** Server: the access link a session was made from, if it still works. */
  activeLink(linkId: ID) {
    return this.db.accessLinks.find((l) => l.id === linkId) ?? null
  }

  linkIdFor(code: string) {
    return this.db.accessLinks.find((l) => l.code === code)?.id ?? null
  }

  /** Server: a member's link (bootstrap makes the owner's first one). */
  makeLinkFor(userId: ID) {
    const link = this.newLink(userId)
    this.persist()
    return clone(link)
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

  /** A post the signed-in member may change (staff whose posts need approval: only their own). */
  private ownPost(id: ID): Post {
    const p = this.post(id)
    if (!canChangePost(this.me, this.db.settings, p)) throw new ApiError('Only the person who wrote this post or a reviewer can change it.', 'forbidden')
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
      const publishedAt = new Date(+at).toISOString()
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

  /** A time as the restaurant's clock shows it (repeats, placeholders and day buckets follow its zone, not the server's). */
  private local(t: string | number | Date): Date {
    const ms = typeof t === 'string' ? Date.parse(t) : +t
    try {
      return new TZDate(ms, this.db.restaurant.timezone)
    } catch {
      return new Date(ms)
    }
  }

  /** Resolve {{placeholders}} in what actually goes out. */
  private resolveForPublish(post: Post, at: Date): Post {
    const r = (s: string) => resolvePlaceholders(s, this.db.settings.placeholders, this.db.restaurant, at)
    return { ...post, caption: r(post.caption), targets: post.targets.map((t) => ({ ...t, caption: t.caption === null ? null : r(t.caption) })) }
  }

  /** The publishing queue: what a backend worker would do on a timer. */
  private processQueue(): boolean {
    const now = new Date()
    let changed = false
    const children: Post[] = []
    for (const post of this.db.posts) {
      while (post.status === 'scheduled' && post.scheduledAt && parseISO(post.scheduledAt) <= now) {
        changed = true
        const at = this.local(post.scheduledAt)
        const next = post.recurrence ? nextOccurrence(at, post.recurrence) : null
        if (next) {
          // Publish a copy for this occurrence, keep the recurring post for the next one.
          const child: Post = { ...clone(this.resolveForPublish(post, at)), id: uid('post'), recurrence: null, recurrenceParentId: post.id, activity: [] }
          this.publish(child, at)
          children.push(child)
          post.scheduledAt = new Date(+next).toISOString()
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
    return changed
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

  private requireManager() {
    if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can manage team access.', 'forbidden')
  }

  /** Checks the signed-in user may change this member's access. */
  private member(userId: ID): User {
    this.requireManager()
    const u = this.db.users.find((x) => x.id === userId)
    if (!u) throw new ApiError('This team member no longer exists.', 'not_found')
    if (u.role === 'owner') throw new ApiError('The owner signs in with their own Skipli account.', 'forbidden')
    if (u.role === 'manager' && this.me.role !== 'owner') throw new ApiError('Only the owner can change a manager’s access.', 'forbidden')
    if (u.id === this.me.id) throw new ApiError('You can’t change your own access.', 'forbidden')
    return u
  }

  /** One active link per member: a new one replaces the old. */
  private newLink(userId: ID): AccessLink {
    const link: AccessLink = { id: uid('al'), userId, code: randomCode(20), pin: randomPin(), createdBy: this.me.id, createdAt: nowIso(), lastUsedAt: null }
    this.db.accessLinks = [...this.db.accessLinks.filter((l) => l.userId !== userId), link]
    return link
  }

  /** Saves a file that was already read (browser) or stored (server: Firebase Storage). */
  addMedia(asset: Pick<MediaAsset, 'name' | 'url' | 'type' | 'width' | 'height' | 'sizeBytes'>, folderId: ID | null) {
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
  }

  // ── API ────────────────────────────────────────────────────────────────
  access: SocialApi['access'] = {
    list: () =>
      this.run(() => {
        this.requireManager()
        return this.db.accessLinks
      }),
    create: ({ name, role }) =>
      this.run(() => {
        this.requireManager()
        const clean = name.trim().replace(/\s+/g, ' ')
        if (!clean) throw new ApiError('Enter their name.', 'invalid')
        if (role === 'manager' && this.me.role !== 'owner') throw new ApiError('Only the owner can add managers.', 'forbidden')
        if (this.db.users.some((u) => u.name.toLowerCase() === clean.toLowerCase()))
          throw new ApiError(`${clean} is already on the team. Use “New link” on their row instead.`, 'conflict')
        const user: User = { id: uid('u'), name: clean, role, avatarHue: this.db.users.length % 6 }
        this.db.users.push(user)
        return { user, link: this.newLink(user.id) }
      }, true),
    renew: (userId) => this.run(() => this.newLink(this.member(userId).id), true),
    revoke: (userId) =>
      this.run(() => {
        this.member(userId)
        this.db.accessLinks = this.db.accessLinks.filter((l) => l.userId !== userId)
      }, true),
    lookup: (code) =>
      this.run(() => {
        const { user } = this.linkFor(code)
        return { restaurantName: this.db.restaurant.name, userName: user.name, role: user.role }
      }),
    redeem: (code, pin) =>
      this.run(() => {
        const { link, user } = this.linkFor(code)
        const f = pinFailures.get(code)
        if (f && f.until > Date.now()) throw new ApiError('Too many wrong PINs. Try again in 10 minutes or ask the owner for a new one.', 'locked')
        if (pin.trim() !== link.pin) {
          // A finished pause starts the count again.
          const count = (f && !f.until ? f.count : 0) + 1
          pinFailures.set(code, count >= 5 ? { count: 0, until: Date.now() + 10 * 60_000 } : { count, until: 0 })
          throw new ApiError(count >= 5 ? 'Too many wrong PINs. Try again in 10 minutes or ask the owner for a new one.' : `That PIN isn’t right. ${5 - count} ${5 - count === 1 ? 'try' : 'tries'} left.`, 'wrong_pin')
        }
        pinFailures.delete(code)
        link.lastUsedAt = nowIso()
        this.db.currentUserId = user.id
        return { user, restaurant: this.db.restaurant }
      }, true),
  }

  private linkFor(code: string) {
    const link = this.db.accessLinks.find((l) => l.code === code)
    const user = link && this.db.users.find((u) => u.id === link.userId)
    if (!link || !user) throw new ApiError('This access link is no longer active. Ask the owner for a new one.', 'not_found')
    return { link, user }
  }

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
      if (this.latency) await wait(900) // the platform's sign-in window
      return this.run(() => {
        if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can connect channels.', 'forbidden')
        return { candidates: this.markConnected(platform, candidatesFor(platform, this.db.restaurant.name)) }
      })
    },
    connect: (platform: Platform, candidateIds: ID[]) =>
      this.run(() => {
        if (!canManageWorkspace(this.me)) throw new ApiError('Only owners and managers can connect channels.', 'forbidden')
        if (!candidateIds.length) throw new ApiError('Pick at least one to connect.', 'invalid')
        const added: SocialAccount[] = []
        for (const c of [...candidatesFor(platform, this.db.restaurant.name), ...(this.db.connectCandidates ?? [])].filter((c) => c.platform === platform && candidateIds.includes(c.id))) {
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
        if (input.source) post.source = { app: input.source.app === 'content' ? 'content' : 'ai_plan', title: String(input.source.title ?? '').slice(0, 120), ...(input.source.runId ? { runId: String(input.source.runId).slice(0, 80) } : {}) }
        this.applyIntent(post, intent, true)
        this.db.posts.push(post)
        return post
      }, true),
    update: (id, input, intent) =>
      this.run(() => {
        const post = this.ownPost(id)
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
        this.ownPost(id)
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
        if (post.status !== 'awaiting_approval') throw new ApiError('This post is not waiting for approval.', 'invalid')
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
        const post = this.ownPost(id)
        if (paused && post.status !== 'scheduled') throw new ApiError('Only scheduled posts can be paused.', 'invalid')
        if (!paused && post.status !== 'paused') throw new ApiError('This post is not paused.', 'invalid')
        if (!paused && post.scheduledAt && parseISO(post.scheduledAt) < new Date()) {
          // Paused past its slot: move recurring posts to their next slot, others need a new time.
          if (post.recurrence) {
            let next: Date | null = this.local(post.scheduledAt)
            while (next && next < new Date()) next = nextOccurrence(next, post.recurrence)
            if (!next) throw new ApiError('This recurring post has no upcoming dates left.', 'invalid')
            post.scheduledAt = new Date(+next).toISOString()
          } else throw new ApiError('Its scheduled time has passed. Edit the post to pick a new time.', 'invalid')
        }
        post.status = paused ? 'paused' : 'scheduled'
        post.updatedAt = nowIso()
        return post
      }, true),
    cancel: (id) =>
      this.run(() => {
        const post = this.ownPost(id)
        if (!['scheduled', 'paused', 'awaiting_approval'].includes(post.status)) throw new ApiError('Only posts that haven’t gone out yet can be cancelled.', 'invalid')
        post.status = 'cancelled'
        post.updatedAt = nowIso()
        return post
      }, true),
    reschedule: (id, scheduledAt) =>
      this.run(() => {
        const post = this.ownPost(id)
        if (!['draft', 'scheduled', 'paused', 'awaiting_approval', 'changes_requested'].includes(post.status))
          throw new ApiError('Only posts that haven’t gone out yet can be moved.', 'invalid')
        const at = parseISO(scheduledAt)
        if (Number.isNaN(+at)) throw new ApiError('Pick a valid date and time.', 'invalid')
        if (at < new Date()) throw new ApiError('That time has already passed. Pick a later day.', 'invalid')
        post.scheduledAt = at.toISOString()
        // A scheduled post moved by someone who needs approval goes back to the reviewers.
        if (post.status === 'scheduled' && !canPublishDirectly(this.me, this.db.settings)) {
          post.status = 'awaiting_approval'
          post.activity.push(this.event('submitted', 'Moved to a new time'))
          this.notify('approval_requested', `${this.me.name} moved a post to a new time: "${this.snippet(post)}"`, { postId: post.id })
        } else post.activity.push(this.event('edited', 'Moved to a new time'))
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
    upload: async (file, folderId) => this.addMedia(await readAsset(file), folderId),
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
    inbox: () => this.run(() => [...this.db.comments].sort((a, b) => b.at.localeCompare(a.at))),
    reply: (commentId, text) =>
      this.run(() => {
        const c = this.db.comments.find((x) => x.id === commentId)
        if (!c) throw new ApiError('Comment not found', 'not_found')
        if (!text.trim()) throw new ApiError('Write a reply first.', 'invalid')
        if (text.trim().length > 4000) throw new ApiError('Replies can be up to 4,000 characters.', 'invalid')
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
        const today = startOfDay(this.local(Date.now()))
        const posts = this.db.posts.filter((p) => p.targets.some((t) => t.accountId === accountId && t.status === 'published'))
        const series = Array.from({ length: rangeDays }, (_, i) => {
          const date = addDays(today, i - rangeDays + 1)
          const postBoost = posts.some((p) => p.targets.some((t) => t.accountId === accountId && t.publishedAt && differenceInCalendarDays(this.local(t.publishedAt), date) === 0)) ? 1.8 : 1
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
        if (patch.defaults && patch.defaults.requireApproval !== this.db.settings.defaults.requireApproval && !canManageWorkspace(this.me))
          throw new ApiError('Only owners and managers can change whether posts need approval.', 'forbidden')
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
    chat: async (history) => {
      await wait(500 + Math.random() * 500)
      const text = history.at(-1)?.text ?? ''
      // The one action the demo agent can take for real: save a draft post.
      if (/\b(create|make|save|start|add)\b.*\bdraft\b/i.test(text)) return this.agentDraft(text)
      return answerChat(text, this.db)
    },
    planWeek: async (req) => {
      await wait(900)
      return planWeekOffline(req)
    },
    suggestReplies: async ({ commentId }) => {
      await wait(600)
      const c = this.db.comments.find((x) => x.id === commentId)
      if (!c) throw new ApiError('Comment not found', 'not_found')
      return suggestRepliesOffline(c)
    },
  }

  private async agentDraft(text: string): Promise<ChatMessage> {
    const topic = text.replace(/^.*?\bdraft\b(\s+post)?(\s+(for|about|on))?\s*/i, '').replace(/[.!?]+$/, '').trim() || 'our chef’s special'
    const [caption] = writeCaptions({ prompt: topic, voice: 'friendly', length: 'medium', emoji: 'minimal' })
    const accounts = this.db.accounts.filter((a) => a.status === 'connected' && (a.platform === 'facebook' || a.platform === 'instagram'))
    const post = await this.posts.create(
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
      role: 'assistant',
      text: `Done. I saved a draft for ${accounts.map((a) => PLATFORM_RULES[a.platform].label).join(' and ')}:\n\n${caption}\n\nAdd a photo and it’s ready to send for approval.`,
      links: [
        { label: 'Open draft', to: `/posts/${post.id}` },
        { label: 'Edit draft', to: `/posts/${post.id}/edit` },
      ],
    }
  }
}

/**
 * Demo assistant: answers a few common questions from the workspace data.
 * The real backend replaces this with a language model that can see the same data.
 */
function answerChat(input: string, db: Db): ChatMessage {
  const q = input.toLowerCase()
  const has = (...words: string[]) => words.some((w) => q.includes(w))
  const title = (p: Post) => postTitle(p, 60)
  const reply = (text: string, links?: ChatMessage['links']): ChatMessage => ({ role: 'assistant', text, links })

  if (has('caption', 'write', 'post about', 'draft')) {
    const topic = input.replace(/^(please\s+)?(write|draft|make)( me)?( a)?( caption| post)?( for| about)?\s*/i, '').trim()
    const [caption] = writeCaptions({ prompt: topic || 'our chef’s special', voice: 'friendly', length: 'medium', emoji: 'minimal' })
    return reply(`Here’s a caption you could use:\n\n${caption}\n\nWant it shorter, funnier or in another voice? Just ask, or open it in a new post.`, [
      { label: 'Use in a new post', to: `/posts/new?caption=${encodeURIComponent(caption)}` },
    ])
  }
  if (has('approv', 'review', 'waiting', 'pending')) {
    const waiting = db.posts.filter((p) => p.status === 'awaiting_approval')
    const changes = db.posts.filter((p) => p.status === 'changes_requested')
    if (!waiting.length && !changes.length) return reply('Nothing is waiting for approval right now. 🎉')
    const lines = waiting.slice(0, 3).map((p) => `• ${title(p)}`)
    return reply(
      `${waiting.length} post${waiting.length === 1 ? ' is' : 's are'} waiting for approval${lines.length ? `:\n${lines.join('\n')}` : '.'}` +
        (changes.length ? `\n\n${changes.length} more ${changes.length === 1 ? 'needs' : 'need'} changes before they can go out.` : ''),
      [{ label: 'Open Approvals', to: '/approvals' }],
    )
  }
  if (has('fail', 'error', 'problem', 'wrong')) {
    const failed = db.posts.filter((p) => p.status === 'failed')
    if (!failed.length) return reply('No failed posts. Everything went out as planned.')
    return reply(
      `${failed.length} post${failed.length === 1 ? '' : 's'} failed to publish:\n${failed.map((p) => `• ${title(p)}`).join('\n')}\n\nThe usual cause is an expired channel connection. Reconnect it, then publish again.`,
      [
        { label: 'See problems', to: '/posts?view=problems' },
        { label: 'Channels', to: '/channels' },
      ],
    )
  }
  if (has('channel', 'connect', 'account', 'disconnect', 'expired')) {
    const expired = db.accounts.filter((a) => a.status === 'expired')
    const ok = db.accounts.filter((a) => a.status === 'connected')
    return reply(
      `${ok.length} channel${ok.length === 1 ? ' is' : 's are'} connected.` +
        (expired.length ? ` ${expired.map((a) => `${PLATFORM_RULES[a.platform].label} (${a.name})`).join(', ')} needs reconnecting, so posts there will fail until you do.` : ' All good.'),
      [{ label: expired.length ? 'Reconnect' : 'Open Channels', to: '/channels' }],
    )
  }
  if (has('schedule', 'upcoming', 'this week', 'next', 'calendar', 'plan')) {
    const now = Date.now()
    const next = db.posts
      .filter((p) => p.scheduledAt && new Date(p.scheduledAt).getTime() > now && ['scheduled', 'awaiting_approval'].includes(p.status))
      .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))
      .slice(0, 4)
    if (!next.length) return reply('Nothing is scheduled yet. A good rhythm for a restaurant is 3–4 posts a week.', [{ label: 'Plan a post', to: '/posts/new' }])
    return reply(`Coming up next:\n${next.map((p) => `• ${format(zoned(p.scheduledAt!), 'EEE, MMM d · h:mm a')}: ${title(p)}`).join('\n')}`, [
      { label: 'Open calendar', to: '/calendar' },
    ])
  }
  if (has('idea', 'what should', 'suggest', 'inspire')) {
    const campaign = db.campaigns.find((c) => new Date(c.endDate) >= startOfDay(new Date()))
    return reply(
      ['A few ideas for this week:', '• Behind the scenes: your kitchen at 6am while the broth starts', '• A regular’s favorite order, with their permission', '• A “one day only” special to give people a reason to come in today']
        .concat(campaign ? [`• Something for your “${campaign.name}” campaign: ${campaign.description}`] : [])
        .join('\n'),
      [{ label: 'Write a post', to: '/posts/new' }],
    )
  }
  if (has('hello', 'hi', 'hey')) return reply(`Hi! I’m the Skipli assistant for ${db.restaurant.name}. Ask me to write a caption, or what’s waiting for approval.`)
  return reply(
    'I can help with things like:\n• Writing a caption (“write a post about our new matcha latte”)\n• Saving a draft for you (“create a draft about Pho Friday”)\n• What’s waiting for approval\n• What’s scheduled this week\n• Failed posts and channel problems\n• Ideas for what to post',
  )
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
