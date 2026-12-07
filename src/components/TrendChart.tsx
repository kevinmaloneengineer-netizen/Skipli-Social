import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { compact } from '@/lib/format'

/**
 * Single-series trend (one measure, one axis). Thin 2px line + soft area,
 * recessive grid, crosshair tooltip on hover. Color is a theme token.
 */
export function TrendChart({
  data,
  label,
  height = 200,
  color = 'var(--color-brand-600)',
}: {
  data: { date: string; value: number }[]
  label: string
  height?: number
  color?: string
}) {
  const id = useId()
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = height
  const pad = { top: 12, right: 8, bottom: 24, left: 40 }

  const { points, ticks, max } = useMemo(() => {
    const max = Math.max(1, ...data.map((d) => d.value))
    const nice = niceMax(max)
    const x = (i: number) => pad.left + (i / Math.max(1, data.length - 1)) * (W - pad.left - pad.right)
    const y = (v: number) => pad.top + (1 - v / nice) * (H - pad.top - pad.bottom)
    return {
      max: nice,
      points: data.map((d, i) => ({ x: x(i), y: y(d.value), d })),
      ticks: [0, nice / 2, nice].map((v) => ({ v, y: y(v) })),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, H, W])

  if (!data.length) return null
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${points.at(-1)!.x},${H - pad.bottom} L${points[0].x},${H - pad.bottom} Z`
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(W / 110)))
  const hp = hover !== null ? points[hover] : null

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    let best = 0
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].x - px) < Math.abs(points[best].x - px)) best = i
    setHover(best)
  }

  return (
    <div ref={box} className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none overflow-visible"
        role="img"
        aria-label={`${label} over the last ${data.length} days, peaking at ${compact(Math.max(...data.map((d) => d.value)))}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.16" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t.v}>
            <line x1={pad.left} x2={W - pad.right} y1={t.y} y2={t.y} stroke="var(--color-line)" strokeDasharray={t.v ? '3 4' : undefined} />
            <text x={pad.left - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-subtle)">
              {compact(t.v)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 ? (
            <text key={i} x={p.x} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-ink-subtle)">
              {format(parseISO(p.d.date), 'MMM d')}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {hp && (
          <g>
            <line x1={hp.x} x2={hp.x} y1={pad.top} y2={H - pad.bottom} stroke="var(--color-ink-subtle)" strokeWidth="1" />
            <circle cx={hp.x} cy={hp.y} r="4.5" fill={color} stroke="var(--color-surface)" strokeWidth="2" />
          </g>
        )}
        <title>{label}</title>
        <desc>Max axis value {max}</desc>
      </svg>
      {hp && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-pop"
          style={{ left: `${(hp.x / W) * 100}%` }}
        >
          <div className="text-white/70">{format(parseISO(hp.d.date), 'EEE, MMM d')}</div>
          <div className="font-semibold tabular-nums">
            {hp.d.value.toLocaleString()} {label.toLowerCase()}
          </div>
        </div>
      )}
    </div>
  )
}

function niceMax(v: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / exp
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * exp
}

/** Tiny inline trend for cards. Decorative: the number next to it carries the meaning. */
export function Sparkline({ values, color = 'var(--color-brand-600)' }: { values: number[]; color?: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(1)},${(28 - ((v - min) / Math.max(1, max - min)) * 24).toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}
