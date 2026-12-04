import { useEffect, useRef, useState } from 'react'
import {
  Moon,
  Settings,
  Sun,
  Download,
  PanelRightClose,
  PanelRightOpen,
  Feather,
  Search,
  FileText,
  BookOpen,
  FolderDown,
  Loader2,
} from 'lucide-react'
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
  onSearch,
  rightOpen,
  onToggleRight,
}: {
  onOpenSettings: () => void
  onSearch: () => void
  rightOpen: boolean
  onToggleRight: () => void
}) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const patchMetaSoon = useStore((s) => s.patchMetaSoon)
  const notify = useStore((s) => s.notify)
  const [stats, setStats] = useState<SysStats | null>(null)
  const [hist, setHist] = useState<{ cpu: number[]; gpu: number[]; mem: number[] }>({ cpu: [], gpu: [], mem: [] })
  const [exporting, setExporting] = useState(false)
  const [menu, setMenu] = useState(false)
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

  const theme = ui.theme
  const toggleTheme = () => {
    setUi({ theme: theme === 'light' ? 'dark' : 'light' })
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
      setMenu(false)
    }
  }

  const exportDocx = async () => {
    setExporting(true)
    try {
      const res = await api.exportDocx()
      notify(`DOCX 已生成：导出\\${res.file}（${res.chapters} 章 / ${res.words} 字）`, 'ok')
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setExporting(false)
      setMenu(false)
    }
  }

  const exportEpub = async () => {
    setExporting(true)
    try {
      const res = await api.exportEpub()
      notify(`EPUB 已生成：导出\\${res.file}（${res.chapters} 章 / ${res.words} 字）`, 'ok')
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setExporting(false)
      setMenu(false)
    }
  }

  const gpuValue = stats?.gpu.available ? `${Math.round(stats.gpu.util ?? 0)}%` : '—'

  return (
    <header className="relative z-30 flex h-[56px] shrink-0 items-center gap-4 border-b border-line/70 bg-surface/80 px-4 backdrop-blur-md">
      {/* 品牌 */}
      <div className="flex items-center gap-2.5 pl-0.5 pr-1">
        <div className="relative flex h-[30px] w-[30px] items-center justify-center rounded-[8px] bg-accent">
          <Feather size={14} className="text-white/95" strokeWidth={2.1} />
        </div>
        <div className="leading-none">
          <div className="text-[13px] font-medium tracking-wide text-ink">墨隐</div>
          <div className="mt-[4px] text-[8.5px] font-medium uppercase tracking-[0.2em] text-muted/80">Inkwell</div>
        </div>
      </div>

      <div className="h-5 w-px bg-line/70" />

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
        className="group flex items-center gap-2 rounded-md border border-line/80 bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-line hover:bg-panel/40"
        title="模型接入设置"
      >
        <span className="relative flex h-1.5 w-1.5">
          <span
            className={`absolute inline-flex h-full w-full rounded-full ${model.apiKey ? 'bg-jade' : 'bg-gold'}`}
          />
          {model.apiKey && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-jade opacity-60" />}
        </span>
        <span className="flex flex-col leading-none">
          <span className="text-[8.5px] font-medium uppercase tracking-[0.12em] text-muted/80">model</span>
          <span className="readout mt-1 max-w-[132px] truncate text-[11px] text-soft">{model.model || '未配置'}</span>
        </span>
      </button>

      {/* 系统读数 */}
      <div className="hidden items-center divide-x divide-line/60 rounded-md border border-line/80 bg-surface xl:flex">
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

      <div className="flex items-center gap-1">
        <button className="btn-icon" onClick={onSearch} title="全文检索（Ctrl + Shift + F）">
          <Search size={15} />
        </button>
        <button className="btn-icon" onClick={toggleTheme} title="切换明暗">
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>
        <button className="btn-icon" onClick={onToggleRight} title={rightOpen ? '收起右栏' : '展开右栏'}>
          {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
        </button>

        <div className="relative">
          <button className="btn-icon" onClick={() => setMenu((v) => !v)} title="导出">
            {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-9 z-50 w-[196px] animate-fade-up rounded-lg border border-line bg-surface p-1 shadow-float">
                {[
                  { icon: FolderDown, label: '导出到 正文/', hint: '一章一个 md', run: exportAll },
                  { icon: FileText, label: '导出 DOCX', hint: 'Word 排版稿', run: exportDocx },
                  { icon: BookOpen, label: '导出 EPUB', hint: '电子书', run: exportEpub },
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={item.run}
                    disabled={exporting}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-panel disabled:opacity-50"
                  >
                    <item.icon size={13} className="shrink-0 text-muted" />
                    <span className="flex-1">
                      <span className="block text-[12px] text-ink">{item.label}</span>
                      <span className="block text-[9.5px] text-muted">{item.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button className="btn-icon" onClick={onOpenSettings} title="设置">
          <Settings size={15} />
        </button>
      </div>
    </header>
  )
}
