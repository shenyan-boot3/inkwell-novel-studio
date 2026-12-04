import { useEffect, useRef, useState } from 'react'
import { Moon, Settings, Sun, Download, PanelRightClose, PanelRightOpen, Feather } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { Meter } from './ui'

interface SysStats {
  cpu: { usage: number; cores: number; model: string }
  mem: { usage: number; used: number; total: number }
  gpu: { available: boolean; name?: string; util?: number; memUsed?: number; memTotal?: number; temp?: number }
}

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)}G`

export function TopBar({
  onOpenSettings,
  rightOpen,
  onToggleRight,
}: {
  onOpenSettings: () => void
  rightOpen: boolean
  onToggleRight: () => void
}) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const patchMetaSoon = useStore((s) => s.patchMetaSoon)
  const notify = useStore((s) => s.notify)
  const [stats, setStats] = useState<SysStats | null>(null)
  const [hist, setHist] = useState<{ cpu: number[]; gpu: number[]; mem: number[] }>({ cpu: [], gpu: [], mem: [] })
  const [exporting, setExporting] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const s = await api.system()
        if (!alive) return
        setStats(s)
        setHist((h) => ({
          cpu: [...h.cpu, s.cpu.usage].slice(-40),
          gpu: [...h.gpu, s.gpu.available ? s.gpu.util ?? 0 : 0].slice(-40),
          mem: [...h.mem, s.mem.usage].slice(-40),
        }))
      } catch {
        /* 采集失败保持静默，不影响写作 */
      }
    }
    tick()
    timer.current = setInterval(tick, 2200)
    return () => {
      alive = false
      if (timer.current) clearInterval(timer.current)
    }
  }, [])

  const theme = meta?.settings.theme ?? 'light'
  const toggleTheme = () => {
    if (!meta) return
    patchMetaSoon({ settings: { ...meta.settings, theme: theme === 'light' ? 'dark' : 'light' } })
  }

  const exportAll = async () => {
    if (!meta) return
    setExporting(true)
    try {
      const res = await api.exportAll(meta.settings.textDir)
      notify(`已导出 ${res.count} 章到 ${meta.settings.textDir}\\`, 'ok')
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setExporting(false)
    }
  }

  const gpuValue = stats?.gpu.available ? `${Math.round(stats.gpu.util ?? 0)}%` : '—'

  return (
    <header className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line bg-surface/85 px-3 backdrop-blur-md">
      {/* 品牌 */}
      <div className="flex items-center gap-2.5 pl-1 pr-1">
        <div className="relative flex h-8 w-8 items-center justify-center rounded-[9px] bg-accent shadow-sm">
          <Feather size={15} className="text-white/95" strokeWidth={2.1} />
        </div>
        <div className="leading-none">
          <div className="text-[13.5px] font-semibold tracking-wide text-ink">墨隐</div>
          <div className="mt-[3px] text-[9px] font-medium uppercase tracking-[0.22em] text-muted">Inkwell</div>
        </div>
      </div>

      <div className="h-6 w-px bg-line" />

      {/* 书名 */}
      <input
        value={meta?.title ?? ''}
        onChange={(e) => patchMetaSoon({ title: e.target.value })}
        className="w-[190px] min-w-[110px] rounded-md border border-transparent bg-transparent px-2 py-1 font-prose text-[15px] font-medium tracking-wide text-ink outline-none transition-colors hover:border-line focus:border-accent/50 focus:bg-surface"
        placeholder="书名"
      />
      {meta?.subtitle && (
        <span className="hidden max-w-[230px] truncate font-prose text-[11.5px] italic text-muted xl:block">
          {meta.subtitle}
        </span>
      )}

      <div className="flex-1" />

      {/* 模型 */}
      <button
        onClick={onOpenSettings}
        className="group flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-accent/45"
        title="模型接入设置"
      >
        <span className="relative flex h-1.5 w-1.5">
          <span
            className={`absolute inline-flex h-full w-full rounded-full ${model.apiKey ? 'bg-jade' : 'bg-gold'}`}
          />
          {model.apiKey && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-jade opacity-60" />}
        </span>
        <span className="flex flex-col leading-none">
          <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">model</span>
          <span className="readout mt-0.5 max-w-[132px] truncate text-[11.5px] text-soft">{model.model || '未配置'}</span>
        </span>
      </button>

      {/* 系统读数 */}
      <div className="hidden items-center divide-x divide-line rounded-lg border border-line bg-surface lg:flex">
        <Meter
          label="CPU"
          value={`${Math.round(stats?.cpu.usage ?? 0)}%`}
          percent={stats?.cpu.usage ?? 0}
          history={hist.cpu}
          color="var(--c-accent)"
          hint={stats ? `${stats.cpu.cores} 核 · ${stats.cpu.model}` : ''}
        />
        <Meter
          label="GPU"
          value={gpuValue}
          percent={stats?.gpu.util ?? 0}
          history={hist.gpu}
          color="var(--c-jade)"
          unavailable={!stats?.gpu.available}
          hint={stats?.gpu.available ? `${stats.gpu.name} · 显存 ${stats.gpu.memUsed}/${stats.gpu.memTotal}M` : '未检测到独立显卡，读数仅作装饰'}
        />
        <Meter
          label="MEM"
          value={stats ? gb(stats.mem.used) : '—'}
          percent={stats?.mem.usage ?? 0}
          history={hist.mem}
          color="var(--c-gold)"
          hint={stats ? `共 ${gb(stats.mem.total)}` : ''}
        />
      </div>

      <div className="flex items-center gap-0.5">
        <button className="btn-icon" onClick={toggleTheme} title="切换明暗">
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>
        <button className="btn-icon" onClick={onToggleRight} title={rightOpen ? '收起右栏' : '展开右栏'}>
          {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
        </button>
        <button className="btn-icon" onClick={exportAll} disabled={exporting} title="导出全部章节到正文目录">
          <Download size={15} />
        </button>
        <button className="btn-icon" onClick={onOpenSettings} title="设置">
          <Settings size={15} />
        </button>
      </div>
    </header>
  )
}
