import clsx from 'clsx'
import { ChevronDown, Maximize2, SquarePen } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '@/api/hooks'
import { IconButton } from '@/components/ui/Button'
import { useChat } from './ChatProvider'
import { AiMark, ChatInput, ChatThread, PoweredBy } from './ChatParts'
import { BRAND } from '@/lib/brand'

const SUGGESTIONS = ['What’s waiting for approval?', 'What’s scheduled this week?', 'Write a post about our new matcha latte', 'Give me post ideas']

/**
 * Floating "Ask Skipli AI" chat, pinned bottom-right on every page except the Agent page
 * (which shows the same conversation full size).
 */
export function AssistantWidget() {
  const [open, setOpen] = useState(false)
  const { messages, send, reset, shown, pending } = useChat()
  const { data: session } = useSession()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [messages, shown, pending, open])

  useEffect(() => {
    if (!open) return
    field.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (pathname.startsWith('/agent')) return null
  const firstName = session?.user.name.split(' ')[0]

  return (
    <>
      {open && (
        <section
          aria-label={`${BRAND.ai} assistant`}
          className="fixed inset-x-3 top-16 bottom-20 z-40 flex origin-bottom-right animate-pop flex-col overflow-hidden rounded-2xl bg-surface shadow-pop ring-1 ring-line sm:inset-x-auto sm:top-auto sm:right-5 sm:h-[min(620px,calc(100dvh-7.5rem))] sm:w-[400px]"
        >
          <header className="flex items-center gap-1 border-b border-line py-3 pr-2 pl-4">
            <AiMark className="mr-2 size-9" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="font-semibold">{BRAND.ai}</div>
              <div className="text-xs text-ink-subtle">Your social media assistant</div>
            </div>
            {messages.length > 0 && (
              <IconButton label="New chat" onClick={reset}>
                <SquarePen className="size-[18px]" />
              </IconButton>
            )}
            <IconButton
              label="Open full screen in Agent"
              onClick={() => {
                setOpen(false)
                navigate('/agent')
              }}
            >
              <Maximize2 className="size-4" />
            </IconButton>
            <IconButton label="Minimize" onClick={() => setOpen(false)}>
              <ChevronDown className="size-5" />
            </IconButton>
          </header>

          <div ref={scroller} className="scrollbar-thin flex-1 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-end">
                <AiMark className="size-11" />
                <p className="mt-4 text-lg font-semibold">Hi{firstName ? ` ${firstName}` : ''}, how can I help?</p>
                <p className="mt-1 text-sm text-ink-muted">I can write captions, find posts that need you, and check what’s coming up.</p>
                <div className="mt-5 flex flex-col items-start gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="rounded-full border border-line px-3.5 py-1.5 text-left text-sm text-ink-muted transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ChatThread />
            )}
          </div>

          <div className="space-y-2 border-t border-line px-3 pt-3 pb-2">
            <ChatInput ref={field} />
            <PoweredBy />
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? `Minimize ${BRAND.ai}` : `Ask ${BRAND.ai}`}
        className={clsx(
          'fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-full bg-ink text-white shadow-pop transition-all hover:-translate-y-0.5 hover:bg-ink/90',
          open ? 'size-12 justify-center' : 'h-12 pr-5 pl-2 max-sm:w-12 max-sm:justify-center max-sm:p-0',
        )}
      >
        {open ? (
          <ChevronDown className="size-5" />
        ) : (
          <>
            <AiMark className="size-8" />
            <span className="text-sm font-semibold max-sm:hidden">Ask {BRAND.ai}</span>
          </>
        )}
      </button>
    </>
  )
}
