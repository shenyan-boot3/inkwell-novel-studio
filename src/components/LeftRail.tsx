import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChevronDown,
  ChevronUp,
  LayoutList,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react'
import { chapterIndexOf, useStore } from '../lib/store'
import { countWords, KIND_COLOR, type MemoryEntry } from '../lib/types'
import { Panel } from './Panel'
import { Badge } from './ui'

export function LeftRail({
  onEditMemory,
  onNewMemory,
  onSuggestOutline,
  onStats,
  onFramework,
  outlineBusy,
  popped,
  onPopout,
}: {
  onEditMemory: (entry: MemoryEntry) => void
  onNewMemory: () => void
  onSuggestOutline: () => void
  onStats: () => void
  onFramework: () => void
  outlineBusy: boolean
  /** 当前弹成大窗的面板 key（null 表示都收在栏里） */
  popped: string | null
  onPopout: (key: string) => void
}) {
  const meta = useStore((s) => s.meta)
  const currentId = useStore((s) => s.currentId)
  const ui = useStore((s) => s.ui)
  const togglePanel = useStore((s) => s.togglePanel)
  const patchMetaSoon = useStore((s) => s.patchMetaSoon)
  const setMemory = useStore((s) => s.setMemory)
  const selectChapter = useStore((s) => s.selectChapter)
  const addChapter = useStore((s) => s.addChapter)
  const removeChapter = useStore((s) => s.removeChapter)
  const moveAny = useStore((s) => s.moveAny)
  const gotoChapter = useStore((s) => s.gotoChapter)

  const [query, setQuery] = useState('')
  const [editPremise, setEditPremise] = useState(false)
  const [premiseDraft, setPremiseDraft] = useState('')

  const memory = meta?.memory ?? []
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = [...memory].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
    if (!q) return list
    return list.filter((m) => (m.title + m.text + m.tags.join(' ')).toLowerCase().includes(q))
  }, [memory, query])

  const idx = chapterIndexOf(meta, currentId)
  const collapsed = (key: string) => ui.collapsed?.[key] ?? false

  const totalWords = meta?.chapters.reduce((n, c) => n + (c.words || 0), 0) ?? 0
  const targetWords = meta?.settings.targetWords ?? 0
  const pct = targetWords > 0 ? Math.min(100, (totalWords / targetWords) * 100) : 0

  const togglePin = (entry: MemoryEntry) => {
    setMemory(memory.map((m) => (m.id === entry.id ? { ...m, pinned: !m.pinned } : m)))
  }
  const remove = (entry: MemoryEntry) => {
    setMemory(memory.filter((m) => m.id !== entry.id))
  }

  return (
    <aside className="flex h-full w-[318px] shrink-0 flex-col gap-2.5 border-r border-line bg-paper/60 p-2.5">
      {/* ---------- 下章要领 ---------- */}
      <Panel
        id="outline"
        label="下章要领"
        collapsed={collapsed('outline')}
        onToggle={() => togglePanel('outline')}
        flex="1 1 160px"
        popped={popped === 'outline'}
        onPopout={() => onPopout('outline')}
        actions={
          <button
            className="btn btn-ghost h-6 px-1.5 text-[11px]"
            onClick={onSuggestOutline}
            disabled={outlineBusy}
            title="让 AI 根据记忆大纲和上文补全要领"
          >
            <Wand2 size={11} className={outlineBusy ? 'animate-pulse-soft' : ''} />
            {outlineBusy ? '思考中' : 'AI 补全'}
          </button>
        }
      >
        <textarea
          value={meta?.nextOutline ?? ''}
          onChange={(e) => patchMetaSoon({ nextOutline: e.target.value })}
          placeholder={'写下这一章必须发生的事：\n· 谁、在哪、要做什么\n· 遇到什么阻力\n· 留下什么钩子'}
          className="scroll-thin flex-1 bg-transparent px-3 py-2.5 text-[12.5px] leading-[1.75] text-soft outline-none placeholder:text-muted/60"
        />
        <div className="flex items-center justify-between border-t border-line px-3 py-1.5">
          <span className="text-[10.5px] text-muted">续写时会作为最高优先级指令</span>
          <span className="readout text-[10.5px] text-muted">{countWords(meta?.nextOutline ?? '')} 字</span>
        </div>
      </Panel>

      {/* ---------- 记忆大纲 ---------- */}
      <Panel
        id="memory"
        label="记忆大纲"
        badge={<Badge>{memory.length}</Badge>}
        collapsed={collapsed('memory')}
        onToggle={() => togglePanel('memory')}
        flex="3 1 0%"
        popped={popped === 'memory'}
        onPopout={() => onPopout('memory')}
        actions={
          <button className="btn-icon" onClick={onNewMemory} title="手动新增一条记忆">
            <Plus size={14} />
          </button>
        }
      >
        <div className="border-b border-line px-2.5 py-1.5">
          {editPremise ? (
            <textarea
              autoFocus
              value={premiseDraft}
              onChange={(e) => setPremiseDraft(e.target.value)}
              onBlur={() => {
                patchMetaSoon({ premise: premiseDraft.trim() })
                setEditPremise(false)
              }}
              rows={3}
              placeholder="一句话说清这本书围绕什么写"
              className="w-full rounded-md bg-panel/60 px-1.5 py-1 text-[11px] leading-relaxed text-ink outline-none"
            />
          ) : (
            <button
              onClick={() => {
                setPremiseDraft(meta?.premise ?? '')
                setEditPremise(true)
              }}
              className="group flex w-full items-start gap-1.5 text-left"
              title="点一下编辑作品主旨"
            >
              <span className="cap mt-[2px] shrink-0">主旨</span>
              <span className="line-clamp-2 text-[10.5px] leading-[1.6] text-soft/85 group-hover:text-ink">
                {meta?.premise || '还没写主旨 —— 点这里补一句，AI 续写会照着走'}
              </span>
            </button>
          )}
        </div>

        <div className="relative border-b border-line px-2.5 py-1.5">
          <Search size={12} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="检索人物、地点、伏笔…"
            className="w-full rounded-md bg-panel/60 py-1 pl-6 pr-2 text-[11.5px] text-ink outline-none placeholder:text-muted/70 focus:bg-panel"
          />
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <div className="px-2 py-6 text-center text-[11.5px] leading-relaxed text-muted">
              {memory.length ? '没有匹配的记忆' : '还没有记忆。写完一节，点正文下方的「提取记忆」，让 AI 读一遍再由你定稿。'}
            </div>
          )}
          {filtered.map((m) => (
            <div
              key={m.id}
              onClick={() => onEditMemory(m)}
              className="group relative cursor-pointer rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:border-line hover:bg-panel/60"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-[5px] w-[5px] shrink-0 rounded-full"
                  style={{ background: KIND_COLOR[m.kind] ?? 'var(--c-muted)' }}
                />
                <span className="truncate text-[12px] font-medium text-ink">{m.title}</span>
                {m.pinned && <Pin size={9} className="shrink-0 text-accent" />}
                <span className="ml-auto hidden shrink-0 items-center gap-0.5 group-hover:flex">
                  <button
                    className="btn-icon h-5 w-5"
                    onClick={(e) => {
                      e.stopPropagation()
                      togglePin(m)
                    }}
                    title={m.pinned ? '取消置顶' : '置顶'}
                  >
                    {m.pinned ? <PinOff size={10} /> : <Pin size={10} />}
                  </button>
                  <button
                    className="btn-icon h-5 w-5 hover:text-accent"
                    onClick={(e) => {
                      e.stopPropagation()
                      remove(m)
                    }}
                    title="删除"
                  >
                    <Trash2 size={10} />
                  </button>
                </span>
                <span className="ml-auto shrink-0 text-[9.5px] text-muted group-hover:hidden">{m.kind}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-[1.6] text-soft/85">{m.text}</p>
            </div>
          ))}
        </div>
      </Panel>

      {/* ---------- 章节 ---------- */}
      <Panel
        id="chapters"
        label="章节"
        badge={<Badge>{meta?.chapters.length ?? 0}</Badge>}
        collapsed={collapsed('chapters')}
        onToggle={() => togglePanel('chapters')}
        flex="1 1 200px"
        popped={popped === 'chapters'}
        onPopout={() => onPopout('chapters')}
        actions={
          <>
            <span className="mr-1 text-[10.5px] text-muted">
              {idx >= 0 ? `${idx + 1} / ${meta?.chapters.length ?? 0}` : '—'}
            </span>
            <button className="btn-icon" onClick={onFramework} title="全书框架：卷、章与字数目标">
              <LayoutList size={13} />
            </button>
            <button className="btn-icon" onClick={onStats} title="写作统计">
              <BarChart3 size={13} />
            </button>
            <button className="btn-icon" onClick={() => addChapter()} title="新建章节">
              <Plus size={14} />
            </button>
          </>
        }
      >
        <div className="scroll-thin flex-1 overflow-y-auto p-1.5">
          {(meta?.chapters ?? []).map((c, i) => {
            const active = c.id === currentId
            const prevVolume = i > 0 ? meta?.chapters[i - 1]?.volume : undefined
            const showVolume = !!c.volume && c.volume !== prevVolume
            return (
              <div key={c.id}>
                {showVolume && (
                  <div className="flex items-center gap-1.5 px-1 pb-1 pt-2">
                    <span className="h-px flex-1 bg-line/80" />
                    <span className="shrink-0 text-[9.5px] tracking-[0.08em] text-muted">{c.volume}</span>
                    <span className="h-px flex-1 bg-line/80" />
                  </div>
                )}
                <div
                  onClick={() => selectChapter(c.id)}
                  className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors ${
                    active
                      ? 'border-accent/35 bg-accent-soft/60'
                      : 'border-transparent hover:border-line hover:bg-panel/60'
                  }`}
                >
                  <span
                    className={`readout w-[22px] shrink-0 text-[10.5px] ${active ? 'text-accent' : 'text-muted'}`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className={`truncate text-[12px] ${active ? 'font-medium text-ink' : 'text-soft'}`}>
                    {c.title || '未命名'}
                  </span>
                  <span className="ml-auto shrink-0 text-[9.5px] text-muted group-hover:hidden">
                    {c.words ? `${c.words}字` : '空白'}
                  </span>
                  <span className="ml-auto hidden shrink-0 items-center gap-0.5 group-hover:flex">
                    <button
                      className="btn-icon h-5 w-5"
                      onClick={(e) => {
                        e.stopPropagation()
                        moveAny(c.id, 'up')
                      }}
                      title="上移一章"
                    >
                      <ArrowUp size={9} />
                    </button>
                    <button
                      className="btn-icon h-5 w-5"
                      onClick={(e) => {
                        e.stopPropagation()
                        moveAny(c.id, 'down')
                      }}
                      title="下移一章"
                    >
                      <ArrowDown size={9} />
                    </button>
                    <button
                      className="btn-icon h-5 w-5 hover:text-accent"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeChapter(c.id)
                      }}
                      title="删除本章"
                    >
                      <Trash2 size={9} />
                    </button>
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="border-t border-line px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[10px] text-muted">
            <span>全书</span>
            <span className="readout">
              {totalWords.toLocaleString()} / {targetWords.toLocaleString()} 字
            </span>
          </div>
          <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent/70" style={{ width: `${Math.max(pct, 0.6)}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-1 border-t border-line p-1.5">
          <button className="btn btn-line h-7 flex-1 text-[11.5px]" onClick={() => gotoChapter(-1)}>
            <ChevronUp size={12} /> 上一章
          </button>
          <button className="btn btn-line h-7 flex-1 text-[11.5px]" onClick={() => gotoChapter(1)}>
            下一章 <ChevronDown size={12} />
          </button>
        </div>
      </Panel>
    </aside>
  )
}
