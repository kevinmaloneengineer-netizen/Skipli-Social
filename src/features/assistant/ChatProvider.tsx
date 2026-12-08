import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAiChat } from '@/api/hooks'
import type { ChatMessage } from '@/api/types'

interface ChatState {
  messages: ChatMessage[]
  send: (text: string) => void
  reset: () => void
  pending: boolean
  /** How many characters of the newest answer are visible (typing effect). */
  shown: number
  typing: boolean
}

const Ctx = createContext<ChatState | null>(null)

/** One conversation shared by the Agent page and the floating chat, kept while moving between pages. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [shown, setShown] = useState(Infinity)
  const chat = useAiChat()

  const last = messages.at(-1)
  const typing = last?.role === 'assistant' && shown < last.text.length

  useEffect(() => {
    if (!typing) return
    const id = setTimeout(() => setShown((n) => n + 3), 12)
    return () => clearTimeout(id)
  }, [typing, shown])

  const send = (text: string) => {
    const t = text.trim()
    if (!t || chat.isPending) return
    const history: ChatMessage[] = [...messages, { role: 'user', text: t }]
    setMessages(history)
    chat.mutate(history, {
      onSuccess: (answer) => {
        setShown(0)
        setMessages((m) => [...m, answer])
      },
      onError: () => setMessages((m) => [...m, { role: 'assistant', text: 'Sorry, something went wrong. Please try again.' }]),
    })
  }

  const reset = () => {
    setMessages([])
    chat.reset()
  }

  return <Ctx.Provider value={{ messages, send, reset, pending: chat.isPending, shown, typing }}>{children}</Ctx.Provider>
}

export function useChat() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useChat must be used inside ChatProvider')
  return v
}
