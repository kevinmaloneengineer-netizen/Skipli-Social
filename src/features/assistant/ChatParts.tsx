import clsx from 'clsx'
import { ArrowUp, Sparkles } from 'lucide-react'
import { forwardRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useChat } from './ChatProvider'
import { BRAND } from '@/lib/brand'

/** Shown under the chat input. Change it when the real model is wired in. */
export const POWERED_BY = BRAND.ai

export function AiMark({ className }: { className?: string }) {
  return (
    <span className={clsx('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-white', className)}>
      <Sparkles className="size-[55%]" />
    </span>
  )
}

/** The messages of the shared conversation. `large` is the roomier Agent page style. */
export function ChatThread({ large }: { large?: boolean }) {
  const { messages, shown, typing, pending } = useChat()
  const navigate = useNavigate()
  const text = large ? 'text-[15px]' : 'text-sm'
  return (
    <div className={large ? 'space-y-6' : 'space-y-4'}>
      {messages.map((m, i) => {
        const isLast = i === messages.length - 1
        if (m.role === 'user')
          return (
            <div key={i} className="flex justify-end">
              <div className={clsx('max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 whitespace-pre-line text-white', text)}>{m.text}</div>
            </div>
          )
        return (
          <div key={i} className={clsx('flex', large ? 'gap-3' : 'gap-2.5')}>
            <AiMark className={clsx('mt-0.5', large ? 'size-8' : 'size-7')} />
            <div className="min-w-0 flex-1">
              <div className={clsx('leading-relaxed whitespace-pre-line text-ink', text, large ? 'pt-1' : 'rounded-2xl rounded-tl-md bg-sunken px-3.5 py-2.5')}>
                {isLast ? m.text.slice(0, shown) : m.text}
              </div>
              {import.meta.env.DEV && m.provider && !(isLast && typing) && <div className="mt-1 text-[11px] text-ink-subtle">via {m.provider}</div>}
              {m.links && !(isLast && typing) && (
                <div className="mt-2.5 flex animate-fade flex-wrap gap-1.5">
                  {m.links.map((l) => (
                    <button
                      key={l.to}
                      type="button"
                      onClick={() => navigate(l.to)}
                      className="rounded-full bg-surface px-3 py-1 text-[13px] font-medium text-brand-700 ring-1 ring-brand-200 transition-colors hover:bg-brand-50"
                    >
                      {l.label} →
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })}
      {pending && (
        <div className={clsx('flex', large ? 'gap-3' : 'gap-2.5')} aria-live="polite" aria-label={`${BRAND.ai} is typing`}>
          <AiMark className={large ? 'size-8' : 'size-7'} />
          <div className="flex items-center gap-1 rounded-2xl rounded-tl-md bg-sunken px-3.5 py-3">
            {[0, 1, 2].map((d) => (
              <span key={d} className="size-1.5 animate-bounce rounded-full bg-ink-subtle" style={{ animationDelay: `${d * 120}ms` }} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Message box: Enter sends, Shift+Enter adds a line. */
export const ChatInput = forwardRef<HTMLTextAreaElement, { large?: boolean; placeholder?: string; autoFocus?: boolean }>(function ChatInput(
  { large, placeholder = 'Ask anything about your posts…', autoFocus },
  ref,
) {
  const { send, pending } = useChat()
  const [value, setValue] = useState('')
  const submit = () => {
    if (!value.trim() || pending) return
    send(value)
    setValue('')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className={clsx(
        'flex items-end gap-2 border border-line bg-surface focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100',
        large ? 'rounded-3xl p-2.5 pl-5 shadow-card' : 'rounded-xl p-1.5 pl-3',
      )}
    >
      <textarea
        ref={ref}
        rows={1}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className={clsx(
          'field-sizing-content flex-1 resize-none bg-transparent outline-none placeholder:text-ink-subtle',
          large ? 'max-h-48 min-h-10 py-2 text-base' : 'max-h-32 min-h-8 py-1.5 text-sm',
        )}
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!value.trim() || pending}
        className={clsx(
          'flex shrink-0 items-center justify-center bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:bg-sunken disabled:text-ink-subtle',
          large ? 'size-10 rounded-full' : 'size-8 rounded-lg',
        )}
      >
        <ArrowUp className={large ? 'size-5' : 'size-4'} />
      </button>
    </form>
  )
})

export function PoweredBy() {
  return (
    <p className="flex items-center justify-center gap-1 text-[11px] text-ink-subtle">
      <Sparkles className="size-3" /> Powered by {POWERED_BY} · Double-check before posting
    </p>
  )
}
