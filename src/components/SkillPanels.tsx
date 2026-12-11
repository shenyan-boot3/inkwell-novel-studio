import { useEffect, useState } from 'react'
import {
  Check,
  CornerDownLeft,
  Download,
  FolderOpen,
  GitBranch,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { api, chatOnce, parseLooseJson } from '../lib/api'
import { distillLocally } from '../lib/distill'
import { buildDistillMessages } from '../lib/prompts'
import { useStore } from '../lib/store'
import type { Skill, SkillSource } from '../lib/types'
import { Modal } from './ui'

const SOURCE_LABEL: Record<SkillSource, string> = {
  github: 'GitHub',
  distilled: '蒸馏',
  manual: '手写',
}

const SOURCE_COLOR: Record<SkillSource, string> = {
  github: 'var(--c-jade)',
  distilled: 'var(--c-accent)',
  manual: 'var(--c-gold)',
}

/* ============================ 贴 · 蒸馏 ============================ */

export function PastePanel({ onDistilled }: { onDistilled: () => void }) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const notify = useStore((s) => s.notify)
  const draft = useStore((s) => s.draftSkill)
  const setDraftSkill = useStore((s) => s.setDraftSkill)
  const commitDraftSkill = useStore((s) => s.commitDraftSkill)
  const updateSkill = useStore((s) => s.updateSkill)

  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [metrics, setMetrics] = useState<{ label: string; value: string }[]>([])
  const [via, setVia] = useState<'local' | 'ai' | null>(null)

  /** 提炼：有 Key 就先用 AI（读语气、读留白，比量指标细），失败或无 Key 再退回本地 */
  const distill = async () => {
    const src = text.trim()
    if (!src) return
    if (src.replace(/\s/g, '').length < 80) {
      notify('太短了，贴至少两三百字，读出来才准', 'err')
      return
    }

    if (meta && model.apiKey) {
      setBusy(true)
      try {
        const raw = await chatOnce(model, buildDistillMessages(src, meta), {
          json: true,
          maxTokens: 1600,
          temperature: 0.45,
        })
        const parsed = parseLooseJson<{ name?: string; description?: string; content?: string }>(raw)
        if (!parsed?.content) throw new Error('AI 没给出可用规则')
        setDraftSkill({
          id: Math.random().toString(36).slice(2, 10),
          name: (parsed.name || '未命名技法').slice(0, 20),
          description: (parsed.description || '').slice(0, 60),
          content: parsed.content.trim(),
          source: 'distilled',
          enabled: true,
          createdAt: Date.now(),
        })
        setMetrics([])
        setVia('ai')
        setUi({ collapsed: { ...(ui.collapsed ?? {}), skills: false } })
        notify('提炼好了，按住卡片拖到右下角「小说 SKILL」里放手', 'ok')
        onDistilled()
        return
      } catch (err) {
        notify(`AI 提炼没成（${(err as Error).message}），改用本地量一遍`, 'info')
      } finally {
        setBusy(false)
      }
    }

    distillLocal()
  }

  /** 只走本地：不连模型，量句子、段落、对话、心理、套话 */
  const distillLocal = () => {
    const src = text.trim()
    if (!src) return
    if (src.replace(/\s/g, '').length < 80) {
      notify('太短了，贴至少两三百字，量出来才准', 'err')
      return
    }
    const d = distillLocally(src)
    setDraftSkill({
      id: Math.random().toString(36).slice(2, 10),
      name: d.name,
      description: d.description,
      content: d.content,
      source: 'distilled',
      enabled: true,
      createdAt: Date.now(),
    })
    setMetrics(d.metrics)
    setVia('local')
    setUi({ collapsed: { ...(ui.collapsed ?? {}), skills: false } })
    notify('提炼好了，按住卡片拖到右下角「小说 SKILL」里放手', 'ok')
    onDistilled()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          '贴一段你满意的段落，或者直接描述想要的效果：\n「我想要冷一点的白描，短句多，不写心理活动，环境只用声音和温度带过。」'
        }
        className="scroll-thin mx-3 mt-2.5 min-h-[96px] flex-1 resize-none rounded-md border border-line/70 bg-surface px-2.5 py-2 text-[11.5px] leading-[1.8] text-ink outline-none placeholder:text-muted/55 focus:border-accent/50"
      />

      <div className="flex items-center gap-1.5 px-3 py-2">
        <span className="readout text-[10px] text-muted/70">{text.trim().length} 字</span>
        <button
          className="btn btn-ghost ml-auto h-7 px-1.5 text-[10.5px] text-muted"
          onClick={distillLocal}
          disabled={busy || !text.trim()}
          title="不连模型，只量句子、段落、对话、心理与套话"
        >
          只量本地
        </button>
        <button
          className="btn btn-jade h-7 px-2.5 text-[11.5px]"
          onClick={distill}
          disabled={busy || !text.trim()}
          title={model.apiKey ? '用 AI 读语气与留白，失败自动退回本地' : '没填 Key，会自动走本地量词'}
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : <Wand2 size={11} />}
          {busy ? '提炼中' : '提炼'}
        </button>
      </div>

      {draft && (
        <div className="px-2 pb-2">
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', draft.id)
              e.dataTransfer.effectAllowed = 'copy'
              // 拖起来的时候把下面那个面板展开，才有地方放
              setUi({ collapsed: { ...(ui.collapsed ?? {}), skills: false } })
            }}
            className="cursor-grab rounded-lg border border-dashed border-accent/60 bg-accent-soft/30 px-2.5 py-2 active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5">
              <GripVertical size={11} className="shrink-0 text-accent/70" />
              <span className="truncate text-[12px] font-medium text-ink">{draft.name}</span>
              <span
                className="shrink-0 rounded px-1 text-[9px]"
                style={{ color: 'var(--c-accent)', background: 'color-mix(in srgb, var(--c-accent) 12%, transparent)' }}
              >
                {via === 'ai' ? '蒸馏·AI' : '蒸馏·本地'}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-[1.65] text-soft/75">{draft.description}</p>

            {metrics.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {metrics.map((m) => (
                  <span key={m.label} className="rounded bg-panel/70 px-1 py-[1px] text-[9px] text-muted">
                    {m.label} {m.value}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="text-[9.5px] leading-tight text-muted">按住拖到下面「小说 SKILL」里</span>
              <button
                className="btn btn-accent ml-auto h-6 px-2 text-[10.5px]"
                onClick={() => {
                  commitDraftSkill()
                  setText('')
                  setMetrics([])
                }}
              >
                <CornerDownLeft size={10} /> 直接放入
              </button>
              <button
                className="btn btn-ghost h-6 px-1.5 text-[10.5px]"
                onClick={() => {
                  setDraftSkill(null)
                  setMetrics([])
                }}
                title="丢掉这张"
              >
                <X size={10} />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 贴下面直接摆已有的 Skill：勾一下就启用，不用再翻到右下面板 */}
      {(meta?.skills ?? []).length > 0 && (
        <div className="border-t border-line/60 px-2.5 pb-2">
          <div className="flex items-center gap-1.5 pt-1.5">
            <span className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted">
              已提炼的 Skill · {(meta?.skills ?? []).filter((s) => s.enabled).length} 启用
            </span>
          </div>
          <div className="scroll-thin mt-1 max-h-[104px] space-y-0.5 overflow-y-auto">
            {(meta?.skills ?? []).map((s) => (
              <button
                key={s.id}
                onClick={() => updateSkill(s.id, { enabled: !s.enabled })}
                className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left transition-colors hover:bg-panel/60"
                title={s.enabled ? '点击停用（不再写进续写提示）' : '点击启用（写进续写提示）'}
              >
                <span
                  className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                    s.enabled ? 'border-jade bg-jade text-white' : 'border-line bg-surface'
                  }`}
                >
                  {s.enabled && <Check size={8} strokeWidth={3} />}
                </span>
                <span className={`truncate text-[11px] ${s.enabled ? 'text-ink' : 'text-muted'}`}>{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function SkillsPanel({
  onEdit,
  onImport,
}: {
  onEdit: (skill: Skill) => void
  onImport: () => void
}) {
  const meta = useStore((s) => s.meta)
  const updateSkill = useStore((s) => s.updateSkill)
  const removeSkill = useStore((s) => s.removeSkill)
  const draft = useStore((s) => s.draftSkill)
  const commitDraftSkill = useStore((s) => s.commitDraftSkill)

  const [over, setOver] = useState(false)
  const [paths, setPaths] = useState<{ dir: string; files: { id: string; name: string; path: string }[] } | null>(null)

  const skills = meta?.skills ?? []
  const activeCount = skills.filter((s) => s.enabled).length

  // skill 一改，就重新问一遍它们的文件在哪
  useEffect(() => {
    let alive = true
    api
      .skillPaths()
      .then((r) => {
        if (alive) setPaths({ dir: r.dir, files: r.files })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [skills.length, skills.map((s) => s.name).join('|')])

  const reveal = (p: string) => {
    void api.reveal(p).catch(() => undefined)
  }

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col transition-colors ${over ? 'bg-accent-soft/40' : ''}`}
      onDragOver={(e) => {
        if (!draft) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setOver(true)
      }}
      onDragLeave={(e) => {
        // 只有真的离开这一块才撤高亮
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(false)
      }}
      onDrop={(e) => {
        if (!draft) return
        e.preventDefault()
        setOver(false)
        commitDraftSkill()
      }}
    >
      <div className="flex items-center justify-between px-3 pt-2">
        <span className="text-[10.5px] text-muted/80">
          已启用 {activeCount} / {skills.length} · 启用的会写进续写提示
        </span>
        <button className="btn btn-ghost h-6 px-1.5 text-[11px]" onClick={onImport}>
          <Plus size={11} /> 添加
        </button>
      </div>

      {over && (
        <div className="mx-2 mt-1 rounded-md border border-dashed border-accent/70 bg-accent-soft/60 px-2 py-1.5 text-center text-[10.5px] text-accent">
          松手，「{draft?.name}」就放进来了
        </div>
      )}

      <div className="scroll-thin mt-1 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {skills.length === 0 && !over && (
          <div className="mx-1 mt-1 rounded-md border border-dashed border-line/80 px-3 py-5 text-center text-[11px] leading-[1.8] text-muted/80">
            还没有 Skill。
            <br />
            在上面的「贴」里提炼一段写法，
            <br />
            按住卡片拖到这里就能收进来。
          </div>
        )}

        {skills.map((s) => (
          <div
            key={s.id}
            className="group flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-panel/50"
          >
            <button
              onClick={() => updateSkill(s.id, { enabled: !s.enabled })}
              className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                s.enabled ? 'border-jade bg-jade text-white' : 'border-line bg-surface'
              }`}
              title={s.enabled ? '停用' : '启用'}
            >
              {s.enabled && <Check size={9} strokeWidth={3} />}
            </button>

            <button onClick={() => onEdit(s)} className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-1.5">
                <span
                  className={`truncate text-[12px] ${s.enabled ? 'font-medium text-ink' : 'text-soft/70'}`}
                >
                  {s.name}
                </span>
                <span
                  className="shrink-0 rounded px-1 text-[9px]"
                  style={{
                    color: SOURCE_COLOR[s.source],
                    background: `color-mix(in srgb, ${SOURCE_COLOR[s.source]} 12%, transparent)`,
                  }}
                >
                  {SOURCE_LABEL[s.source]}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-[1.65] text-soft/70">
                {s.description || s.content.slice(0, 60)}
              </p>
            </button>

            <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                className="btn-icon h-5 w-5"
                onClick={() => {
                  const f = paths?.files.find((x) => x.id === s.id)
                  if (f) reveal(f.path)
                  else if (paths) reveal(paths.dir)
                }}
                title={paths?.files.find((x) => x.id === s.id)?.path ?? '在文件夹里定位这份 skill'}
              >
                <FolderOpen size={9} />
              </button>
              <button className="btn-icon h-5 w-5" onClick={() => onEdit(s)} title="编辑">
                <Pencil size={9} />
              </button>
              <button
                className="btn-icon h-5 w-5 hover:text-accent"
                onClick={() => removeSkill(s.id)}
                title="删除"
              >
                <Trash2 size={9} />
              </button>
            </span>
          </div>
        ))}
      </div>

      {/* 告诉作者：这些东西到底存在哪个文件里 */}
      <div className="border-t border-line/70 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <FolderOpen size={10} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-muted/85" title={paths?.dir}>
            {paths?.dir ?? '正在定位…'}
          </span>
          <button
            className="btn btn-ghost h-5 shrink-0 px-1 text-[9.5px] text-muted hover:text-accent"
            onClick={() => paths && reveal(paths.dir)}
            title="打开 skill 所在文件夹"
          >
            打开
          </button>
        </div>
        <div className="mt-0.5 text-[9px] leading-relaxed text-muted/70">
          每个 Skill 存成一份 .md，改完这里会自动同步；鼠标移到条目上点文件夹图标可直接定位。
        </div>
      </div>
    </div>
  )
}

/* ============================ 编辑 / 导入 ============================ */

export function SkillEditorModal({
  skill,
  isNew,
  onClose,
}: {
  skill: Skill | null
  isNew: boolean
  onClose: () => void
}) {
  const model = useStore((s) => s.model)
  const addSkill = useStore((s) => s.addSkill)
  const updateSkill = useStore((s) => s.updateSkill)
  const notify = useStore((s) => s.notify)

  const [draft, setDraft] = useState<Skill | null>(skill)
  const [url, setUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [summarizing, setSummarizing] = useState(false)

  useEffect(() => {
    setDraft(skill)
    setUrl(skill?.url ?? '')
  }, [skill?.id])

  if (!draft) return null

  const importFromGithub = async () => {
    if (!url.trim()) return
    setImporting(true)
    try {
      const res = await api.importSkill(url.trim())
      setDraft({
        ...draft,
        name: res.name || draft.name,
        description: res.description || draft.description,
        content: res.content,
        source: 'github',
        url: res.url,
      })
      notify('已读取，确认后点保存', 'ok')
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setImporting(false)
    }
  }

  const summarize = async () => {
    if (!draft.content.trim()) return
    if (!model.apiKey) {
      notify('先在「设置」里填入 API Key', 'err')
      return
    }
    setSummarizing(true)
    try {
      const raw = await chatOnce(model, buildSkillSummaryPrompt(draft.name, draft.content), {
        json: true,
        maxTokens: 400,
        temperature: 0.3,
      })
      const parsed = parseLooseJson<{ description?: string }>(raw)
      if (parsed?.description) setDraft({ ...draft, description: parsed.description })
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setSummarizing(false)
    }
  }

  const save = () => {
    if (!draft.name.trim() || !draft.content.trim()) {
      notify('名字和内容都要有', 'err')
      return
    }
    if (isNew) {
      addSkill({ ...draft, id: draft.id || Math.random().toString(36).slice(2, 10), createdAt: Date.now() })
      notify(`已添加「${draft.name}」`, 'ok')
    } else {
      updateSkill(draft.id, draft)
      notify('已保存', 'ok')
    }
    onClose()
  }

  return (
    <Modal
      open={!!skill}
      onClose={onClose}
      title={isNew ? '添加写作 Skill' : '编辑 Skill'}
      subtitle="Skill 是一段可复用的写作规则，启用的会拼进每次续写的系统提示。"
      width="max-w-[680px]"
      footer={
        <>
          <span className="mr-auto text-[11px] text-muted">{draft.content.length} 字</span>
          <button className="btn btn-ghost h-8" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-accent h-8 px-4" onClick={save}>
            保存
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {/* GitHub 导入 */}
        <div className="rounded-lg border border-line/80 bg-panel/30 p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5">
            <GitBranch size={12} className="text-muted" />
            <span className="cap">从 GitHub 导入</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void importFromGithub()
              }}
              placeholder="https://github.com/user/repo/blob/main/SKILL.md"
              className="field flex-1 font-mono text-[11.5px]"
              spellCheck={false}
            />
            <button className="btn btn-line h-8 shrink-0" onClick={importFromGithub} disabled={importing}>
              {importing ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
              读取
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted/80">
            支持 github.com 文件页链接、raw 链接、gist；仓库根链接会尝试 main/SKILL.md。
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-soft">名字</span>
            <input
              className="field"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="比如「冷叙事·克制白描」"
            />
          </label>
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[12px] font-medium text-soft">
              一句话说明
              <button
                className="text-[10.5px] text-jade hover:underline disabled:opacity-50"
                onClick={summarize}
                disabled={summarizing || !draft.content.trim()}
              >
                {summarizing ? '生成中…' : 'AI 生成'}
              </button>
            </span>
            <input
              className="field"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="这个 skill 管什么、什么时候用"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[12px] font-medium text-soft">
            规则内容
            <span className="text-[10px] font-normal text-muted">
              {draft.source === 'github' ? '来自 GitHub' : draft.source === 'distilled' ? '蒸馏生成' : '手写'}
            </span>
          </span>
          <textarea
            className="field min-h-[220px] font-mono text-[11.5px] leading-[1.75]"
            value={draft.content}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            placeholder={'- 句子短，多用句号收\n- 不写心理活动，只给动作\n- 环境只写声音和温度'}
            spellCheck={false}
          />
        </label>

        <label className="flex items-center gap-2 text-[12px] text-soft">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            className="h-3.5 w-3.5 accent-[var(--c-accent)]"
          />
          启用这个 skill（参与续写）
          {draft.source === 'github' && draft.url && (
            <span className="ml-auto truncate text-[10px] text-muted/70">{draft.url}</span>
          )}
        </label>
      </div>
    </Modal>
  )
}

/** 内联一份提示词，避免再绕一层导出 */
function buildSkillSummaryPrompt(name: string, content: string) {
  return [
    {
      role: 'system' as const,
      content:
        '你在整理一份写作 Skill 的说明书。读内容，用一句话说清它管什么、什么时候该用它。只输出 JSON：{"description":"30字以内的一句话"}',
    },
    { role: 'user' as const, content: `【Skill 名】${name}\n\n【内容】\n${content.slice(0, 6000)}` },
  ]
}

export const SKILL_HELP = '启用的 Skill 会拼进续写提示；在「贴」里提炼的会自动加到这里。'
