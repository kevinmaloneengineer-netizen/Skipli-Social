import { useEffect, useState } from 'react'
import { Sparkles, RotateCcw } from 'lucide-react'
import { useGenerateCaptions, useSettings } from '@/api/hooks'
import type { CaptionLength, EmojiLevel, Platform, Voice } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Overlay'
import { Skeleton } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'

export const VOICES: { value: Voice; label: string }[] = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'casual', label: 'Casual' },
  { value: 'professional', label: 'Professional' },
  { value: 'witty', label: 'Witty' },
  { value: 'persuasive', label: 'Persuasive' },
  { value: 'inspirational', label: 'Inspirational' },
  { value: 'formal', label: 'Formal' },
]
export const LENGTHS: { value: CaptionLength; label: string }[] = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
]
export const EMOJI_LEVELS: { value: EmojiLevel; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'minimal', label: 'A little' },
  { value: 'moderate', label: 'Some' },
  { value: 'high', label: 'Lots' },
]

const IDEAS = ['Promote our weekday lunch special', 'Announce a new dish on the menu', 'Invite people to our weekend event', 'Thank our regulars', 'Share our holiday hours']

export function AiAssistant({
  open,
  onClose,
  currentCaption,
  platform,
  onUse,
}: {
  open: boolean
  onClose: () => void
  currentCaption: string
  platform?: Platform
  onUse: (caption: string) => void
}) {
  const { data: settings } = useSettings()
  const gen = useGenerateCaptions()
  const toast = useToast()
  const [prompt, setPrompt] = useState('')
  const [voice, setVoice] = useState<Voice>('friendly')
  const [length, setLength] = useState<CaptionLength>('medium')
  const [emoji, setEmoji] = useState<EmojiLevel>('minimal')

  useEffect(() => {
    if (open && settings) {
      setVoice(settings.ai.voice)
      setLength(settings.ai.length)
      setEmoji(settings.ai.emoji)
      gen.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, settings])

  const run = (rewrite = false) =>
    gen.mutate(
      { prompt: rewrite ? '' : prompt, draft: rewrite ? currentCaption : undefined, voice, length, emoji, platform },
      { onError: (e) => toast.error(errorMessage(e)) },
    )

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="size-4 text-review-600" /> Write with AI
        </span>
      }
      description="Describe the post in a few words. Pick the version you like, then edit it."
    >
      <div className="space-y-4">
        <Field label="What’s this post about?">
          <Textarea
            autoFocus
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Pho Friday: $2 off every large pho, dine-in or online"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && prompt.trim()) run()
            }}
          />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {IDEAS.map((i) => (
            <button key={i} onClick={() => setPrompt(i)} className="rounded-full border border-line px-2.5 py-1 text-xs text-ink-muted hover:border-line-strong hover:text-ink">
              {i}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Voice">
            <Select value={voice} onChange={(e) => setVoice(e.target.value as Voice)}>
              {VOICES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Length">
            <Select value={length} onChange={(e) => setLength(e.target.value as CaptionLength)}>
              {LENGTHS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Emoji">
            <Select value={emoji} onChange={(e) => setEmoji(e.target.value as EmojiLevel)}>
              {EMOJI_LEVELS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="review" icon={<Sparkles className="size-4" />} disabled={!prompt.trim()} loading={gen.isPending && !!prompt} onClick={() => run()}>
            {gen.data ? 'Write new versions' : 'Write captions'}
          </Button>
          {currentCaption.trim() && (
            <Button icon={<RotateCcw className="size-4" />} onClick={() => run(true)} disabled={gen.isPending}>
              Improve my caption
            </Button>
          )}
        </div>

        {gen.isPending && (
          <div className="space-y-2.5 pt-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        )}
        {gen.data && !gen.isPending && (
          <div className="space-y-2.5 pt-2">
            {gen.data.map((c, i) => (
              <div key={i} className="group rounded-xl border border-line p-3.5 hover:border-review-600/40">
                <p className="text-sm whitespace-pre-wrap">{c}</p>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-xs text-ink-subtle">{c.length} characters</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onUse(c)
                      onClose()
                    }}
                  >
                    Use this caption
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
