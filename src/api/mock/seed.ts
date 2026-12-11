import { TZDate } from '@date-fns/tz'
import { addDays, format, setHours, setMinutes, startOfDay } from 'date-fns'
import type {
  AccessLink,
  ConnectCandidate,
  AppNotification,
  Campaign,
  CaptionTemplate,
  MediaAsset,
  MediaFolder,
  Platform,
  Post,
  PostComment,
  PostMedia,
  PostMetrics,
  PostTarget,
  Restaurant,
  Settings,
  SocialAccount,
  TemplateCategory,
  User,
} from '../types'
import { defaultOptions } from '@/domain/platforms'
import { logoArt } from './art'

/** Demo photos live in public/demo (free-licensed, see public/demo/CREDITS.md). BASE_URL keeps them working under a sub-path. */
const demoPhoto = (file: string) => `${import.meta.env.BASE_URL}demo/${file}`

export interface Db {
  version: number
  currentUserId: string
  restaurant: Restaurant
  users: User[]
  /** Missing in data saved before team access existed; the mock adds it on load. */
  accessLinks: AccessLink[]
  /** Pages/locations found by a real platform sign-in, waiting to be picked on the Connect page. */
  connectCandidates?: Omit<ConnectCandidate, 'connected'>[]
  accounts: SocialAccount[]
  posts: Post[]
  campaigns: Campaign[]
  media: MediaAsset[]
  folders: MediaFolder[]
  templates: CaptionTemplate[]
  categories: TemplateCategory[]
  comments: PostComment[]
  settings: Settings
  notifications: AppNotification[]
}

export const DB_VERSION = 4

/** Deterministic pseudo-random numbers so demo data looks the same on every reset. */
export function seeded(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function fakeMetrics(seed: string, followers: number, ageDays: number): PostMetrics {
  const r = seeded(seed)
  const grow = Math.min(1, 0.35 + ageDays / 6)
  const reach = Math.round(followers * (0.18 + r() * 0.5) * grow)
  const likes = Math.round(reach * (0.04 + r() * 0.07))
  return {
    impressions: Math.round(reach * (1.2 + r() * 0.6)),
    reach,
    likes,
    comments: Math.round(likes * (0.05 + r() * 0.15)),
    shares: Math.round(likes * (0.03 + r() * 0.12)),
    saves: Math.round(likes * (0.02 + r() * 0.1)),
    clicks: Math.round(reach * (0.01 + r() * 0.03)),
  }
}

export function createSeed(now = new Date()): Db {
  // Sample times are wall-clock times at the restaurant (Austin), wherever the seed is made.
  const local = new TZDate(+now, 'America/Chicago')
  const day = (offset: number, h: number, m = 0) =>
    new Date(+setMinutes(setHours(startOfDay(addDays(local, offset)), h), m)).toISOString()

  const restaurant: Restaurant = {
    id: 'rest_bluebird',
    name: 'Bluebird Noodle House',
    timezone: 'America/Chicago',
    website: 'https://bluebirdnoodle.example',
    orderUrl: 'https://order.bluebirdnoodle.example',
    phone: '(512) 555-0142',
    address: '1820 S Lamar Blvd, Austin, TX',
  }

  const users: User[] = [
    { id: 'u_maya', name: 'Maya Chen', role: 'owner', avatarHue: 0 },
    { id: 'u_priya', name: 'Priya Patel', role: 'manager', avatarHue: 3 },
    { id: 'u_diego', name: 'Diego Ramirez', role: 'staff', avatarHue: 1 },
    { id: 'u_sam', name: 'Sam Okafor', role: 'staff', avatarHue: 4 },
  ]

  const logo = logoArt('B', '#2f62d6')
  const accounts: SocialAccount[] = [
    { id: 'acc_fb', platform: 'facebook', name: 'Bluebird Noodle House', handle: 'bluebirdnoodlehouse', avatarUrl: logo, status: 'connected', connectedAt: day(-120, 10), followers: 4820 },
    { id: 'acc_ig', platform: 'instagram', name: 'bluebirdnoodles', handle: 'bluebirdnoodles', avatarUrl: logo, status: 'connected', connectedAt: day(-120, 10), followers: 7310 },
    { id: 'acc_th', platform: 'threads', name: 'bluebirdnoodles', handle: 'bluebirdnoodles', avatarUrl: logo, status: 'expired', connectedAt: day(-90, 9), followers: 1260 },
    { id: 'acc_tt', platform: 'tiktok', name: 'bluebirdnoodles', handle: 'bluebirdnoodles', avatarUrl: logo, status: 'connected', connectedAt: day(-60, 15), followers: 3105, publicPostingAllowed: false },
    { id: 'acc_gb', platform: 'google', name: 'Bluebird Noodle House – South Lamar', handle: 'South Lamar', avatarUrl: logo, status: 'connected', connectedAt: day(-200, 11), followers: 0 },
  ]

  const folders: MediaFolder[] = [
    { id: 'fold_dishes', name: 'Signature dishes' },
    { id: 'fold_drinks', name: 'Drinks & desserts' },
    { id: 'fold_space', name: 'Team & dining room' },
  ]

  const art: [string, string | null, string[]][] = [
    ['pho-tai-bowl.jpg', 'fold_dishes', ['pho', 'bestseller']],
    ['spicy-garlic-noodles.jpg', 'fold_dishes', ['noodles', 'spicy']],
    ['crispy-spring-rolls.jpg', 'fold_dishes', ['appetizer']],
    ['banh-mi-lunch.jpg', 'fold_dishes', ['lunch']],
    ['shrimp-fried-rice.jpg', 'fold_dishes', ['rice']],
    ['thai-iced-tea.jpg', 'fold_drinks', ['drinks']],
    ['mango-sticky-rice.jpg', 'fold_drinks', ['dessert']],
    ['holiday-hot-pot.jpg', 'fold_dishes', ['holiday', 'hot pot']],
    ['team-kitchen.jpg', 'fold_space', ['team']],
    ['dining-room-night.jpg', 'fold_space', ['ambience']],
    ['matcha-latte.jpg', 'fold_drinks', ['drinks']],
    ['chili-oil-dumplings.jpg', 'fold_dishes', ['spicy', 'appetizer']],
  ]
  const media: MediaAsset[] = art.map(([name, folderId, tags], i) => ({
    id: `med_${i + 1}`,
    name,
    url: demoPhoto(name),
    type: 'image',
    width: 1080,
    height: 1080,
    sizeBytes: 180_000 + i * 13_000,
    folderId,
    tags,
    archived: false,
    createdAt: day(-40 + i, 14),
  }))
  const m = (i: number): PostMedia => ({ assetId: media[i].id, url: media[i].url, type: 'image', name: media[i].name })

  const campaigns: Campaign[] = [
    { id: 'cmp_holiday', name: 'Holiday Menu 2026', description: 'Hot pot for two, gift cards and holiday hours.', colorIndex: 0, startDate: format(addDays(now, -10), 'yyyy-MM-dd'), endDate: format(addDays(now, 25), 'yyyy-MM-dd'), createdAt: day(-14, 9) },
    { id: 'cmp_lunch', name: 'Weekday Lunch Specials', description: '$12.95 lunch combos, Mon–Fri 11am–2pm.', colorIndex: 2, startDate: format(addDays(now, -30), 'yyyy-MM-dd'), endDate: format(addDays(now, 60), 'yyyy-MM-dd'), createdAt: day(-31, 9) },
    { id: 'cmp_nye', name: "New Year's Eve", description: 'Late-night noodles and countdown party.', colorIndex: 4, startDate: format(addDays(now, 14), 'yyyy-MM-dd'), endDate: format(addDays(now, 25), 'yyyy-MM-dd'), createdAt: day(-2, 16) },
  ]

  const acc = (id: string) => accounts.find((a) => a.id === id)!
  const target = (accountId: string, status: PostTarget['status'], publishedAt?: string, extra: Partial<PostTarget> = {}): PostTarget => {
    const a = acc(accountId)
    const ageDays = publishedAt ? (now.getTime() - new Date(publishedAt).getTime()) / 86400000 : 0
    return {
      accountId,
      platform: a.platform,
      caption: null,
      status,
      ...(status === 'published' && publishedAt
        ? { publishedAt, externalUrl: `https://${a.platform}.example/${a.handle}/posts/${accountId}-${publishedAt.slice(0, 10)}`, metrics: fakeMetrics(accountId + publishedAt, a.followers || 2500, ageDays) }
        : {}),
      ...extra,
    }
  }
  const opts = (platforms: Platform[]) => Object.assign({}, ...platforms.map(defaultOptions))

  let n = 0
  const post = (p: Partial<Post> & Pick<Post, 'caption' | 'targets' | 'status'>): Post => {
    n++
    const created = p.createdAt ?? day(-20, 10)
    return {
      id: `post_${n}`,
      media: [],
      options: opts(p.targets.map((t) => t.platform)),
      scheduledAt: null,
      recurrence: null,
      recurrenceParentId: null,
      campaignId: null,
      createdBy: 'u_maya',
      createdAt: created,
      updatedAt: created,
      activity: [],
      ...p,
    }
  }

  const posts: Post[] = [
    post({
      caption: 'Steaming bowls on a chilly night 🍜 Our pho tai simmers for 14 hours — come warm up.\n\n#pho #austineats #noodles',
      media: [m(0)],
      status: 'published',
      scheduledAt: day(-18, 18),
      targets: [target('acc_fb', 'published', day(-18, 18)), target('acc_ig', 'published', day(-18, 18)), target('acc_gb', 'published', day(-18, 18))],
      campaignId: null,
    }),
    post({
      caption: 'Lunch combo of the week: spicy garlic noodles + spring rolls + Thai iced tea for $12.95. Mon–Fri, 11am–2pm.',
      media: [m(1)],
      status: 'published',
      scheduledAt: day(-14, 11),
      targets: [target('acc_fb', 'published', day(-14, 11)), target('acc_ig', 'published', day(-14, 11)), target('acc_gb', 'published', day(-14, 11))],
      campaignId: 'cmp_lunch',
    }),
    post({
      caption: 'Meet Chef Ana, the hands behind every bowl 👩‍🍳 Say hi next time you stop by!',
      media: [m(8)],
      status: 'published',
      scheduledAt: day(-11, 17, 30),
      createdBy: 'u_diego',
      targets: [target('acc_fb', 'published', day(-11, 17, 30)), target('acc_ig', 'published', day(-11, 17, 30))],
      activity: [
        { id: 'ev1', type: 'submitted', userId: 'u_diego', at: day(-12, 15) },
        { id: 'ev2', type: 'approved', userId: 'u_maya', note: 'Love this one!', at: day(-12, 20) },
      ],
    }),
    post({
      caption: 'Holiday hot pot for two is back 🍲 Broth, beef, shrimp, veggies and noodles — $48. Reserve your table or order online.',
      media: [m(7)],
      status: 'published',
      scheduledAt: day(-6, 12),
      campaignId: 'cmp_holiday',
      targets: [target('acc_fb', 'published', day(-6, 12)), target('acc_ig', 'published', day(-6, 12)), target('acc_gb', 'published', day(-6, 12))],
    }),
    post({
      caption: 'Mango sticky rice, the sweetest way to end the week 🥭',
      media: [m(6)],
      status: 'failed',
      scheduledAt: day(-3, 19),
      targets: [
        target('acc_ig', 'published', day(-3, 19)),
        target('acc_th', 'failed', undefined, { error: 'Threads connection expired. Reconnect the account, then retry.' }),
      ],
    }),
    post({
      caption: 'Chili oil dumplings, made fresh every morning 🥢🔥 #dumplings #austinfood',
      media: [m(11)],
      status: 'published',
      scheduledAt: day(-1, 18),
      createdBy: 'u_sam',
      targets: [target('acc_fb', 'published', day(-1, 18)), target('acc_ig', 'published', day(-1, 18)), target('acc_tt', 'published', day(-1, 18))],
      activity: [
        { id: 'ev3', type: 'submitted', userId: 'u_sam', at: day(-2, 14) },
        { id: 'ev4', type: 'approved', userId: 'u_priya', at: day(-2, 16) },
      ],
    }),
    // Upcoming
    post({
      caption: 'Pho Friday 🍜 $2 off every large pho, all day. Dine in or order at {{order_link}}',
      media: [m(0)],
      status: 'scheduled',
      scheduledAt: day(4, 11),
      recurrence: { frequency: 'weekly', until: null },
      campaignId: null,
      targets: [target('acc_fb', 'pending'), target('acc_ig', 'pending'), target('acc_gb', 'pending')],
      options: { ...opts(['facebook', 'instagram']), google: { type: 'offer', cta: 'ORDER', ctaUrl: restaurant.orderUrl, title: 'Pho Friday: $2 off large pho', startDate: format(addDays(now, 4), 'yyyy-MM-dd'), endDate: format(addDays(now, 4), 'yyyy-MM-dd'), couponCode: '', terms: 'Dine-in and online orders.' } },
    }),
    post({
      caption: 'Gift cards are here for the holidays 🎁 Buy $50, get a $10 bonus card through Dec 31.',
      media: [m(9)],
      status: 'scheduled',
      scheduledAt: day(2, 10),
      campaignId: 'cmp_holiday',
      targets: [target('acc_fb', 'pending'), target('acc_ig', 'pending'), target('acc_gb', 'pending')],
    }),
    post({
      caption: 'Holiday hours: we close at 3pm on Dec 24 and reopen Dec 26. Happy holidays from the Bluebird family 💙',
      status: 'scheduled',
      scheduledAt: day(9, 9),
      campaignId: 'cmp_holiday',
      targets: [target('acc_fb', 'pending'), target('acc_gb', 'pending')],
      options: { ...opts(['facebook']), google: { type: 'update', cta: 'CALL', ctaUrl: '', title: '', startDate: '', endDate: '', couponCode: '', terms: '' } },
    }),
    post({
      caption: 'New on the menu: matcha latte with oat milk 🍵 Smooth, earthy and just a little sweet.',
      media: [m(10)],
      status: 'awaiting_approval',
      scheduledAt: day(1, 15),
      createdBy: 'u_diego',
      createdAt: day(-1, 14),
      updatedAt: day(-1, 14),
      targets: [target('acc_ig', 'pending'), target('acc_tt', 'pending'), target('acc_fb', 'pending')],
      activity: [{ id: 'ev5', type: 'submitted', userId: 'u_diego', at: day(-1, 14) }],
    }),
    post({
      caption: 'Behind the scenes: rolling 400 spring rolls before lunch rush 😅 Who wants one?',
      media: [m(2)],
      status: 'awaiting_approval',
      scheduledAt: null,
      createdBy: 'u_sam',
      createdAt: day(0, 9),
      updatedAt: day(0, 9),
      targets: [target('acc_ig', 'pending'), target('acc_fb', 'pending')],
      activity: [{ id: 'ev6', type: 'submitted', userId: 'u_sam', at: day(0, 9) }],
    }),
    post({
      caption: 'NYE countdown party 🎉 Late-night noodles till 1am, champagne toast at midnight.',
      media: [m(9)],
      status: 'changes_requested',
      scheduledAt: day(20, 17),
      campaignId: 'cmp_nye',
      createdBy: 'u_diego',
      createdAt: day(-2, 11),
      updatedAt: day(-1, 9),
      targets: [target('acc_fb', 'pending'), target('acc_ig', 'pending')],
      activity: [
        { id: 'ev7', type: 'submitted', userId: 'u_diego', at: day(-2, 11) },
        { id: 'ev8', type: 'changes_requested', userId: 'u_maya', note: "Let's add the reservation link and mention the $35 set menu.", at: day(-1, 9) },
      ],
    }),
    post({
      caption: 'Thai iced tea season never ends 🧋',
      media: [m(5)],
      status: 'draft',
      createdBy: 'u_maya',
      createdAt: day(-4, 16),
      updatedAt: day(-4, 16),
      targets: [target('acc_ig', 'pending')],
    }),
    post({
      caption: 'Shrimp fried rice — wok hei you can taste. Ready in 15 minutes for pickup.',
      media: [m(4)],
      status: 'draft',
      createdBy: 'u_diego',
      createdAt: day(-1, 10),
      updatedAt: day(-1, 10),
      targets: [target('acc_fb', 'pending'), target('acc_gb', 'pending')],
      campaignId: 'cmp_lunch',
    }),
  ]

  const categories: TemplateCategory[] = [
    { id: 'cat_specials', name: 'Specials & offers' },
    { id: 'cat_menu', name: 'New on the menu' },
    { id: 'cat_info', name: 'Hours & announcements' },
  ]
  const templates: CaptionTemplate[] = [
    { id: 'tpl_1', name: 'Daily special', caption: "Today's special at {{restaurant_name}}: [dish] for just $[price] 🍜\nAvailable while it lasts — order at {{order_link}}", categoryId: 'cat_specials', archived: false, createdAt: day(-30, 9), updatedAt: day(-30, 9) },
    { id: 'tpl_2', name: 'Happy hour', caption: 'Happy hour is on! 🍻 [deal] from [time] every {{weekday}}. See you soon.', categoryId: 'cat_specials', archived: false, createdAt: day(-28, 9), updatedAt: day(-20, 9) },
    { id: 'tpl_3', name: 'New dish launch', caption: 'NEW: [dish name] ✨\n[One line about what makes it special].\nAvailable starting today — dine in or order online at {{order_link}}', categoryId: 'cat_menu', archived: false, createdAt: day(-25, 9), updatedAt: day(-25, 9) },
    { id: 'tpl_4', name: 'Holiday hours', caption: 'Holiday hours 🗓️\n[Date]: [hours]\n[Date]: closed\nQuestions? Call us at {{phone}}.', categoryId: 'cat_info', archived: false, createdAt: day(-10, 9), updatedAt: day(-10, 9) },
    { id: 'tpl_5', name: 'Thank-you to regulars', caption: 'To everyone who stops by for a bowl — thank you 💙 You make {{restaurant_name}} feel like home.', categoryId: null, archived: false, createdAt: day(-8, 9), updatedAt: day(-8, 9) },
  ]

  const settings: Settings = {
    ai: { voice: 'friendly', length: 'medium', emoji: 'minimal', language: 'English' },
    defaults: {
      hashtags: '#austineats #noodles #bluebirdnoodlehouse',
      signature: '📍 1820 S Lamar Blvd · Order online at {{order_link}}',
      useHashtags: false,
      useSignature: false,
      requireApproval: true,
    },
    placeholders: [
      { id: 'ph_1', key: 'restaurant_name', label: 'Restaurant name', type: 'dynamic', value: 'restaurant.name', description: 'Always matches your Skipli profile.' },
      { id: 'ph_2', key: 'order_link', label: 'Online ordering link', type: 'dynamic', value: 'restaurant.orderUrl', description: 'Sends people straight to Skipli Online Ordering.' },
      { id: 'ph_3', key: 'phone', label: 'Phone number', type: 'dynamic', value: 'restaurant.phone', description: '' },
      { id: 'ph_4', key: 'weekday', label: 'Weekday', type: 'dynamic', value: 'date.weekday', description: 'The day the post goes live.' },
      { id: 'ph_5', key: 'wifi', label: 'Guest Wi-Fi', type: 'static', value: 'Bluebird-Guest', description: 'For dine-in posts.' },
    ],
    reviewerIds: ['u_priya'],
  }

  const comments: PostComment[] = [
    { id: 'c1', postId: 'post_1', accountId: 'acc_ig', author: 'austin.foodie', text: 'Best pho in South Austin, hands down 🙌', at: day(-17, 9), reply: { text: 'Thank you!! See you soon 💙', at: day(-17, 11) } },
    { id: 'c2', postId: 'post_1', accountId: 'acc_fb', author: 'Rachel Kim', text: 'Are you open on Sundays?', at: day(-16, 13), reply: null },
    { id: 'c3', postId: 'post_4', accountId: 'acc_ig', author: 'jordan_eats', text: 'Can we pre-order the hot pot for Christmas Eve?', at: day(-5, 18), reply: null },
    { id: 'c4', postId: 'post_6', accountId: 'acc_tt', author: 'spicyfoodlover', text: 'that chili oil looks dangerous 🔥🔥', at: day(0, 8), reply: null },
    { id: 'c5', postId: 'post_4', accountId: 'acc_fb', author: 'Tom Nguyen', text: 'Do you have vegetarian broth for the hot pot?', at: day(-2, 20), reply: null },
    { id: 'c6', postId: 'post_1', accountId: 'acc_ig', author: 'lamar.lunchclub', text: 'Took the whole office here on Friday. Everyone loved it!', at: day(-1, 12), reply: null },
    // Google reviews of the restaurant: not under a post.
    { id: 'r1', postId: null, kind: 'review', rating: 5, accountId: 'acc_gb', author: 'Linda Park', text: 'Rich broth, generous portions and the staff remembered our order from last time. Our new Sunday spot.', at: day(-1, 19), reply: null },
    { id: 'r2', postId: null, kind: 'review', rating: 2, accountId: 'acc_gb', author: 'Marcus Webb', text: 'Food was good but we waited 40 minutes for a table even with a reservation.', at: day(-3, 21), reply: null },
    { id: 'r3', postId: null, kind: 'review', rating: 4, accountId: 'acc_gb', author: 'Sofia Alvarez', text: 'Great spring rolls. Parking is tricky at lunch.', at: day(-6, 14), reply: null },
    { id: 'r4', postId: null, kind: 'review', rating: 5, accountId: 'acc_gb', author: 'Ben Carter', text: 'Best bánh mì in Austin.', at: day(-12, 13), reply: { text: 'Thank you, Ben! Come back soon for the lemongrass chicken one.', at: day(-11, 10) } },
  ]

  const notifications: AppNotification[] = [
    { id: 'n1', type: 'approval_requested', message: 'Sam Okafor sent a post for approval: "Behind the scenes: rolling 400 spring rolls…"', postId: 'post_11', accountId: null, userId: null, at: day(0, 9), read: false },
    { id: 'n2', type: 'approval_requested', message: 'Diego Ramirez sent a post for approval: "New on the menu: matcha latte…"', postId: 'post_10', accountId: null, userId: null, at: day(-1, 14), read: false },
    { id: 'n3', type: 'publish_failed', message: 'A post failed on Threads: the connection expired.', postId: 'post_5', accountId: 'acc_th', userId: null, at: day(-3, 19), read: false },
    { id: 'n4', type: 'changes_requested', message: 'Maya Chen asked for changes on "NYE countdown party…"', postId: 'post_12', accountId: null, userId: 'u_diego', at: day(-1, 9), read: false },
  ]

  return {
    version: DB_VERSION,
    currentUserId: 'u_maya',
    restaurant,
    users,
    accessLinks: [],
    accounts,
    posts,
    campaigns,
    media,
    folders,
    templates,
    categories,
    comments,
    settings,
    notifications,
  }
}
