import clsx from 'clsx'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

type Tone = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  tone: Tone
  message: ReactNode
  action?: { label: string; onClick: () => void }
}

interface ToastApi {
  success: (message: ReactNode, action?: ToastItem['action']) => void
  error: (message: ReactNode) => void
  info: (message: ReactNode, action?: ToastItem['action']) => void
}

const Ctx = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), [])
  const push = useCallback(
    (tone: Tone, message: ReactNode, action?: ToastItem['action']) => {
      const id = Date.now() + Math.random()
      setItems((xs) => [...xs.slice(-3), { id, tone, message, action }])
      setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4500)
    },
    [dismiss],
  )
  const [api] = useState<ToastApi>(() => ({
    success: (m, a) => push('success', m, a),
    error: (m) => push('error', m),
    info: (m, a) => push('info', m, a),
  }))

  return (
    <Ctx.Provider value={api}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4" aria-live="polite">
          {items.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-pop animate-pop"
            >
              {t.tone === 'success' ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-50" />
              ) : t.tone === 'error' ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-brand-300" />
              ) : (
                <Info className="mt-0.5 size-4 shrink-0 text-info-50" />
              )}
              <div className="min-w-0 flex-1">{t.message}</div>
              {t.action && (
                <button
                  className={clsx('shrink-0 font-semibold text-brand-200 hover:text-white')}
                  onClick={() => {
                    t.action!.onClick()
                    dismiss(t.id)
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className="shrink-0 text-white/60 hover:text-white">
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </Ctx.Provider>
  )
}

export function useToast() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useToast must be used inside ToastProvider')
  return v
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.'
}
