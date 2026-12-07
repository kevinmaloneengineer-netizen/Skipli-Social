import { useState } from 'react'
import clsx from 'clsx'
import { ChevronDown, Info } from 'lucide-react'
import type { GoogleCta, Platform, PlatformOptions, SocialAccount } from '@/api/types'
import { Checkbox, Field, Input, Segmented, Select, Textarea } from '@/components/ui/Field'
import { PlatformIcon } from '@/components/PlatformIcon'
import { GOOGLE_CTA_LABELS, PLATFORM_RULES, defaultOptions } from '@/domain/platforms'

/** Per-platform extras: only shown for platforms that are selected. */
export function PlatformSettings({
  platforms,
  accounts,
  options,
  onChange,
  orderUrl,
}: {
  platforms: Platform[]
  accounts: SocialAccount[]
  options: PlatformOptions
  onChange: (o: PlatformOptions) => void
  orderUrl: string
}) {
  if (!platforms.length) return null
  const opt = <P extends Platform>(p: P) => (options[p] ?? defaultOptions(p)[p])!
  const set = <P extends Platform>(p: P, patch: Partial<NonNullable<PlatformOptions[P]>>) => onChange({ ...options, [p]: { ...opt(p), ...patch } })
  const tiktokLimited = accounts.some((a) => a.platform === 'tiktok' && a.publicPostingAllowed === false)

  return (
    <div className="divide-y divide-line rounded-xl border border-line">
      {platforms.includes('google') && (
        <Panel platform="google" summary={`${opt('google').type[0].toUpperCase()}${opt('google').type.slice(1)} · ${GOOGLE_CTA_LABELS[opt('google').cta]}`} defaultOpen>
          <Field label="Post type">
            <Segmented
              value={opt('google').type}
              onChange={(type) => set('google', { type })}
              options={[
                { value: 'update', label: 'Update' },
                { value: 'offer', label: 'Offer' },
                { value: 'event', label: 'Event' },
              ]}
            />
          </Field>
          {opt('google').type !== 'update' && (
            <>
              <Field label={opt('google').type === 'offer' ? 'Offer title' : 'Event title'}>
                <Input value={opt('google').title} maxLength={58} onChange={(e) => set('google', { title: e.target.value })} placeholder={opt('google').type === 'offer' ? 'e.g. $2 off large pho' : 'e.g. Live jazz night'} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts">
                  <Input type="date" value={opt('google').startDate} onChange={(e) => set('google', { startDate: e.target.value })} />
                </Field>
                <Field label="Ends">
                  <Input type="date" value={opt('google').endDate} min={opt('google').startDate} onChange={(e) => set('google', { endDate: e.target.value })} />
                </Field>
              </div>
            </>
          )}
          {opt('google').type === 'offer' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Coupon code" optional>
                <Input value={opt('google').couponCode} onChange={(e) => set('google', { couponCode: e.target.value.toUpperCase() })} placeholder="PHOFRIDAY" />
              </Field>
              <Field label="Terms" optional>
                <Input value={opt('google').terms} onChange={(e) => set('google', { terms: e.target.value })} placeholder="Dine-in only" />
              </Field>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
            <Field label="Button">
              <Select
                value={opt('google').cta}
                onChange={(e) => {
                  const cta = e.target.value as GoogleCta
                  set('google', { cta, ctaUrl: cta === 'ORDER' && !opt('google').ctaUrl ? orderUrl : opt('google').ctaUrl })
                }}
              >
                {Object.entries(GOOGLE_CTA_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            {opt('google').cta !== 'NONE' && opt('google').cta !== 'CALL' && (
              <Field label="Button link" hint={opt('google').cta === 'ORDER' ? 'Sends customers to your Skipli online ordering.' : undefined}>
                <Input type="url" value={opt('google').ctaUrl} onChange={(e) => set('google', { ctaUrl: e.target.value })} placeholder="https://" />
              </Field>
            )}
          </div>
        </Panel>
      )}

      {platforms.includes('instagram') && (
        <Panel platform="instagram" summary={opt('instagram').format === 'feed' ? 'Feed post' : opt('instagram').format === 'reel' ? 'Reel' : 'Story'}>
          <Field label="Share as">
            <Segmented
              value={opt('instagram').format}
              onChange={(format) => set('instagram', { format })}
              options={[
                { value: 'feed', label: 'Feed post' },
                { value: 'reel', label: 'Reel' },
                { value: 'story', label: 'Story' },
              ]}
            />
          </Field>
          {opt('instagram').format !== 'story' && (
            <Field label="First comment" optional hint="Great for hashtags, so the caption stays clean.">
              <Textarea rows={2} value={opt('instagram').firstComment} onChange={(e) => set('instagram', { firstComment: e.target.value })} placeholder="#austineats #noodles" />
            </Field>
          )}
        </Panel>
      )}

      {platforms.includes('facebook') && (
        <Panel platform="facebook" summary={opt('facebook').format === 'post' ? 'Page post' : opt('facebook').format === 'reel' ? 'Reel' : 'Story'}>
          <Field label="Share as">
            <Segmented
              value={opt('facebook').format}
              onChange={(format) => set('facebook', { format })}
              options={[
                { value: 'post', label: 'Post' },
                { value: 'reel', label: 'Reel' },
                { value: 'story', label: 'Story' },
              ]}
            />
          </Field>
        </Panel>
      )}

      {platforms.includes('tiktok') && (
        <Panel platform="tiktok" summary={{ public: 'Everyone', followers: 'Followers', private: 'Only me' }[opt('tiktok').privacy]}>
          <Field label="Who can view">
            <Segmented
              value={opt('tiktok').privacy}
              onChange={(privacy) => set('tiktok', { privacy })}
              options={[
                { value: 'public', label: 'Everyone' },
                { value: 'followers', label: 'Followers' },
                { value: 'private', label: 'Only me' },
              ]}
            />
          </Field>
          {tiktokLimited && opt('tiktok').privacy === 'public' && (
            <p className="flex gap-2 rounded-lg bg-warning-50 p-2.5 text-xs text-warning-700">
              <Info className="mt-px size-3.5 shrink-0" />
              TikTok hasn’t approved public posting for Skipli yet. Choose Followers or Only me, or the post will fail on TikTok.
            </p>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Checkbox checked={opt('tiktok').allowComments} onChange={(v) => set('tiktok', { allowComments: v })} label="Allow comments" />
            <Checkbox checked={opt('tiktok').allowDuet} onChange={(v) => set('tiktok', { allowDuet: v })} label="Allow Duet" />
            <Checkbox checked={opt('tiktok').allowStitch} onChange={(v) => set('tiktok', { allowStitch: v })} label="Allow Stitch" />
          </div>
        </Panel>
      )}

      {platforms.includes('threads') && (
        <Panel platform="threads" summary={`Replies: ${{ everyone: 'Everyone', followers: 'Followers', mentioned: 'Mentioned only' }[opt('threads').replyControl]}`}>
          <Field label="Who can reply">
            <Segmented
              value={opt('threads').replyControl}
              onChange={(replyControl) => set('threads', { replyControl })}
              options={[
                { value: 'everyone', label: 'Everyone' },
                { value: 'followers', label: 'Followers' },
                { value: 'mentioned', label: 'Mentioned only' },
              ]}
            />
          </Field>
        </Panel>
      )}
    </div>
  )
}

function Panel({ platform, summary, children, defaultOpen }: { platform: Platform; summary: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <section>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas">
        <PlatformIcon platform={platform} />
        <span className="text-sm font-medium">{PLATFORM_RULES[platform].label}</span>
        <span className="truncate text-[13px] text-ink-subtle">{summary}</span>
        <ChevronDown className={clsx('ml-auto size-4 shrink-0 text-ink-subtle transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="space-y-4 px-4 pt-1 pb-4">{children}</div>}
    </section>
  )
}
