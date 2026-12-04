import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Plus, RefreshCw, Trash2, Wand2, ArrowRight } from 'lucide-react'
import { chatOnce, parseLooseJson } from '../lib/api'
import { buildExtractMessages, buildMergeMessages } from '../lib/prompts'
import { useStore } from '../lib/store'
import { KIND_COLOR, MEMORY_KINDS, type MemoryEntry, type MemoryKind } from '../lib/types'
import { Modal } from './ui'

const uid = () => Math.random().toString(36).slice(2, 10)

type Step = 'extracting' | 'review' | 'merging' | 'done'

export function MemoryIngestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const content = useStore((s) => s.content)
  const chapterTitle = useStore((s) => s.chapterTitle)
  const setMemory = useStore((s) => s.setMemory)
  const notify = useStore((s) => s.notify)

  const [step, setStep] = useState<Step>('extracting')
  const [summary, setSummary] = useState('')
  const [candidates, setCandidates] = useState<MemoryEntry[]>([])
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ added: number; updated: number; kept: number; total: number } | null>(null)

  const selected = useMemo(() => candidates.filter((c) => picked[c.id]), [candidates, picked])

  const extract = async () => {
    if (!meta) return
    setStep('extracting')
    setError(null)
    setResult(null)
    try {
      const raw = await chatOnce(model, buildExtractMessages(meta, chapterTitle, content), {
        json: true,
        maxTokens: 2200,
        temperature: 0.4,
      })
      const parsed = parseLooseJson<{ summary?: string; entries?: Partial<MemoryEntry>[] }>(raw)
      if (!parsed) throw new Error('AI 返回的不是可解析的 JSON，重试一次或手动添加')
      const list: MemoryEntry[] = (parsed.entries ?? [])
        .filter((e) => (e.title || '').trim())
        .slice(0, 14)
        .map((e) => ({
          id: uid(),
          kind: (MEMORY_KINDS.includes(e.kind as MemoryKind) ? e.kind : '其他') as MemoryKind,
          title: (e.title || '').trim().slice(0, 24),
          text: (e.text || '').trim(),
          tags: Array.isArray(e.tags) ? e.tags.slice(0, 4) : [],
        }))
      setSummary(parsed.summary ?? '')
      setCandidates(list)
      setPicked(Object.fromEntries(list.map((c) => [c.id, true])))
      setStep('review')
      if (!list.length) notify('这一章没有提取到新设定，可以手动补一条', 'info')
    } catch (err) {
      setError((err as Error).message)
      setStep('review')
    }
  }

  useEffect(() => {
    if (!open) return
    setCandidates([])
    setPicked({})
    setSummary('')
    setResult(null)
    void extract()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const commit = async () => {
    if (!meta) return
    if (!selected.length) {
      notify('至少勾选一条再植入', 'info')
      return
    }
    setStep('merging')
    setError(null)
    const before = new Set(meta.memory.map((m) => m.id))
    try {
      const raw = await chatOnce(model, buildMergeMessages(meta.memory, selected), {
        json: true,
        maxTokens: 4000,
        temperature: 0.25,
      })
      const parsed = parseLooseJson<{ entries?: Partial<MemoryEntry>[] }>(raw)
      if (!parsed?.entries?.length) throw new Error('合并结果为空')
      const cleaned: MemoryEntry[] = parsed.entries
        .filter((e) => (e.title || '').trim())
        .map((e) => ({
          id: (e.id || '').trim() || uid(),
          kind: (MEMORY_KINDS.includes(e.kind as MemoryKind) ? e.kind : '其他') as MemoryKind,
          title: (e.title || '').trim().slice(0, 24),
          text: (e.text || '').trim(),
          tags: Array.isArray(e.tags) ? e.tags.slice(0, 4) : [],
          pinned: meta.memory.find((m) => m.id === e.id)?.pinned,
          updatedAt: Date.now(),
        }))
      // 模型偶尔会漏掉旧条目（上下文长、条目多的时候尤其明显）。
      // 凡是 AI 没带回来的旧记忆，原样补回去 —— 一次合并不能把档案弄丢。
      const seen = new Set(cleaned.map((m) => m.id))
      const kept = meta.memory.filter((m) => !seen.has(m.id))
      const merged: MemoryEntry[] = [
        ...cleaned.filter((m, i) => cleaned.findIndex((x) => x.id === m.id) === i),
        ...kept,
      ]
      setMemory(merged)
      const added = merged.filter((m) => !before.has(m.id)).length
      const updated = merged.length - added - kept.length
      setResult({ added, updated, kept: kept.length, total: merged.length })
      setStep('done')
      notify(
        `记忆已植入：新增 ${added} 条，更新 ${updated} 条${kept.length ? `，原样保留 ${kept.length} 条` : ''}`,
        'ok',
      )
    } catch (err) {
      setError(`合并失败：${(err as Error).message}`)
      setStep('review')
    }
  }

  const patch = (id: string, next: Partial<MemoryEntry>) =>
    setCandidates((list) => list.map((c) => (c.id === id ? { ...c, ...next } : c)))

  const addBlank = () => {
    const entry: MemoryEntry = { id: uid(), kind: '其他', title: '', text: '', tags: [] }
    setCandidates((l) => [...l, entry])
    setPicked((p) => ({ ...p, [entry.id]: true }))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="提取记忆 · 人工批改后植入"
      subtitle="AI 只负责列候选，最终写进记忆大纲的是你点头的版本。"
      width="max-w-[760px]"
      footer={
        step === 'done' ? (
          <button className="btn btn-accent h-8 px-4" onClick={onClose}>
            完成
          </button>
        ) : (
          <>
            <button className="btn btn-ghost h-8 mr-auto" onClick={extract} disabled={step !== 'review'}>
              <RefreshCw size={12} /> 重新提取
            </button>
            <button className="btn btn-ghost h-8" onClick={onClose}>
              取消
            </button>
            <button
              className="btn btn-jade h-8 px-4"
              onClick={commit}
              disabled={step !== 'review' || !selected.length}
            >
              {step === 'merging' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              植入完成（AI 合并）
            </button>
          </>
        )
      }
    >
      {/* 进度 */}
      <div className="mb-4 flex items-center gap-1.5 text-[10.5px]">
        {[
          ['extracting', '读取正文'],
          ['review', '人工批改'],
          ['merging', 'AI 合并'],
          ['done', '写入记忆'],
        ].map(([key, label], i) => {
          const order = ['extracting', 'review', 'merging', 'done']
          const active = order.indexOf(step) >= i
          return (
            <div key={key} className="flex items-center gap-1.5">
              {i > 0 && <ArrowRight size={10} className="text-line" />}
              <span
                className={`rounded px-1.5 py-0.5 ${
                  active ? 'bg-accent-soft text-accent' : 'bg-panel text-muted'
                }`}
              >
                {label}
              </span>
            </div>
          )
        })}
        <span className="ml-auto text-muted">{chapterTitle || '当前章节'} · {content.length} 字符</span>
      </div>

      {step === 'extracting' && (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted">
          <Loader2 size={18} className="animate-spin text-jade" />
          <span className="text-[12px]">AI 正在通读本章，挑出值得长期记住的设定…</span>
        </div>
      )}

      {step === 'merging' && (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted">
          <Loader2 size={18} className="animate-spin text-accent" />
          <span className="text-[12px]">正在把新条目与旧档案合并去重…</span>
        </div>
      )}

      {step === 'done' && result && (
        <div className="flex flex-col items-center justify-center gap-2 py-16">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-jade-soft text-jade">
            <Check size={18} />
          </div>
          <span className="text-[13px] text-ink">已写入记忆大纲</span>
          <span className="text-[11.5px] text-muted">
            新增 {result.added} 条 · 更新 {result.updated} 条
            {result.kept ? ` · 原样保留 ${result.kept} 条` : ''} · 现有 {result.total} 条
          </span>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-3">
          {error && (
            <div className="rounded-lg border border-accent/30 bg-accent-soft/50 px-3 py-2 text-[11.5px] leading-relaxed text-accent">
              {error}
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="cap">本章摘要</span>
              <span className="text-[10px] text-muted">会存进章节记忆，不进正文</span>
            </div>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={2}
              className="field leading-relaxed"
              placeholder="这一章发生了什么（可选）"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="cap">
              候选条目 · 已选 {selected.length} / {candidates.length}
            </span>
            <button className="btn btn-ghost h-6 px-1.5 text-[11px]" onClick={addBlank}>
              <Plus size={11} /> 手动加一条
            </button>
          </div>

          <div className="space-y-2">
            {candidates.map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-2 transition-colors ${
                  picked[c.id] ? 'border-jade/35 bg-jade-soft/25' : 'border-line bg-surface opacity-60'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setPicked((p) => ({ ...p, [c.id]: !p[c.id] }))}
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                      picked[c.id] ? 'border-jade bg-jade text-white' : 'border-line'
                    }`}
                  >
                    {picked[c.id] && <Check size={10} />}
                  </button>
                  <select
                    value={c.kind}
                    onChange={(e) => patch(c.id, { kind: e.target.value as MemoryKind })}
                    className="rounded border border-line bg-surface px-1 py-0.5 text-[10.5px] outline-none"
                    style={{ color: KIND_COLOR[c.kind] }}
                  >
                    {MEMORY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <input
                    value={c.title}
                    onChange={(e) => patch(c.id, { title: e.target.value })}
                    className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] font-medium text-ink outline-none hover:border-line focus:border-accent/50"
                    placeholder="标题"
                  />
                  <button
                    className="btn-icon h-5 w-5 hover:text-accent"
                    onClick={() => setCandidates((l) => l.filter((x) => x.id !== c.id))}
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
                <textarea
                  value={c.text}
                  onChange={(e) => patch(c.id, { text: e.target.value })}
                  rows={2}
                  className="mt-1 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-[11.5px] leading-relaxed text-soft outline-none hover:border-line focus:border-accent/50"
                  placeholder="需要记住的事实"
                />
                <input
                  value={c.tags.join('、')}
                  onChange={(e) => patch(c.id, { tags: e.target.value.split(/[、,，\s]+/).filter(Boolean) })}
                  className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-[10.5px] text-muted outline-none hover:border-line focus:border-accent/50"
                  placeholder="关键词，用顿号分隔"
                />
              </div>
            ))}
          </div>

          {!candidates.length && !error && (
            <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-[11.5px] leading-relaxed text-muted">
              没有候选条目。可能是这一章信息量太少，也可能模型没按 JSON 返回。
              <br />
              点左下角「手动加一条」，或「重新提取」。
            </div>
          )}

          <p className="flex items-start gap-1 text-[10.5px] leading-relaxed text-muted">
            <Wand2 size={11} className="mt-[2px] shrink-0" />
            点「植入完成」后，AI 会把勾选的条目与现有 {meta?.memory.length ?? 0} 条记忆合并去重，再整体写回。合并结果不会覆盖你没有涉及的内容。
          </p>
        </div>
      )}
    </Modal>
  )
}

export function MemoryEditModal({
  entry,
  onClose,
  onSave,
}: {
  entry: MemoryEntry | null
  onClose: () => void
  onSave: (entry: MemoryEntry) => void
}) {
  const [draft, setDraft] = useState<MemoryEntry | null>(entry)

  useEffect(() => setDraft(entry), [entry])

  if (!draft) return null

  return (
    <Modal
      open={!!entry}
      onClose={onClose}
      title="编辑记忆条目"
      subtitle="改这里就是改 AI 的世界观。写得越具体，续写越不容易跑偏。"
      width="max-w-[560px]"
      footer={
        <>
          <button className="btn btn-ghost h-8" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-accent h-8 px-4"
            onClick={() => {
              onSave({ ...draft, updatedAt: Date.now() })
              onClose()
            }}
          >
            保存
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="cap">类型</span>
          <select
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as MemoryKind })}
            className="rounded-md border border-line bg-surface px-2 py-1 text-[12px] outline-none"
          >
            {MEMORY_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <span className="ml-auto text-[10px] text-muted">
            {draft.updatedAt ? new Date(draft.updatedAt).toLocaleString('zh-CN') : ''}
          </span>
        </div>
        <input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          className="field text-[13px] font-medium"
          placeholder="标题，比如「周李果」「地窖」"
        />
        <textarea
          value={draft.text}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          rows={6}
          className="field leading-relaxed"
          placeholder="需要 AI 一直记住的事实"
        />
        <input
          value={draft.tags.join('、')}
          onChange={(e) => setDraft({ ...draft, tags: e.target.value.split(/[、,，\s]+/).filter(Boolean) })}
          className="field text-[12px]"
          placeholder="关键词，用顿号分隔（触发检索用）"
        />
      </div>
    </Modal>
  )
}
