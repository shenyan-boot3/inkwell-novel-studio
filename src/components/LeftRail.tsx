import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Trash2,
  Pin,
  PinOff,
  Wand2,
  BarChart3,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import { useStore, chapterIndexOf } from '../lib/store'
import { countWords, KIND_COLOR, type MemoryEntry } from '../lib/types'
import { Badge } from './ui'

export function LeftRail({
  onEditMemory,
  onNewMemory,
  onSuggestOutline,
  onStats,
  outlineBusy,
}: {
  onEditMemory: (entry: MemoryEntry) => void
  onNewMemory: () => void
  onSuggestOutline: () => void
  onStats: () => void
  outlineBusy: boolean
}) {
  const meta = useStore((s) => s.meta)
  const currentId = useStore((s) => s.currentId)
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

  const togglePin = (entry: MemoryEntry) => {
    setMemory(memory.map((m) => (m.id === entry.id ? { ...m, pinned: !m.pinned } : m)))
  }
  const remove = (entry: MemoryEntry) => {
    setMemory(memory.filter((m) => m.id !== entry.id))
  }

  return (
    <aside className="flex h-full w-[320px] shrink-0 flex-col gap-3.5 border-r border-line/60 bg-paper/40 p-3.5">
      {/* ---------- 下章要领 ---------- */}
      <section className="card flex h-[174px] shrink-0 flex-col">
        <div className="card-head">
          <span className="cap">下章要领</span>
          <span className="ml-auto flex items-center gap-1">
            <button
              className="btn btn-ghost h-6 px-1.5 text-[11px]"
              onClick={onSuggestOutline}
              disabled={outlineBusy}
              title="让 AI 根据记忆大纲和上文补全要领"
            >
              <Wand2 size={11} className={outlineBusy ? 'animate-pulse-soft' : ''} />
              {outlineBusy ? '思考中' : 'AI 补全'}
            </button>
          </span>
        </div>
        <textarea
          value={meta?.nextOutline ?? ''}
          onChange={(e) => patchMetaSoon({ nextOutline: e.target.value })}
          placeholder={'写下这一章必须发生的事：\n· 谁、在哪、要做什么\n· 遇到什么阻力\n· 留下什么钩子'}
          className="scroll-thin flex-1 bg-transparent px-3.5 py-3 text-[12.5px] leading-[1.85] text-soft outline-none placeholder:text-muted/55"
        />
        <div className="flex items-center justify-between px-3.5 py-1.5">
          <span className="text-[10px] text-muted/80">续写时作为最高优先级</span>
          <span className="readout text-[10px] text-muted/80">{countWords(meta?.nextOutline ?? '')} 字</span>
        </div>
      </section>

      {/* ---------- 记忆大纲 ---------- */}
      <section className="card flex min-h-0 flex-1 flex-col">
        <div className="card-head">
          <span className="cap">记忆大纲</span>
          <Badge>{memory.length}</Badge>
          <button className="btn-icon ml-auto h-7 w-7" onClick={onNewMemory} title="手动新增一条记忆">
            <Plus size={14} />
          </button>
        </div>

        <div className="border-b border-line/60 px-3.5 py-2">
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

        <div className="relative border-b border-line/60 px-3 py-2">
          <Search size={12} className="absolute left-[18px] top-1/2 -translate-y-1/2 text-muted/70" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="检索人物、地点、伏笔…"
            className="w-full rounded-md bg-panel/50 py-1 pl-6 pr-2 text-[11.5px] text-ink outline-none placeholder:text-muted/60 focus:bg-panel/80"
          />
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <div className="px-3 py-8 text-center text-[11.5px] leading-[1.9] text-muted/80">
              {memory.length ? '没有匹配的记忆' : '还没有记忆。写完一节，点正文下方的「提取记忆」，让 AI 读一遍再由你定稿。'}
            </div>
          )}
          {filtered.map((m) => (
            <div
              key={m.id}
              onClick={() => onEditMemory(m)}
              className="group relative cursor-pointer rounded-md px-2 py-2 transition-colors hover:bg-panel/50"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-[5px] w-[5px] shrink-0 rounded-full"
                  style={{ background: KIND_COLOR[m.kind] ?? 'var(--c-muted)' }}
                />
                <span className="truncate text-[12.5px] font-medium text-ink">{m.title}</span>
                {m.pinned && <Pin size={9} className="shrink-0 text-accent/80" />}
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
                <span className="ml-auto shrink-0 text-[9.5px] text-muted/70 group-hover:hidden">{m.kind}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[10.5px] leading-[1.65] text-soft/70">{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- 章节 ---------- */}
      <section className="card flex max-h-[36%] min-h-[128px] shrink-0 flex-col">
        <div className="card-head">
          <span className="cap">章节</span>
          <Badge>{meta?.chapters.length ?? 0}</Badge>
          <span className="ml-auto text-[10px] text-muted/80">
            {idx >= 0 ? `${idx + 1} / ${meta?.chapters.length ?? 0}` : '—'}
          </span>
          <button className="btn-icon h-7 w-7" onClick={onStats} title="写作统计">
            <BarChart3 size={13} />
          </button>
          <button className="btn-icon h-7 w-7" onClick={() => addChapter()} title="新建章节">
            <Plus size={14} />
          </button>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto p-2">
          {(meta?.chapters ?? []).map((c, i) => {
            const active = c.id === currentId
            return (
              <div
                key={c.id}
                onClick={() => selectChapter(c.id)}
                className={`group flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 transition-colors ${
                  active ? 'bg-accent-soft/55' : 'hover:bg-panel/50'
                }`}
              >
                <span
                  className={`readout w-[20px] shrink-0 text-[10px] ${active ? 'text-accent' : 'text-muted/70'}`}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className={`truncate text-[12.5px] ${active ? 'font-medium text-ink' : 'text-soft'}`}>
                  {c.title || '未命名'}
                </span>
                <span className="ml-auto shrink-0 text-[9.5px] text-muted group-hover:hidden">{c.words || 0}字</span>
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
            )
          })}
        </div>

        <div className="flex items-center gap-2 border-t border-line/60 p-2">
          <button className="btn btn-line h-8 flex-1 text-[11.5px]" onClick={() => gotoChapter(-1)}>
            <ChevronUp size={12} /> 上一章
          </button>
          <button className="btn btn-line h-8 flex-1 text-[11.5px]" onClick={() => gotoChapter(1)}>
            下一章 <ChevronDown size={12} />
          </button>
        </div>
      </section>
    </aside>
  )
}
