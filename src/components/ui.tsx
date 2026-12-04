import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 'max-w-2xl',
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="overlay absolute inset-0" onClick={onClose} />
      <div
        ref={ref}
        className={`relative flex max-h-[86vh] w-full ${width} animate-fade-up flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-float`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{subtitle}</p>}
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="关闭">
            <X size={15} />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Sparkline({ data, color, height = 16, width = 46 }: { data: number[]; color: string; height?: number; width?: number }) {
  const pts = data.length ? data.slice(-28) : [0]
  const step = width / Math.max(pts.length - 1, 1)
  const path = pts
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(height - (Math.min(v, 100) / 100) * height).toFixed(1)}`)
    .join(' ')
  return (
    <svg width={width} height={height} className="overflow-visible">
      <path d={path} fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  )
}

export function Meter({
  label,
  value,
  percent,
  history,
  color,
  hint,
  unavailable,
}: {
  label: string
  value: string
  percent: number
  history: number[]
  color: string
  hint?: string
  unavailable?: boolean
}) {
  return (
    <div className="group flex items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-panel" title={hint}>
      <div className="flex flex-col leading-none">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</span>
        <span className="readout mt-0.5 text-[12px] text-soft">{value}</span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Sparkline data={history} color={color} />
        <div className="h-[2px] w-[46px] overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.max(2, Math.min(100, percent))}%`, background: color, opacity: unavailable ? 0.25 : 1 }}
          />
        </div>
      </div>
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 text-[12.5px] text-soft"
    >
      <span
        className={`relative h-[18px] w-[32px] rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}
      >
        <span
          className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-all ${
            checked ? 'left-[16px]' : 'left-[2px]'
          }`}
        />
      </span>
      {label}
    </button>
  )
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between">
        <span className="text-[12px] font-medium text-soft">{label}</span>
        {hint && <span className="text-[10.5px] text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function Badge({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="inline-flex items-center rounded px-1.5 py-[1px] text-[10px] font-medium"
      style={{
        color: color ?? 'var(--c-muted)',
        background: color ? `color-mix(in srgb, ${color} 12%, transparent)` : 'var(--c-panel)',
      }}
    >
      {children}
    </span>
  )
}
