/**
 * The Virral mark ("Repost loop", placeholder until the final logo is chosen) and the "virral" wordmark.
 * Plain React + CSS variables from theme.css, so it works with or without Tailwind.
 */
import type { CSSProperties } from 'react'

export const PRODUCT = 'Virral'

export function Logo({ className, size, style }: { className?: string; size?: number; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={PRODUCT} className={className} width={size} height={size} style={{ flexShrink: 0, ...style }}>
      <rect width="64" height="64" rx="16" fill="var(--color-brand-500)" />
      <g transform="translate(6.4 6.4) scale(0.8)">
        <path d="M14 32 A18 18 0 0 1 47.6 23" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
        <polygon points="50.9,18.8 42.3,23.8 50.6,28.2" fill="#fff" />
        <path d="M50 32 A18 18 0 0 1 16.4 41" fill="none" stroke="var(--color-ink)" strokeWidth="6" strokeLinecap="round" />
        <polygon points="13.1,45.2 21.7,40.2 13.4,35.8" fill="var(--color-ink)" />
        <circle cx="32" cy="32" r="5" fill="var(--color-virral-sun)" />
      </g>
    </svg>
  )
}

/** "virral" with the double r picked out, so people spell it right. */
export function Wordmark({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <span className={className} style={{ fontWeight: 800, letterSpacing: '-0.03em', ...style }}>
      vi<span style={{ color: 'var(--color-brand-500)' }}>rr</span>al
    </span>
  )
}
