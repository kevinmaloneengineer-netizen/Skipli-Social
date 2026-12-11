import type { CaptionRequest, PlannedPost, PostComment, Voice, WeekPlanRequest } from '../types'
import { seeded } from './seed'

/** Offline caption writer that mimics what the real AI endpoint will return. */

const OPENERS: Record<Voice, string[]> = {
  professional: ['Introducing', 'Now serving', 'We are pleased to offer'],
  friendly: ['Guess what’s cooking?', 'Hey friends!', 'You’re going to love this:'],
  casual: ['Okay, real talk:', 'Not gonna lie,', 'Just dropped:'],
  formal: ['We are delighted to present', 'It is our pleasure to announce', 'Please join us for'],
  persuasive: ['Don’t miss out:', 'This is the one you’ve been waiting for:', 'Treat yourself today:'],
  witty: ['Plot twist:', 'Breaking (noodle) news:', 'Warning: may cause cravings.'],
  inspirational: ['Good food brings people together.', 'Made with care, served with heart:', 'Every bowl tells a story:'],
}

const MIDDLES = [
  'Made fresh in our kitchen every day with ingredients we’re proud of.',
  'It’s the kind of dish regulars order every single visit.',
  'Perfect for lunch with coworkers or a cozy dinner for two.',
  'Big flavor, generous portions, and ready fast for pickup.',
  'Our team has been perfecting this one for weeks.',
]

const CLOSERS: Record<Voice, string[]> = {
  professional: ['Order online or visit us today.', 'Available now for dine-in and pickup.'],
  friendly: ['Come say hi and grab a bowl!', 'Tag someone you’d share this with 💛'],
  casual: ['You know where to find us.', 'Swing by, we saved you a seat.'],
  formal: ['We look forward to welcoming you.', 'Reservations are recommended.'],
  persuasive: ['Order now before it sells out!', 'Tap the link and treat yourself tonight.'],
  witty: ['Your stomach called. It said yes.', 'Diet starts tomorrow. Probably.'],
  inspirational: ['See you at the table.', 'Come hungry, leave happy.'],
}

const EMOJI = ['🍜', '🔥', '✨', '😋', '🥢', '💛', '🙌', '🎉']

function titleCase(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function hashtagsFrom(topic: string): string[] {
  const words = topic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !['with', 'this', 'that', 'from', 'your', 'about', 'post', 'write', 'promote', 'caption'].includes(w))
  return [...new Set(words)].slice(0, 2).map((w) => `#${w}`)
}

/** Turn an instruction ("Promote our lunch special") into a subject the caption can talk about. */
function parseTopic(topic: string): { subject: string; verbLine: string } {
  const rules: [RegExp, string][] = [
    [/^(promote|advertise|highlight|feature)\s+/i, ' is calling your name'],
    [/^(announce|launch|introduce)\s+(a\s+)?/i, ' just landed'],
    [/^invite (people|everyone|guests)? ?to\s+/i, ' is happening and you’re invited'],
    [/^(thank|thanks to)\s+/i, ', thank you for everything'],
    [/^(share|post about|tell people about)\s+/i, ', here’s what you need to know'],
  ]
  for (const [re, line] of rules) if (re.test(topic)) return { subject: topic.replace(re, ''), verbLine: line }
  return { subject: topic, verbLine: '' }
}

export function writeCaptions(req: CaptionRequest): string[] {
  const fromDraft = req.draft?.replace(/#\S+/g, '').split(/[.!?\n]/)[0]
  const topic = (req.prompt || fromDraft || 'our chef’s special').trim().replace(/[.!]+$/, '')
  const { subject, verbLine } = parseTopic(topic)
  const rand = seeded(topic + req.voice + req.length + req.emoji)
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  const emojiCount = { none: 0, minimal: 1, moderate: 2, high: 4 }[req.emoji]
  const sentences = { short: 0, medium: 1, long: 3 }[req.length]
  const limit = req.platform === 'threads' ? 500 : req.platform === 'google' ? 1500 : 2200

  return [0, 1, 2].map((variant) => {
    const opener = OPENERS[req.voice][(variant + Math.floor(rand() * 3)) % OPENERS[req.voice].length]
    const body = [`${opener} ${titleCase(subject)}${verbLine}.`]
    const pool = [...MIDDLES].sort(() => rand() - 0.5)
    for (let i = 0; i < sentences; i++) body.push(pool[i])
    body.push(pick(CLOSERS[req.voice]))
    let text = body.join(' ')
    if (emojiCount > 0) {
      const used = [...EMOJI].sort(() => rand() - 0.5).slice(0, emojiCount)
      text = `${text} ${used.join('')}`
    }
    const tags = hashtagsFrom(topic)
    if (tags.length && req.platform !== 'google') text += `\n\n${tags.join(' ')}`
    return text.slice(0, limit)
  })
}

/** Offline week plan: spreads `count` posts over 7 days at restaurant-friendly times. */
export function planWeekOffline(req: WeekPlanRequest): PlannedPost[] {
  const ideas = req.brief
    .split(/[\n;,]+|\band\b/i)
    .map((s) => s.trim().replace(/[.!]+$/, ''))
    .filter((s) => s.length > 2)
  const fallback = ['Chef’s special of the week', 'Behind the scenes in our kitchen', 'Thank-you to our regulars', 'Weekend family dinner', 'Lunch combo reminder', 'Customer favorite dish', 'Happy hour drinks']
  const count = Math.min(7, Math.max(3, req.count))
  const step = 7 / count
  const times = ['11:00', '17:30', '12:00', '18:00', '11:30', '19:00', '10:30']
  const [y, m, d] = req.startDate.split('-').map(Number)
  return Array.from({ length: count }, (_, i) => {
    // The owner's own ideas first, then everyday restaurant topics to fill the week.
    const topic = i < ideas.length ? ideas[i] : fallback[(i - ideas.length) % fallback.length]
    const day = new Date(Date.UTC(y, m - 1, d + Math.floor(i * step)))
    const [caption] = writeCaptions({ prompt: topic, voice: req.voice, length: 'medium', emoji: 'minimal' })
    return { date: day.toISOString().slice(0, 10), time: times[i % times.length], title: titleCase(topic).slice(0, 60), caption }
  })
}

/** Offline reply ideas for a comment or review. */
export function suggestRepliesOffline(c: PostComment): string[] {
  const name = c.author.split(/[\s._]/)[0]
  const q = /\?/.test(c.text)
  if (c.kind === 'review' && (c.rating ?? 5) <= 3)
    return [
      `Hi ${name}, thank you for the honest feedback, and we're sorry we missed the mark. We'd love to make it right: please reach out to us directly so we can fix it.`,
      `${name}, we're sorry your visit wasn't what it should be. We've shared this with the team, and we hope you'll give us another chance.`,
      `Thanks for letting us know, ${name}. This isn't the experience we want for anyone. Please ask for the manager on your next visit so we can look after you.`,
    ]
  if (q)
    return [
      `Hi ${name}! Great question. Send us a message or call us and we'll sort it out for you 😊`,
      `Thanks for asking, ${name}! Give us a call and we'll get you all the details.`,
      `Hey ${name}! We'll DM you the details right away 💛`,
    ]
  return [`Thank you so much, ${name}! See you again soon 💛`, `${name}, this made our day! Thanks for coming in 🙌`, `So glad you enjoyed it, ${name}! Come back anytime 😊`]
}
