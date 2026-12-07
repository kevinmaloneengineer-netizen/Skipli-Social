import type { Platform, PlatformOptions, PostMedia } from '@/api/types'

export interface PlatformRules {
  label: string
  captionLimit: number
  hashtagLimit: number | null
  maxMedia: number
  requiresMedia: boolean
  supportsVideo: boolean
  /** Platforms can't mix photos and videos in one post. */
  allowsMixedMedia: boolean
  note: string
}

export const PLATFORMS: Platform[] = ['facebook', 'instagram', 'threads', 'tiktok', 'google']

export const PLATFORM_RULES: Record<Platform, PlatformRules> = {
  facebook: {
    label: 'Facebook',
    captionLimit: 63206,
    hashtagLimit: null,
    maxMedia: 10,
    requiresMedia: false,
    supportsVideo: true,
    allowsMixedMedia: false,
    note: 'Publishes to your Facebook Page.',
  },
  instagram: {
    label: 'Instagram',
    captionLimit: 2200,
    hashtagLimit: 30,
    maxMedia: 10,
    requiresMedia: true,
    supportsVideo: true,
    allowsMixedMedia: true,
    note: 'Needs at least one photo or video.',
  },
  threads: {
    label: 'Threads',
    captionLimit: 500,
    hashtagLimit: 1,
    maxMedia: 10,
    requiresMedia: false,
    supportsVideo: true,
    allowsMixedMedia: true,
    note: 'Up to 500 characters and one topic tag.',
  },
  tiktok: {
    label: 'TikTok',
    captionLimit: 2200,
    hashtagLimit: null,
    maxMedia: 35,
    requiresMedia: true,
    supportsVideo: true,
    allowsMixedMedia: false,
    note: 'Needs a video or photos. Public posting requires an audited app.',
  },
  google: {
    label: 'Google Business',
    captionLimit: 1500,
    hashtagLimit: null,
    maxMedia: 1,
    requiresMedia: false,
    supportsVideo: false,
    allowsMixedMedia: false,
    note: 'Shows on your Google Business Profile. One photo, no video.',
  },
}

export function defaultOptions(platform: Platform): PlatformOptions {
  switch (platform) {
    case 'facebook':
      return { facebook: { format: 'post' } }
    case 'instagram':
      return { instagram: { format: 'feed', firstComment: '' } }
    case 'threads':
      return { threads: { replyControl: 'everyone' } }
    case 'tiktok':
      return { tiktok: { privacy: 'public', allowComments: true, allowDuet: false, allowStitch: false } }
    case 'google':
      return {
        google: { type: 'update', cta: 'ORDER', ctaUrl: '', title: '', startDate: '', endDate: '', couponCode: '', terms: '' },
      }
  }
}

export function countHashtags(text: string): number {
  return (text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length
}

export interface Issue {
  platform: Platform | null
  accountId: string | null
  message: string
}

/** Validate what will be sent to one platform. Used by the composer and by the API. */
export function validateForPlatform(
  platform: Platform,
  caption: string,
  media: PostMedia[],
  options: PlatformOptions,
): string[] {
  const rules = PLATFORM_RULES[platform]
  const problems: string[] = []
  const text = caption.trim()

  if (!text && media.length === 0) problems.push('Add a caption or media.')
  if (caption.length > rules.captionLimit)
    problems.push(`Caption is ${caption.length - rules.captionLimit} characters over the ${rules.captionLimit.toLocaleString()} limit.`)
  if (rules.hashtagLimit !== null && countHashtags(caption) > rules.hashtagLimit)
    problems.push(`Use at most ${rules.hashtagLimit} hashtag${rules.hashtagLimit === 1 ? '' : 's'}.`)
  if (rules.requiresMedia && media.length === 0) problems.push('Add at least one photo or video.')
  if (media.length > rules.maxMedia) problems.push(`Use at most ${rules.maxMedia} media file${rules.maxMedia === 1 ? '' : 's'}.`)
  if (!rules.supportsVideo && media.some((m) => m.type === 'video')) problems.push('Videos are not supported.')
  if (!rules.allowsMixedMedia && new Set(media.map((m) => m.type)).size > 1) problems.push("Can't mix photos and videos.")
  if (platform === 'tiktok' && media.filter((m) => m.type === 'video').length > 1) problems.push('Use one video per post.')

  if (platform === 'google') {
    const g = options.google
    if (g && g.type !== 'update' && !g.title.trim()) problems.push(`Add a title for the ${g.type}.`)
    if (g && g.type !== 'update' && (!g.startDate || !g.endDate)) problems.push(`Add start and end dates for the ${g.type}.`)
    if (g && g.cta !== 'NONE' && g.cta !== 'CALL' && !g.ctaUrl.trim()) problems.push('Add a link for the button.')
  }
  if (platform === 'instagram' && options.instagram?.format === 'reel' && !media.some((m) => m.type === 'video'))
    problems.push('Reels need a video.')
  if (platform === 'facebook' && options.facebook?.format === 'reel' && !media.some((m) => m.type === 'video'))
    problems.push('Reels need a video.')

  return problems
}

export const GOOGLE_CTA_LABELS: Record<string, string> = {
  ORDER: 'Order online',
  BOOK: 'Book',
  LEARN_MORE: 'Learn more',
  CALL: 'Call now',
  SIGN_UP: 'Sign up',
  NONE: 'No button',
}
