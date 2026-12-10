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
  Plus,
  Library,
  Check,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { TEMPLATE_LABEL } from '../lib/types'
import { ModelPopover } from './ModelPopover'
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
  onNewNovel,
  rightOpen,
  onToggleRight,
}: {
  onOpenSettings: () => void
  onSearch: () => void
  onNewNovel: () => void
  rightOpen: boolean
  onToggleRight: () => void
}) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const modelStatus = useStore((s) => s.modelStatus)
  const checkModel = useStore((s) => s.checkModel)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const patchMetaSoon = useStore((s) => s.patchMetaSoon)
  const notify = useStore((s) => s.notify)
  const projects = useStore((s) => s.projects)
  const activeId = useStore((s) => s.activeId)
  const switchProject = useStore((s) => s.switchProject)
  const deleteNovel = useStore((s) => s.deleteNovel)
  const refreshProjects = useStore((s) => s.refreshProjects)

  const [stats, setStats] = useState<SysStats | null>(null)
  const [hist, setHist] = useState<{ cpu: number[]; gpu: number[]; mem: number[] }>({ cpu: [], gpu: [], mem: [] })
  const [exporting, setExporting] = useState(false)
  const [menu, setMenu] = useState(false)
  const [shelf, setShelf] = useState(false)
  const [modelOpen, setModelOpen] = useState(false)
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

  // 地址 / 模型名 / Key 一变就重测一次（防抖），顶栏那颗灯永远说真话
  useEffect(() => {
    const t = setTimeout(() => {
      void checkModel()
    }, 600)
    return () => clearTimeout(t)
  }, [model.baseUrl, model.model, model.apiKey, checkModel])

  const modelDot =
    modelStatus.state === 'checking'
      ? 'bg-gold'
      : modelStatus.state === 'ok'
        ? 'bg-jade'
        : modelStatus.state === 'fail'
          ? 'bg-accent'
          : model.apiKey
            ? 'bg-gold'
            : 'bg-muted'

  const modelTone =
    modelStatus.state === 'ok'
      ? 'text-jade'
      : modelStatus.state === 'fail'
        ? 'text-accent'
        : 'text-soft'

  const totalWords = meta?.chapters.reduce((n, c) => n + (c.words || 0), 0) ?? 0
  const targetWords = meta?.settings.targetWords ?? 0
  const pct = targetWords > 0 ? Math.min(100, (totalWords / targetWords) * 100) : 0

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
    <header className="relative z-30 flex h-[54px] shrink-0 items-center gap-3 border-b border-line bg-surface/85 px-3 backdrop-blur-md">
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
        className="w-[168px] min-w-[110px] rounded-md border border-transparent bg-transparent px-2 py-1 font-prose text-[15px] font-medium tracking-wide text-ink outline-none transition-colors hover:border-line focus:border-accent/50 focus:bg-surface"
        placeholder="书名"
      />
      {meta?.subtitle && (
        <span className="hidden max-w-[180px] truncate font-prose text-[11.5px] italic text-muted xl:block">
          {meta.subtitle}
        </span>
      )}

      {/* 新建小说：先立框架，再逐章填 */}
      <button
        onClick={onNewNovel}
        className="btn h-7 shrink-0 gap-1 border border-accent/35 bg-accent-soft/55 px-2 text-[11.5px] text-accent transition-colors hover:bg-accent-soft"
        title="新建一部小说：像新建工程一样，一步步立框架（Ctrl + N）"
      >
        <Plus size={13} /> 新建小说
      </button>

      {/* 书架：把示例书晾一边，翻到新书 */}
      <div className="relative shrink-0">
        <button
          className={`btn-icon ${shelf ? 'bg-panel text-ink' : ''}`}
          onClick={() => {
            const next = !shelf
            setShelf(next)
            if (next) void refreshProjects().catch(() => undefined)
          }}
          title={`书架（${projects.length} 本）`}
        >
          <Library size={15} />
        </button>
        {shelf && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShelf(false)} />
            <div className="absolute left-0 top-9 z-50 w-[312px] animate-fade-up rounded-lg border border-line bg-surface p-1 shadow-float">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="cap">书架 · {projects.length} 本</span>
                <button
                  className="btn-icon h-6 w-6"
                  onClick={() => {
                    setShelf(false)
                    onNewNovel()
                  }}
                  title="新建小说"
                >
                  <Plus size={12} />
                </button>
              </div>
              <div className="scroll-thin max-h-[320px] overflow-y-auto">
                {projects.map((p) => {
                  const active = p.id === activeId
                  return (
                    <div
                      key={p.id}
                      className={`group flex items-center gap-1.5 rounded-md px-2 py-1.5 ${
                        active ? 'bg-accent-soft/50' : 'hover:bg-panel'
                      }`}
                    >
                      <button
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          setShelf(false)
                          void switchProject(p.id).catch((err) => notify((err as Error).message, 'err'))
                        }}
                      >
                        <span className="flex items-center gap-1">
                          <span
                            className={`truncate text-[12px] ${active ? 'font-medium text-ink' : 'text-soft'}`}
                          >
                            {p.title || '未命名'}
                          </span>
                          {active && <Check size={10} className="shrink-0 text-accent" />}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-muted">
                          {TEMPLATE_LABEL[p.template] ?? '空白骨架'} · {p.chapters} 章 ·{' '}
                          {(p.words || 0).toLocaleString()} / {(p.targetWords || 0).toLocaleString()} 字
                        </span>
                      </button>
                      <button
                        className="btn-icon h-5 w-5 shrink-0 opacity-0 hover:text-accent group-hover:opacity-100"
                        title="从书架移除"
                        onClick={() => {
                          if (!window.confirm(`把《${p.title}》从书架移除？这本书的草稿会一起删掉。`)) return
                          void deleteNovel(p.id).catch((err) => notify((err as Error).message, 'err'))
                        }}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  )
                })}
              </div>
              <div className="mt-1 border-t border-line pt-1">
                <button
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] text-accent transition-colors hover:bg-accent-soft/40"
                  onClick={() => {
                    setShelf(false)
                    onNewNovel()
                  }}
                >
                  <Plus size={12} /> 新建小说（立框架）
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 全书字数进度 */}
      <div className="hidden shrink-0 items-center gap-2 2xl:flex">
        <div className="h-[3px] w-[74px] overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent/70" style={{ width: `${Math.max(pct, 0.8)}%` }} />
        </div>
        <span className="readout text-[10px] text-muted">
          {totalWords.toLocaleString()} / {targetWords.toLocaleString()} 字
        </span>
      </div>

      <div className="flex-1" />

      {/* 模型：点开就能看到能不能用，不用猜 */}
      <div className="relative">
        <button
          onClick={() => setModelOpen((v) => !v)}
          className="group flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-accent/45"
          title="点开：填 Key、测试连接、从网关真实列表里选模型"
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className={`absolute inline-flex h-full w-full rounded-full ${modelDot}`} />
            {(modelStatus.state === 'ok' || modelStatus.state === 'checking') && (
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${modelDot} opacity-60`} />
            )}
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">model</span>
            <span className={`readout mt-0.5 max-w-[132px] truncate text-[11.5px] ${modelTone}`}>
              {model.model || '未配置'}
            </span>
          </span>
          {/* 一句话说清状态，省得猜 */}
          <span className={`shrink-0 text-[10px] ${modelTone}`}>
            {modelStatus.state === 'checking'
              ? '体检中'
              : modelStatus.state === 'ok'
                ? '可用'
                : modelStatus.state === 'fail'
                  ? '不可用'
                  : model.apiKey
                    ? '待测'
                    : '缺 Key'}
          </span>
        </button>
        {modelOpen && <ModelPopover onClose={() => setModelOpen(false)} />}
      </div>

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
