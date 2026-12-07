import clsx from 'clsx'
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Braces, Hash, Smile } from 'lucide-react'
import { useSettings } from '@/api/hooks'
import { Popover } from '@/components/ui/Popover'
import { countHashtags } from '@/domain/platforms'
import { unknownPlaceholders } from '@/domain/placeholders'

/**
 * Plain-text caption field. Social networks don't support bold/underline, so
 * there is no rich-text toolbar — only things that actually work in a caption:
 * emoji, hashtags and {{placeholders}}.
 */

const EMOJI_GROUPS: [string, string[]][] = [
  ['Food', ['🍜', '🍲', '🥢', '🍝', '🍛', '🍣', '🍤', '🥟', '🥖', '🍕', '🍔', '🌮', '🥗', '🍰', '🧁', '🍩', '🥭', '🌶️']],
  ['Drinks', ['🧋', '🍵', '☕', '🍹', '🍺', '🍷', '🥂', '🍻', '🥤']],
  ['Vibes', ['🔥', '✨', '😋', '🤤', '😍', '🙌', '💛', '💙', '❤️', '🎉', '🎁', '⭐', '👀', '💯', '👇', '📍', '🕐', '📅']],
]

export interface CaptionEditorHandle {
  insert: (text: string) => void
  focus: () => void
}

export const CaptionEditor = forwardRef<
  CaptionEditorHandle,
  {
    value: string
    onChange: (v: string) => void
    placeholder?: string
    /** Character limits to show, strictest first. */
    limits?: { label: string; limit: number }[]
    minRows?: number
    extraTools?: ReactNode
    className?: string
    invalid?: boolean
  }
>(function CaptionEditor({ value, onChange, placeholder, limits = [], minRows = 6, extraTools, className, invalid }, ref) {
  const area = useRef<HTMLTextAreaElement>(null)
  const { data: settings } = useSettings()

  const insert = (text: string) => {
    const el = area.current
    if (!el) return onChange(value + text)
    const start = el.selectionStart ?? value.length
    const end = el.selectionEnd ?? value.length
    const before = value.slice(0, start)
    const needsSpace = before && !/\s$/.test(before) && /^[#{]/.test(text)
    const piece = (needsSpace ? ' ' : '') + text
    const next = before + piece + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + piece.length, start + piece.length)
    })
  }
  useImperativeHandle(ref, () => ({ insert, focus: () => area.current?.focus() }))

  // Auto-grow
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, minRows * 22 + 20)}px`
  }, [value, minRows])

  const strictest = limits.length ? limits.reduce((a, b) => (b.limit < a.limit ? b : a)) : null
  const over = strictest && value.length > strictest.limit
  const unknown = settings ? unknownPlaceholders(value, settings.placeholders) : []
  const tags = countHashtags(value)

  return (
    <div
      className={clsx(
        'rounded-xl border bg-surface transition-colors focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-100',
        invalid || over ? 'border-danger-600' : 'border-line',
        className,
      )}
    >
      <textarea
        ref={area}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="block w-full resize-none rounded-t-xl bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-[22px] text-ink placeholder:text-ink-subtle focus:outline-none"
        spellCheck
      />
      {unknown.length > 0 && (
        <p className="px-4 pb-2 text-xs text-warning-700">
          Unknown placeholder{unknown.length > 1 ? 's' : ''}: {unknown.map((k) => `{{${k}}}`).join(', ')} — add {unknown.length > 1 ? 'them' : 'it'} in Settings → Placeholders.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-line px-2 py-1.5">
        <EmojiButton onPick={insert} />
        <Popover
          side="top"
          className="w-72 p-2"
          trigger={({ toggle }) => (
            <ToolButton onClick={toggle} label="Insert hashtags">
              <Hash className="size-4" />
            </ToolButton>
          )}
        >
          {(close) => (
            <div className="space-y-2">
              <div className="px-1 text-xs font-semibold text-ink-muted">Your default hashtags</div>
              {settings?.defaults.hashtags ? (
                <button
                  onClick={() => {
                    insert(`\n\n${settings.defaults.hashtags}`)
                    close()
                  }}
                  className="w-full rounded-lg bg-sunken px-3 py-2 text-left text-[13px] text-info-700 hover:bg-line"
                >
                  {settings.defaults.hashtags}
                </button>
              ) : (
                <p className="px-1 text-xs text-ink-subtle">Add default hashtags in Settings → Post defaults.</p>
              )}
              <button
                onClick={() => {
                  insert('#')
                  close()
                }}
                className="w-full rounded-lg px-3 py-1.5 text-left text-[13px] font-medium text-ink-muted hover:bg-sunken"
              >
                Type a new hashtag
              </button>
            </div>
          )}
        </Popover>
        <Popover
          side="top"
          className="w-80 p-1.5"
          trigger={({ toggle }) => (
            <ToolButton onClick={toggle} label="Insert placeholder">
              <Braces className="size-4" />
            </ToolButton>
          )}
        >
          {(close) => (
            <div>
              <div className="px-2.5 pt-1.5 pb-1 text-xs text-ink-muted">Filled in automatically when the post goes live.</div>
              {settings?.placeholders.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    insert(`{{${p.key}}}`)
                    close()
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-sunken"
                >
                  <span className="text-sm">{p.label}</span>
                  <code className="rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink-muted">{`{{${p.key}}}`}</code>
                </button>
              ))}
              {!settings?.placeholders.length && <p className="px-2.5 py-2 text-xs text-ink-subtle">No placeholders yet. Add them in Settings.</p>}
            </div>
          )}
        </Popover>
        {extraTools}
        <div className="ml-auto flex items-center gap-3 pr-1.5 text-xs tabular-nums text-ink-subtle">
          {tags > 0 && <span>{tags} hashtag{tags > 1 ? 's' : ''}</span>}
          {strictest ? (
            <span className={clsx(over && 'font-semibold text-danger-600')} title={limits.map((l) => `${l.label}: ${l.limit.toLocaleString()}`).join('\n')}>
              {value.length.toLocaleString()} / {strictest.limit.toLocaleString()}
              {limits.length > 1 && <span className="ml-1 font-normal text-ink-subtle">({strictest.label})</span>}
            </span>
          ) : (
            <span>{value.length.toLocaleString()} characters</span>
          )}
        </div>
      </div>
    </div>
  )
})

export function ToolButton({ onClick, label, children, className }: { onClick: () => void; label: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={clsx('inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-muted hover:bg-sunken hover:text-ink', className)}
    >
      {children}
    </button>
  )
}

function EmojiButton({ onPick }: { onPick: (e: string) => void }) {
  return (
    <Popover
      side="top"
      className="w-72 p-2"
      trigger={({ toggle }) => (
        <ToolButton onClick={toggle} label="Insert emoji">
          <Smile className="size-4" />
        </ToolButton>
      )}
    >
      {EMOJI_GROUPS.map(([group, list]) => (
        <div key={group} className="mb-1.5">
          <div className="px-1 pb-1 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">{group}</div>
          <div className="grid grid-cols-9">
            {list.map((e) => (
              <button key={e} type="button" onClick={() => onPick(e)} className="flex size-7 items-center justify-center rounded-md text-lg hover:bg-sunken">
                {e}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Popover>
  )
}
