import { Check, Copy, Eye, EyeOff, MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import type { AccessLink } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { BRAND } from '@/lib/brand'

export const accessUrl = (code: string) => `${location.origin}${import.meta.env.BASE_URL}join/${code}`

/** The link + PIN to hand to a team member, with copy buttons. */
export function AccessShare({ link, name, restaurant, revealPin = false }: { link: AccessLink; name: string; restaurant: string; revealPin?: boolean }) {
  const [showPin, setShowPin] = useState(revealPin)
  const url = accessUrl(link.code)
  const message = `Hi ${name.split(' ')[0]}, here's your access to ${restaurant} on ${BRAND.full}.\nLink: ${url}\nPIN: ${link.pin}`
  return (
    <div className="space-y-3">
      <Row label="Access link">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">{url}</code>
        <CopyButton text={url} what="Link" />
      </Row>
      <Row label="PIN">
        <code className="flex-1 font-mono text-lg font-semibold tracking-[0.35em] text-ink">{showPin ? link.pin : '•••••'}</code>
        <Button size="sm" variant="ghost" icon={showPin ? <EyeOff className="size-4" /> : <Eye className="size-4" />} onClick={() => setShowPin(!showPin)}>
          {showPin ? 'Hide' : 'Show'}
        </Button>
        <CopyButton text={link.pin} what="PIN" />
      </Row>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <CopyButton text={message} what="Message" label="Copy message with link and PIN" icon={<MessageSquareText className="size-4" />} variant="primary" />
        <span className="text-xs text-ink-subtle">Send it by text or chat. Send the PIN separately if you want to be extra safe.</span>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-ink-muted">{label}</div>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas py-1.5 pr-1.5 pl-3.5">{children}</div>
    </div>
  )
}

function CopyButton({ text, what, label = 'Copy', icon, variant = 'secondary' }: { text: string; what: string; label?: string; icon?: React.ReactNode; variant?: 'primary' | 'secondary' }) {
  const [done, setDone] = useState(false)
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      toast.error(`Couldn’t copy. Select the ${what.toLowerCase()} and copy it by hand.`)
    }
  }
  return (
    <Button size="sm" variant={variant} icon={done ? <Check className="size-4" /> : (icon ?? <Copy className="size-4" />)} onClick={copy}>
      {done ? 'Copied' : label}
    </Button>
  )
}
