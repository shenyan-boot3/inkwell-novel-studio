import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Loader2, RefreshCw, SpellCheck, X } from 'lucide-react'
import { chatOnce, parseLooseJson } from '../lib/api'
import { useStore } from '../lib/store'
import { applyFixes, locate, proofreadLocally, type TypoFinding } from '../lib/proofread'
import { Modal } from './ui'

/**
 * 校对：像番茄小说那样，点一下就把这一章的错别字列出来，逐条或一键替换。
 * 本地词表先扫（不用 Key）；有 Key 可再让模型补一轮（标点、叠字、语境错）。
 * 替换按前后文重新定位，文本改过也不会错位。
 */
export function ProofreadModal({
  open,
  onClose,
  getText,
  applyText,
}: {
  open: boolean
  onClose: () => void
  /** 拿当前正文 */
  getText: () => string
  /** 把改好的正文写回去 */
  applyText: (text: string) => void
}) {
  const model = useStore((s) => s.model)
  const notify = useStore((s) => s.notify)

  const [findings, setFindings] = useState<TypoFinding[]>([])
  const [fixedIds, setFixedIds] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [aiRan, setAiRan] = useState(false)

  const scan = () => {
    const text = getText()
    setFindings(proofreadLocally(text))
    setFixedIds(new Set())
    setAiRan(false)
  }

  useEffect(() => {
    if (!open) return
    scan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /** 有 Key 时让模型再补一轮（它读得出语境错，词表读不出） */
  const scanWithAI = async () => {
    const text = getText()
    if (!model.apiKey) {
      notify('没填 API Key：词表已经扫过了，语境错字需要模型才读得出', 'info')
      setAiRan(true)
      return
    }
    setBusy(true)
    try {
      const raw = await chatOnce(
        model,
        [
          {
            role: 'system',
            content:
              '你是中文小说的校对。只找「确定是错别字」的地方：同音错字、形近错字、叠字、半角标点。拿不准的一律不报。只输出 JSON，不要解释：{"typos":[{"wrong":"原文里的错字片段","suggest":"正确写法","before":"错字前5个字","after":"错字后5个字","reason":"为什么错"}]}',
          },
          { role: 'user', content: text.slice(-12000) },
        ],
        { json: true, maxTokens: 1500, temperature: 0.1 },
      )
      const parsed = parseLooseJson<{ typos?: { wrong: string; suggest: string; before?: string; after?: string; reason?: string }[] }>(raw)
      const extra: TypoFinding[] = []
      for (const t of parsed?.typos ?? []) {
        if (!t.wrong || !t.suggest || t.wrong === t.suggest) continue
        // 和本地结果重复的不要
        if (findings.some((f) => f.wrong === t.wrong && f.suggest === t.suggest)) continue
        if (extra.some((f) => f.wrong === t.wrong)) continue
        // 必须真的存在于正文里才收
        if (!text.includes(t.wrong)) continue
        extra.push({
          id: `ai-${extra.length}`,
          wrong: t.wrong,
          suggest: t.suggest,
          before: (t.before ?? text.slice(Math.max(0, text.indexOf(t.wrong) - 10), text.indexOf(t.wrong))),
          after: (t.after ?? text.slice(text.indexOf(t.wrong) + t.wrong.length, text.indexOf(t.wrong) + t.wrong.length + 10)),
          reason: t.reason || 'AI 校对',
        })
      }
      setFindings((prev) => [...prev, ...extra])
      setAiRan(true)
      notify(extra.length ? `AI 又补了 ${extra.length} 处` : 'AI 没有发现新的错字', extra.length ? 'ok' : 'info')
    } catch (err) {
      notify(`AI 校对没跑成：${(err as Error).message}，词表那部分仍然可用`, 'err')
    } finally {
      setBusy(false)
    }
  }

  const fixOne = (f: TypoFinding) => {
    const text = getText()
    const at = locate(text, f)
    if (at < 0) {
      notify('这处已经不在正文里了（可能你改过了），跳过', 'info')
      setFixedIds((s) => new Set(s).add(f.id))
      return
    }
    applyText(text.slice(0, at) + f.suggest + text.slice(at + f.wrong.length))
    setFixedIds((s) => new Set(s).add(f.id))
  }

  const fixAll = () => {
    const pending = findings.filter((f) => !fixedIds.has(f.id))
    if (!pending.length) return
    const { text, applied, missed } = applyFixes(getText(), pending)
    applyText(text)
    setFixedIds(new Set(findings.map((f) => f.id)))
    notify(missed ? `替换了 ${applied} 处，${missed} 处没在正文里找到` : `替换了 ${applied} 处`, 'ok')
  }

  const pending = findings.filter((f) => !fixedIds.has(f.id))
  const text = getText()

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="校对"
      subtitle="错别字、叠字、半角标点。逐条看上下文再替换，拿不准的不动。"
      width="max-w-[640px]"
      footer={
        <>
          <span className="mr-auto text-[11px] text-muted">
            {pending.length ? `待处理 ${pending.length} 处` : '全部处理完'} · 本章 {text.length} 字
          </span>
          <button className="btn btn-ghost h-8" onClick={scan} title="重新扫一遍">
            <RefreshCw size={12} /> 重扫
          </button>
          <button className="btn btn-line h-8" onClick={scanWithAI} disabled={busy} title="让模型补一轮语境错字">
            {busy ? <Loader2 size={12} className="animate-spin" /> : <SpellCheck size={12} />}
            {aiRan ? 'AI 再补一轮' : 'AI 校对'}
          </button>
          <button className="btn btn-accent h-8 px-4" onClick={fixAll} disabled={!pending.length}>
            全部替换
          </button>
        </>
      }
    >
      {findings.length === 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-jade/30 bg-jade-soft/40 px-3 py-6 text-[12px] text-jade">
          <Check size={14} />
          词表扫完：这一章没有命中常见错别字、叠字和半角标点。
        </div>
      )}

      <div className="space-y-1.5">
        {findings.map((f) => {
          const done = fixedIds.has(f.id)
          return (
            <div
              key={f.id}
              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                done ? 'border-line/60 bg-panel/30 opacity-55' : 'border-line hover:border-accent/40'
              }`}
            >
              {done ? (
                <Check size={13} className="mt-[3px] shrink-0 text-jade" />
              ) : (
                <AlertTriangle size={13} className="mt-[3px] shrink-0 text-gold" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] leading-relaxed text-soft">
                  <span className="text-muted">{f.before}</span>
                  <span className="rounded bg-accent/15 px-0.5 font-medium text-accent line-through">{f.wrong}</span>
                  <span className="mx-1 text-muted">→</span>
                  <span className="rounded bg-jade/15 px-0.5 font-medium text-jade">{f.suggest}</span>
                  <span className="text-muted">{f.after}</span>
                </div>
                <div className="mt-0.5 text-[10.5px] text-muted/80">{f.reason}</div>
              </div>
              {!done && (
                <button className="btn btn-line h-6 shrink-0 px-2 text-[10.5px]" onClick={() => fixOne(f)}>
                  替换
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
