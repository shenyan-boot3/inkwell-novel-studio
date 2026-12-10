import { useState } from 'react'
import { CornerDownLeft, Loader2, Plus, Quote, Upload } from 'lucide-react'
import { chatOnce, parseLooseJson } from '../lib/api'
import { buildLexiconMessages } from '../lib/prompts'
import { useStore } from '../lib/store'
import type { AtlasCharacter, AtlasPlace, Skill } from '../lib/types'
import { Panel } from './Panel'
import { PastePanel, SkillEditorModal, SkillsPanel } from './SkillPanels'
import { Badge } from './ui'

interface LexItem {
  word: string
  kind: string
  meaning: string
  example: string
}

/* ---------------- 对话：词句助手 ---------------- */

function ChatPanel({ onInsert }: { onInsert: (text: string) => void }) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const notify = useStore((s) => s.notify)
  const content = useStore((s) => s.content)

  const [idea, setIdea] = useState('')
  const [items, setItems] = useState<LexItem[]>([])
  const [loading, setLoading] = useState(false)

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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line/60 p-2">
        <textarea
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ask()
          }}
          rows={2}
          placeholder="想表达的意思，比如：他心里发怵但嘴上硬撑"
          className="scroll-thin w-full resize-none bg-transparent text-[11.5px] leading-relaxed text-ink outline-none placeholder:text-muted/70"
        />
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[10px] text-muted">Ctrl + Enter 求词</span>
          <button className="btn btn-jade h-6 px-2 text-[11px]" onClick={ask} disabled={loading || !idea.trim()}>
            {loading ? <Loader2 size={11} className="animate-spin" /> : <Quote size={11} />}
            求词
          </button>
        </div>
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto p-1.5">
        {items.length === 0 && (
          <div className="px-2 py-6 text-center text-[11px] leading-relaxed text-muted">
            AI 会给成语、书面词和口语说法，
            <br />
            点一下就能插进正文光标处。
          </div>
        )}
        {items.map((it, i) => (
          <div key={i} className="group rounded-lg px-2 py-1.5 transition-colors hover:bg-panel/60">
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">{it.word}</span>
              <Badge color="var(--c-jade)">{it.kind}</Badge>
              <button
                className="btn-icon ml-auto hidden h-5 w-5 group-hover:flex"
                onClick={() => onInsert(it.word)}
                title="插入到正文光标处"
              >
                <CornerDownLeft size={10} />
              </button>
            </div>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{it.meaning}</p>
            {it.example && (
              <p
                className="mt-1 cursor-pointer rounded border-l-2 border-line pl-2 text-[11px] leading-relaxed text-soft hover:border-accent/60"
                onClick={() => onInsert(it.example)}
                title="点击插入整句"
              >
                {it.example}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------------- 右栏 ---------------- */

export function RightRail({
  onEditPlace,
  onNewPlace,
  onEditCharacter,
  onNewCharacter,
  onInsert,
  popped,
  onPopout,
}: {
  onEditPlace: (p: AtlasPlace) => void
  onNewPlace: () => void
  onEditCharacter: (c: AtlasCharacter) => void
  onNewCharacter: () => void
  onInsert: (text: string) => void
  /** 当前弹成大窗的面板 key（null 表示都收在栏里） */
  popped: string | null
  onPopout: (key: string) => void
}) {
  const meta = useStore((s) => s.meta)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const togglePanel = useStore((s) => s.togglePanel)

  const [editor, setEditor] = useState<{ skill: Skill; isNew: boolean } | null>(null)

  const places = meta?.atlas.places ?? []
  const characters = meta?.atlas.characters ?? []
  const skills = meta?.skills ?? []
  const collapsed = (key: string) => ui.collapsed?.[key] ?? false

  const blankSkill = (): Skill => ({
    id: Math.random().toString(36).slice(2, 10),
    name: '',
    description: '',
    content: '',
    source: 'manual',
    enabled: true,
    createdAt: 0,
  })

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col gap-2.5 border-l border-line bg-paper/60 p-2.5">
      {/* ---------- 故事地图 · 人物 ---------- */}
      <Panel
        id="atlas"
        label="故事地图 · 人物"
        collapsed={collapsed('atlas')}
        onToggle={() => togglePanel('atlas')}
        flex="1.5 1 0%"
        popped={popped === 'atlas'}
        onPopout={() => onPopout('atlas')}
        actions={
          <button className="btn-icon" onClick={onNewPlace} title="新增地点">
            <Plus size={13} />
          </button>
        }
      >
        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
          <div className="map-canvas relative h-[158px] w-full shrink-0 overflow-hidden rounded-lg border border-line">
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

          <div className="flex items-center justify-between px-1 pt-0.5">
            <span className="cap">人物</span>
            <button className="btn btn-ghost h-6 px-1.5 text-[11px]" onClick={onNewCharacter}>
              <Plus size={11} /> 添加
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {characters.length === 0 && (
              <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-[11px] leading-relaxed text-muted">
                写下主要人物的性格底色，
                <br />
                AI 续写时不会把人写崩。
              </div>
            )}
            {characters.map((c) => (
              <button
                key={c.id}
                onClick={() => onEditCharacter(c)}
                className="group flex items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-panel/60"
              >
                <span
                  className="mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                  style={{ background: c.color || 'var(--c-accent)' }}
                >
                  {c.name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1.5">
                    <span className="truncate text-[12px] font-medium text-ink">{c.name}</span>
                    <span className="shrink-0 text-[9.5px] text-muted">{c.role}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[10.5px] leading-[1.6] text-soft/80">
                    {c.traits}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* ---------- 对话 / 贴 ---------- */}
      <Panel
        id="chat"
        label="对话"
        tabs={[
          { key: 'chat', label: '对话' },
          { key: 'paste', label: '贴' },
        ]}
        activeTab={ui.rightTab}
        onTabChange={(k) => setUi({ rightTab: k as 'chat' | 'paste' })}
        collapsed={collapsed('chat')}
        onToggle={() => togglePanel('chat')}
        flex="1 1 0%"
        popped={popped === 'chat'}
        onPopout={() => onPopout('chat')}
      >
        {ui.rightTab === 'paste' ? (
          <PastePanel onDistilled={() => undefined} />
        ) : (
          <ChatPanel onInsert={onInsert} />
        )}
      </Panel>

      {/* ---------- 小说 Skill ---------- */}
      <Panel
        id="skills"
        label="小说 Skill"
        badge={<Badge>{skills.length}</Badge>}
        collapsed={collapsed('skills')}
        onToggle={() => togglePanel('skills')}
        flex="1 1 0%"
        popped={popped === 'skills'}
        onPopout={() => onPopout('skills')}
        actions={
          <button
            className="btn-icon"
            onClick={() => setEditor({ skill: blankSkill(), isNew: true })}
            title="添加 Skill（GitHub 导入或手写）"
          >
            <Plus size={13} />
          </button>
        }
      >
        <SkillsPanel
          onEdit={(s) => setEditor({ skill: s, isNew: false })}
          onImport={() => setEditor({ skill: blankSkill(), isNew: true })}
        />
        {skills.length === 0 && (
          <div className="px-3 pb-2">
            <button
              className="btn btn-line h-7 w-full text-[11px]"
              onClick={() => setEditor({ skill: blankSkill(), isNew: true })}
            >
              <Upload size={11} /> 从 GitHub 导入 SKILL.md
            </button>
          </div>
        )}
      </Panel>

      <SkillEditorModal
        skill={editor?.skill ?? null}
        isNew={editor?.isNew ?? true}
        onClose={() => setEditor(null)}
      />
    </aside>
  )
}
