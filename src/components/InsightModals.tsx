import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Check,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { api, chatOnce, parseLooseJson } from '../lib/api'
import { checkLocally } from '../lib/checkup'
import { buildContinuityMessages } from '../lib/prompts'
import { dailyDeltas, loadDaily } from '../lib/stats'
import { useStore } from '../lib/store'
import { countWords } from '../lib/types'
import { Modal } from './ui'

/* ============================ 衔接检查 ============================ */

interface Issue {
  level: '严重' | '提醒' | '建议'
  where: string
  problem: string
  fix: string
}
interface CheckResult {
  score: number
  summary: string
  issues: Issue[]
}

const LEVEL_COLOR: Record<string, string> = {
  严重: 'var(--c-accent)',
  提醒: 'var(--c-gold)',
  建议: 'var(--c-jade)',
}

export function ContinuityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const content = useStore((s) => s.content)
  const chapterTitle = useStore((s) => s.chapterTitle)
  const currentId = useStore((s) => s.currentId)
  const notify = useStore((s) => s.notify)

  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLocal, setIsLocal] = useState(true)

  /** 本地扫：不连模型，查重复段落、人名异写、引号、长句、套话 */
  const runLocal = () => {
    if (!meta || !currentId) return
    const idx = meta.chapters.findIndex((c) => c.id === currentId)
    const prev = idx > 0 ? '' : ''
    const names = [
      ...(meta.memory ?? []).filter((m) => m.kind === '人物').map((m) => m.title.trim()),
      ...(meta.atlas?.characters ?? []).map((c) => c.name.trim()),
    ].filter((n) => n.length >= 2 && n.length <= 4)
    const avg = meta.chapters.length
      ? Math.round(meta.chapters.reduce((n, c) => n + (c.words || 0), 0) / meta.chapters.length)
      : 0
    const res = checkLocally(content, prev, [...new Set(names)], countWords(content), avg)
    setResult({ score: res.score, summary: res.summary, issues: res.issues })
    setIsLocal(true)
    setError(null)
  }

  /** AI 深查：有 Key 才用，读情节与设定冲突 */
  const runAI = async () => {
    if (!meta || !currentId) return
    if (!model.apiKey) {
      setError('没填 API Key。上面的本地扫描不用模型，已经查了重复、人名、引号、长句和套话。')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const idx = meta.chapters.findIndex((c) => c.id === currentId)
      let prev = ''
      if (idx > 0) {
        try {
          prev = (await api.chapter(meta.chapters[idx - 1].id)).content
        } catch {
          prev = ''
        }
      }
      const raw = await chatOnce(model, buildContinuityMessages(meta, chapterTitle, content, prev), {
        json: true,
        maxTokens: 1800,
        temperature: 0.2,
      })
      const parsed = parseLooseJson<CheckResult>(raw)
      if (!parsed) throw new Error('AI 没有返回可解析的结果，再试一次')
      setResult({
        score: Math.max(0, Math.min(100, Number(parsed.score) || 0)),
        summary: parsed.summary ?? '',
        issues: (parsed.issues ?? []).filter((i) => i.problem).slice(0, 10),
      })
      setIsLocal(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setResult(null)
    setError(null)
    runLocal()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const score = result?.score ?? 0
  const ring = 2 * Math.PI * 26
  const color = score >= 85 ? 'var(--c-jade)' : score >= 60 ? 'var(--c-gold)' : 'var(--c-accent)'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="衔接检查"
      subtitle="拿这一章的正文，跟记忆大纲、人物档案和上一章结尾逐项对一遍。"
      width="max-w-[680px]"
      footer={
        <>
          <span className="mr-auto text-[11px] text-muted">
            {isLocal ? '本地扫描' : 'AI 深查'} · {countWords(content)} 字 · {meta?.memory.length ?? 0} 条记忆
          </span>
          <button className="btn btn-ghost h-8" onClick={runLocal} disabled={loading} title="不用模型，查重复段落、人名异写、引号、长句、套话">
            <RefreshCw size={12} /> 本地扫
          </button>
          <button className="btn btn-line h-8" onClick={runAI} disabled={loading} title="用模型读情节与设定冲突">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            AI 深查
          </button>
          <button className="btn btn-accent h-8 px-4" onClick={onClose}>
            关闭
          </button>
        </>
      }
    >
      {loading && (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted">
          <Loader2 size={18} className="animate-spin text-jade" />
          <span className="text-[12px]">正在核对人物、地点、时间与设定…</span>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-lg border border-accent/30 bg-accent-soft/50 px-3 py-2 text-[11.5px] leading-relaxed text-accent">
          {error}
        </div>
      )}

      {result && !loading && (
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-xl border border-line bg-panel/40 p-3">
            <div className="relative h-[68px] w-[68px] shrink-0">
              <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                <circle cx="30" cy="30" r="26" fill="none" stroke="var(--c-line)" strokeWidth="5" />
                <circle
                  cx="30"
                  cy="30"
                  r="26"
                  fill="none"
                  stroke={color}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={`${(score / 100) * ring} ${ring}`}
                />
              </svg>
              <span className="readout absolute inset-0 flex items-center justify-center text-[16px] font-semibold text-ink">
                {score}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                <ShieldCheck size={13} style={{ color }} />
                连贯度 {score} / 100
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-soft">{result.summary || '—'}</p>
            </div>
          </div>

          {result.issues.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 rounded-lg border border-jade/25 bg-jade-soft/30 py-8 text-center">
              <Check size={16} className="text-jade" />
              <span className="text-[12px] text-ink">没查出矛盾</span>
              <span className="text-[10.5px] text-muted">人物、地点、时间都对得上，可以放心接着写</span>
            </div>
          ) : (
            <div className="space-y-2">
              {result.issues.map((it, i) => (
                <div key={i} className="rounded-lg border border-line bg-surface p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded px-1.5 py-[1px] text-[10px] font-medium"
                      style={{
                        color: LEVEL_COLOR[it.level] ?? 'var(--c-muted)',
                        background: `color-mix(in srgb, ${LEVEL_COLOR[it.level] ?? 'var(--c-muted)'} 13%, transparent)`,
                      }}
                    >
                      {it.level || '提醒'}
                    </span>
                    <span className="truncate text-[11px] text-muted">{it.where}</span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-ink">{it.problem}</p>
                  {it.fix && (
                    <p className="mt-1 flex items-start gap-1 text-[11px] leading-relaxed text-jade">
                      <Sparkles size={10} className="mt-[3px] shrink-0" />
                      {it.fix}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/* ============================ 写作统计 ============================ */

export function StatsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const meta = useStore((s) => s.meta)

  const chapters = meta?.chapters ?? []
  const total = chapters.reduce((n, c) => n + (c.words || 0), 0)
  const longest = chapters.reduce((a, c) => (c.words > (a?.words ?? 0) ? c : a), chapters[0])
  const daily = useMemo(() => dailyDeltas(loadDaily()).slice(-14), [open])
  const maxDaily = Math.max(1, ...daily.map((d) => d.words))
  const maxChapter = Math.max(1, ...chapters.map((c) => c.words || 0))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="写作统计"
      subtitle="只统计本机草稿。日更数据从你第一次保存开始累积。"
      width="max-w-[620px]"
      footer={
        <button className="btn btn-accent h-8 px-4" onClick={onClose}>
          关闭
        </button>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-4 gap-2">
          {[
            ['总字数', total.toLocaleString(), '字'],
            ['章节', String(chapters.length), '章'],
            ['平均', chapters.length ? Math.round(total / chapters.length).toLocaleString() : '0', '字/章'],
            ['最长', (longest?.words ?? 0).toLocaleString(), longest?.title?.slice(0, 6) || '—'],
          ].map(([label, value, unit]) => (
            <div key={label} className="rounded-lg border border-line bg-panel/40 px-2.5 py-2">
              <div className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</div>
              <div className="readout mt-0.5 text-[15px] font-semibold text-ink">{value}</div>
              <div className="truncate text-[9.5px] text-muted">{unit}</div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <BarChart3 size={12} className="text-accent" />
            <span className="cap">各章字数</span>
          </div>
          <div className="flex h-[112px] items-end gap-1.5 rounded-lg border border-line bg-panel/30 px-3 pb-1.5 pt-2">
            {chapters.map((c, i) => (
              <div
                key={c.id}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                title={`${i + 1}. ${c.title} · ${c.words} 字`}
              >
                <span className="readout text-[9px] text-muted opacity-0 transition-opacity group-hover:opacity-100">
                  {c.words || 0}
                </span>
                <div
                  className="w-full rounded-t-[3px] bg-accent/35 transition-colors group-hover:bg-accent"
                  style={{ height: `${Math.max(4, ((c.words || 0) / maxChapter) * 74)}%` }}
                />
                <span className="readout text-[8.5px] text-muted">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <TrendingUp size={12} className="text-jade" />
            <span className="cap">最近 14 天日更</span>
            <span className="ml-auto text-[10px] text-muted">
              今日 +{daily[daily.length - 1]?.words ?? 0} 字
            </span>
          </div>
          {daily.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line py-6 text-center text-[11px] text-muted">
              还没有记录。保存一次正文就会开始累计。
            </div>
          ) : (
            <div className="flex h-[72px] items-end gap-1.5 rounded-lg border border-line bg-panel/30 px-2 pb-1 pt-2">
              {daily.map((d) => (
                <div key={d.date} className="group relative flex flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className="w-full rounded-t-[2px] bg-jade/45 transition-colors group-hover:bg-jade"
                    style={{ height: `${Math.max(2, (d.words / maxDaily) * 52)}px` }}
                    title={`${d.date} · ${d.words} 字`}
                  />
                  <span className="text-[8px] text-muted">{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="flex items-start gap-1 text-[10.5px] leading-relaxed text-muted">
          <Info size={11} className="mt-[2px] shrink-0" />
          字数按中日韩字符 + 英文单词计；数据存在浏览器 localStorage，清缓存会丢，但正文不受影响。
        </p>
      </div>
    </Modal>
  )
}

/* ============================ 全文检索 ============================ */

export function SearchModal({
  open,
  onClose,
  onJump,
}: {
  open: boolean
  onClose: () => void
  onJump: (chapterId: string) => void
}) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ chapterId: string; title: string; index: number; snippet: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) {
      setQ('')
      setHits([])
      setTouched(false)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const term = q.trim()
    if (!term) {
      setHits([])
      setTouched(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const res = await api.search(term)
        setHits(res.hits)
        setTouched(true)
      } catch {
        setHits([])
      } finally {
        setLoading(false)
      }
    }, 260)
    return () => clearTimeout(timer)
  }, [q, open])

  const mark = (snippet: string) => {
    const term = q.trim()
    if (!term) return snippet
    const parts = snippet.split(term)
    return parts.map((p, i) => (
      <span key={i}>
        {p}
        {i < parts.length - 1 && <mark className="rounded bg-accent-soft px-0.5 text-accent">{term}</mark>}
      </span>
    ))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="全文检索"
      subtitle="在所有章节正文里找词。点结果直接跳过去。"
      width="max-w-[640px]"
      footer={
        <span className="mr-auto text-[11px] text-muted">
          {loading ? '搜索中…' : touched ? `${hits.length} 处命中` : '输入关键词开始'}
        </span>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="人物名、地名、某句台词…"
            className="field pl-8"
          />
        </div>

        <div className="space-y-1.5">
          {hits.map((h, i) => (
            <button
              key={i}
              onClick={() => {
                onJump(h.chapterId)
                onClose()
              }}
              className="w-full rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-panel/60"
            >
              <div className="flex items-center gap-1.5">
                <span className="readout text-[10px] text-muted">{String(h.index + 1).padStart(2, '0')}</span>
                <span className="truncate text-[12px] font-medium text-ink">{h.title}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-soft/85">{mark(h.snippet)}</p>
            </button>
          ))}
          {touched && !hits.length && !loading && (
            <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-6 text-[11.5px] text-muted">
              <AlertTriangle size={12} /> 没找到「{q}」
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
