import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Loader2,
  Quote,
  CornerDownLeft,
} from 'lucide-react'
import { chatOnce, parseLooseJson } from '../lib/api'
import { buildLexiconMessages } from '../lib/prompts'
import { useStore } from '../lib/store'
import type { AtlasCharacter, AtlasPlace } from '../lib/types'
import { Badge } from './ui'

interface LexItem {
  word: string
  kind: string
  meaning: string
  example: string
}

export function RightRail({
  onEditPlace,
  onNewPlace,
  onEditCharacter,
  onNewCharacter,
  onInsert,
}: {
  onEditPlace: (p: AtlasPlace) => void
  onNewPlace: () => void
  onEditCharacter: (c: AtlasCharacter) => void
  onNewCharacter: () => void
  onInsert: (text: string) => void
}) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const notify = useStore((s) => s.notify)
  const content = useStore((s) => s.content)

  const [atlasOpen, setAtlasOpen] = useState(true)
  const [idea, setIdea] = useState('')
  const [items, setItems] = useState<LexItem[]>([])
  const [loading, setLoading] = useState(false)

  const places = meta?.atlas.places ?? []
  const characters = meta?.atlas.characters ?? []

  const ask = async () => {
    if (!idea.trim() || !meta) return
    if (!model.apiKey) {
      notify('先在「设置」里填入 API Key', 'err')
      return
    }
    setLoading(true)
    try {
      const raw = await chatOnce(model, buildLexiconMessages(idea.trim(), content.slice(-1200), meta), {
        json: true,
        maxTokens: 900,
        temperature: 0.95,
      })
      const parsed = parseLooseJson<{ items: LexItem[] }>(raw)
      setItems(parsed?.items?.filter((i) => i.word) ?? [])
      if (!parsed?.items?.length) notify('AI 没有给出可用的词，换个说法再试', 'info')
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setLoading(false)
    }
  }

  return (
    <aside className="flex h-full w-[336px] shrink-0 flex-col gap-3.5 border-l border-line/60 bg-paper/40 p-3.5">
      {/* ---------- 故事地图 ---------- */}
      <section className={`card flex flex-col ${atlasOpen ? 'min-h-0 flex-1' : 'shrink-0'}`}>
        <div className="card-head">
          <button className="btn-icon -ml-1.5 h-7 w-7" onClick={() => setAtlasOpen((v) => !v)} title="展开 / 收起">
            {atlasOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          <span className="cap">故事地图 · 人物</span>
          <span className="ml-auto flex items-center gap-0.5">
            <button className="btn-icon h-7 w-7" onClick={onNewPlace} title="新增地点">
              <Plus size={13} />
            </button>
          </span>
        </div>

        {atlasOpen && (
          <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
            <div className="map-canvas relative h-[146px] w-full shrink-0 overflow-hidden rounded-md border border-line/70">
              {places.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[11px] text-muted">
                  <span>还没有地点</span>
                  <button className="text-accent underline decoration-dotted" onClick={onNewPlace}>
                    标记第一个方位
                  </button>
                </div>
              )}
              {places.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onEditPlace(p)}
                  className="group absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  title={`${p.name}${p.region ? ` · ${p.region}` : ''}\n${p.note}`}
                >
                  <span className="flex flex-col items-center gap-1">
                    <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                      <span className="absolute h-2.5 w-2.5 rounded-full bg-accent/25 transition-transform group-hover:scale-150" />
                      <span className="h-1.5 w-1.5 rounded-full bg-accent ring-2 ring-surface" />
                    </span>
                    <span className="whitespace-nowrap rounded bg-surface/85 px-1 text-[9.5px] font-medium text-soft shadow-sm">
                      {p.name}
                    </span>
                  </span>
                </button>
              ))}
              <div className="pointer-events-none absolute bottom-1.5 right-2 text-[9px] tracking-[0.2em] text-muted/60">
                ATLAS
              </div>
            </div>

            <div className="flex items-center justify-between px-0.5 pt-0.5">
              <span className="cap">人物</span>
              <button className="btn btn-ghost h-6 px-1.5 text-[11px]" onClick={onNewCharacter}>
                <Plus size={11} /> 添加
              </button>
            </div>

            <div className="flex flex-col gap-1">
              {characters.length === 0 && (
                <div className="rounded-md border border-dashed border-line/80 px-3 py-5 text-center text-[11px] leading-[1.8] text-muted/80">
                  写下主要人物的性格底色，
                  <br />
                  AI 续写时不会把人写崩。
                </div>
              )}
              {characters.map((c) => (
                <button
                  key={c.id}
                  onClick={() => onEditCharacter(c)}
                  className="group flex items-start gap-2.5 rounded-md px-1.5 py-2 text-left transition-colors hover:bg-panel/50"
                >
                  <span
                    className="mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium text-white"
                    style={{ background: c.color || 'var(--c-accent)' }}
                  >
                    {c.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate text-[12.5px] font-medium text-ink">{c.name}</span>
                      <span className="shrink-0 text-[9.5px] text-muted/80">{c.role}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[11px] leading-[1.7] text-soft/75">
                      {c.traits}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ---------- 词句助手 ---------- */}
      <section className="card flex min-h-0 flex-1 flex-col">
        <div className="card-head">
          <span className="cap">词句助手</span>
          <span className="ml-auto text-[10px] text-muted/70">词穷时问一句</span>
        </div>

        <div className="border-b border-line/60 p-3">
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ask()
            }}
            rows={2}
            placeholder="想表达的意思，比如：他心里发怵但嘴上硬撑"
            className="scroll-thin w-full resize-none bg-transparent text-[11.5px] leading-[1.8] text-ink outline-none placeholder:text-muted/60"
          />
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-[10px] text-muted/70">Ctrl + Enter 求词</span>
            <button className="btn btn-jade h-6 px-2 text-[11px]" onClick={ask} disabled={loading || !idea.trim()}>
              {loading ? <Loader2 size={11} className="animate-spin" /> : <Quote size={11} />}
              求词
            </button>
          </div>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto p-2">
          {items.length === 0 && (
            <div className="px-3 py-7 text-center text-[11px] leading-[1.9] text-muted/80">
              AI 会给成语、书面词和口语说法，
              <br />
              点一下就能插进正文光标处。
            </div>
          )}
          {items.map((it, i) => (
            <div key={i} className="group rounded-md px-2 py-2 transition-colors hover:bg-panel/50">
              <div className="flex items-center gap-1.5">
                <span className="text-[12.5px] font-medium text-ink">{it.word}</span>
                <Badge color="var(--c-jade)">{it.kind}</Badge>
                <button
                  className="btn-icon ml-auto hidden h-5 w-5 group-hover:flex"
                  onClick={() => onInsert(it.word)}
                  title="插入到正文光标处"
                >
                  <CornerDownLeft size={10} />
                </button>
              </div>
              <p className="mt-1 text-[10.5px] leading-[1.7] text-muted">{it.meaning}</p>
              {it.example && (
                <p
                  className="mt-1.5 cursor-pointer rounded-sm border-l-2 border-line/80 pl-2 text-[11px] leading-[1.75] text-soft/85 hover:border-accent/50"
                  onClick={() => onInsert(it.example)}
                  title="点击插入整句"
                >
                  {it.example}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </aside>
  )
}
