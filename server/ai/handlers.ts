/**
 * The two AI routes. The server owns the prompts and the tool list, so the
 * browser can't turn the keys into a general-purpose AI proxy.
 */
import { AGENT_TOOLS, type AiContext, type AiMessage, type CaptionsBody, type CaptionsResult, type ChatBody, type ChatResult } from '../../src/api/ai-protocol'
import { complete } from './providers'

const VOICE: Record<string, string> = {
  friendly: 'warm and friendly, like a host greeting regulars',
  casual: 'casual and relaxed',
  professional: 'polished and professional',
  witty: 'witty and playful, with light humor',
  persuasive: 'persuasive, giving people a clear reason to come in or order now',
  inspirational: 'uplifting and heartfelt',
  formal: 'formal and refined',
}
const LENGTH: Record<string, string> = { short: '1–2 short sentences', medium: '3–4 sentences', long: '5–7 sentences' }
const EMOJI: Record<string, string> = { none: 'no emoji at all', minimal: 'at most 1 emoji', moderate: '2–3 emoji', high: '4–6 emoji' }
const PLATFORM: Record<string, string> = {
  facebook: 'a Facebook Page post',
  instagram: 'an Instagram feed post (hashtags welcome, max 2,200 characters)',
  threads: 'a Threads post (max 500 characters, conversational, 0–1 hashtags)',
  tiktok: 'a TikTok video caption (short, punchy, 3–5 hashtags)',
  google: 'a Google Business Profile update (informative, no hashtags, max 1,500 characters)',
}

function restaurantLines(c: AiContext) {
  const r = c.restaurant
  return [`Restaurant: ${r.name}`, r.address && `Address: ${r.address}`, r.phone && `Phone: ${r.phone}`, r.orderUrl && `Online ordering: ${r.orderUrl}`, r.website && `Website: ${r.website}`]
    .filter(Boolean)
    .join('\n')
}

export async function captions(body: CaptionsBody): Promise<CaptionsResult> {
  const { request: q, context } = body
  const system = [
    'You write social media captions for a US restaurant. Write in American English.',
    restaurantLines(context),
    '',
    'Rules:',
    `- Tone: ${VOICE[q.voice] ?? q.voice}.`,
    `- Length: ${LENGTH[q.length] ?? q.length}, plus hashtags if they fit the platform.`,
    `- Emoji: ${EMOJI[q.emoji] ?? q.emoji}.`,
    `- Format for ${q.platform ? PLATFORM[q.platform] : 'Facebook and Instagram'}.`,
    '- Only state facts the user gave you or that are listed above. Never invent prices, dates, discounts or menu items.',
    '- Plain text: no Markdown, no quotation marks around the caption.',
    '- Write 3 clearly different options (different opening and angle).',
    'Reply with JSON only, in this shape: {"captions": ["...", "...", "..."]}',
  ].join('\n')
  const ask = q.draft?.trim()
    ? `Rewrite and improve this caption${q.prompt ? `, focusing on: ${q.prompt}` : ''}:\n\n${q.draft}`
    : `Write captions about: ${q.prompt || 'today’s special'}`

  const out = await complete({ system, messages: [{ role: 'user', text: ask }], json: true, label: 'captions' })
  let list: unknown
  try {
    list = JSON.parse(out.text.slice(out.text.indexOf('{'), out.text.lastIndexOf('}') + 1)).captions
  } catch {
    list = null
  }
  const clean = Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim()) : []
  if (!clean.length) throw new Error('The AI reply could not be read. Please try again.')
  return { captions: clean.slice(0, 3), provider: out.provider }
}

export async function chat(body: ChatBody): Promise<ChatResult> {
  const { context } = body
  const system = [
    'You are Skipli AI, the assistant inside Skipli Social. US restaurant owners and their staff use the app to write posts and publish them to Facebook, Instagram, Threads, TikTok and Google Business Profile, with an approval step for staff posts.',
    restaurantLines(context),
    `You are talking with ${context.user.name} (${context.user.role}). It is now ${context.now} (${context.restaurant.timezone}).`,
    '',
    'How to answer:',
    '- Be brief and friendly: a few short sentences or a short list. Plain text only, no Markdown (no **, #, tables). Start list lines with "• ".',
    '- For anything about this restaurant’s posts, schedule, approvals, channels or results, call a tool first. Never make up posts, numbers or dates.',
    '- When asked for a caption or post idea, write it directly in the reply. Only state facts the user gave or that tools returned; never invent prices or deals.',
    '- When the user asks to create, save or start a draft or post, call create_draft with the complete caption, then say it was saved.',
    '- You cannot publish, schedule, approve, reject or delete posts. Say where in the app to do it (Approvals, Calendar, Posts, Channels).',
    '- The app turns tool results into buttons, so never paste links, URLs or IDs.',
    '- Reply in the language the user writes in.',
  ].join('\n')

  const out = await complete({ system, messages: trim(body.messages), tools: AGENT_TOOLS, label: 'chat' })
  return { message: { text: out.text, toolCalls: out.toolCalls.length ? out.toolCalls : undefined }, provider: out.provider }
}

/** Keeps requests small: the last ~30 messages, never starting on a tool result. */
function trim(messages: AiMessage[]) {
  let list = messages.slice(-30)
  while (list.length && list[0].role !== 'user') list = list.slice(1)
  return list
}
