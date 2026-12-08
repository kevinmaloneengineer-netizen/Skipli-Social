import { CalendarDays, ClipboardCheck, FileText, PenSquare, SquarePen } from 'lucide-react'
import { useEffect } from 'react'
import { useSession } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { useChat } from './ChatProvider'
import { AiMark, ChatInput, ChatThread, PoweredBy } from './ChatParts'

const STARTERS = [
  { icon: PenSquare, title: 'Write a post', prompt: 'Write a post about our weekend brunch special' },
  { icon: FileText, title: 'Save a draft', prompt: 'Create a draft about Pho Friday' },
  { icon: ClipboardCheck, title: 'Check approvals', prompt: 'What’s waiting for approval?' },
  { icon: CalendarDays, title: 'Plan my week', prompt: 'What’s scheduled this week?' },
]

/** Agent: run the workspace by chatting. Same conversation as the floating chat, full size. */
export function AgentPage() {
  const { messages, send, reset, shown, pending } = useChat()
  const { data: session } = useSession()
  const empty = messages.length === 0
  const firstName = session?.user.name.split(' ')[0]

  // Follow the conversation as it grows.
  useEffect(() => {
    if (!empty) window.scrollTo({ top: document.documentElement.scrollHeight })
  }, [empty, messages, shown, pending])

  return (
    <div className="-mb-16 flex min-h-[calc(100dvh-5rem)] flex-col lg:min-h-[calc(100dvh-2rem)]">
      <div className="flex h-9 items-center justify-between">
        <h1 className="text-sm font-semibold text-ink-muted">Agent</h1>
        {!empty && (
          <Button variant="secondary" size="sm" icon={<SquarePen className="size-4" />} onClick={reset}>
            New chat
          </Button>
        )}
      </div>

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center pb-20 text-center">
          <AiMark className="size-14" />
          <h2 className="mt-7 max-w-2xl text-[34px] leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
            What do you want to do today{firstName ? `, ${firstName}` : ''}?
          </h2>
          <p className="mt-4 max-w-lg text-base text-ink-muted">Tell Skipli in plain words. It can write posts, save drafts and check what needs your attention.</p>
          <div className="mt-9 w-full max-w-2xl text-left">
            <ChatInput large autoFocus placeholder="e.g. Create a draft about Pho Friday" />
          </div>
          <div className="mt-4 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
            {STARTERS.map((s) => (
              <button
                key={s.title}
                type="button"
                onClick={() => send(s.prompt)}
                className="group flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sunken text-ink-muted group-hover:bg-brand-100 group-hover:text-brand-700">
                  <s.icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{s.title}</span>
                  <span className="mt-0.5 block text-sm text-ink-subtle">“{s.prompt}”</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-8">
            <PoweredBy />
          </div>
        </div>
      ) : (
        <>
          <div className="mx-auto w-full max-w-3xl flex-1 pt-6 pb-8">
            <ChatThread large />
          </div>
          <div className="sticky bottom-0 mx-auto w-full max-w-3xl space-y-2 bg-gradient-to-t from-canvas from-70% to-transparent pt-6 pb-4">
            <ChatInput large autoFocus placeholder="Reply to Skipli…" />
            <PoweredBy />
          </div>
        </>
      )}
    </div>
  )
}
