import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CircleSlash, ListChecks, Loader2, PlugZap, RefreshCw, Sparkles, Wand2, X } from 'lucide-react'
import { chatOnce, api } from '../lib/api'
import { useStore } from '../lib/store'

/**
 * 「模型」小窗：点顶栏那颗标签就打开。
 *
 * 目的只有一个 —— 别再让人猜「到底连没连上、能不能用」。
 * 这里把地址、模型名、Key 是否填、上次体检结果、网关真实返回的模型清单
 * 全摊在一处，能用绿灯、不能用就说清为什么。
 */
export function ModelPopover({ onClose }: { onClose: () => void }) {
  const model = useStore((s) => s.model)
  const setModel = useStore((s) => s.setModel)
  const status = useStore((s) => s.modelStatus)
  const checkModel = useStore((s) => s.checkModel)
  const setAiError = useStore((s) => s.setAiError)

  const [filter, setFilter] = useState('')
  const [pulling, setPulling] = useState(false)
  const [showList, setShowList] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [sample, setSample] = useState<string | null>(null)
  const [sampling, setSampling] = useState(false)
  const [checks, setChecks] = useState<{ key: string; label: string; ok: boolean; detail: string; ms: number }[] | null>(
    null,
  )
  const [checking, setChecking] = useState(false)

  type BenchResult = {
    model: string
    ok: boolean
    ms: number
    score: number
    quality: number
    sample: string
    error?: string
  }
  const [bench, setBench] = useState<BenchResult[] | null>(null)
  const [benching, setBenching] = useState(false)
  const [benchNote, setBenchNote] = useState('')

  /** 全面自检：续写用流式、体检/提炼用 JSON，各自打一遍，谁不行一目了然 */
  const selfcheck = async () => {
    setChecking(true)
    setChecks(null)
    try {
      const r = await api.selfcheck(model)
      setChecks(r.checks ?? [])
      if (r.error) setAiError(r.error)
    } catch (err) {
      setAiError((err as Error).message)
    } finally {
      setChecking(false)
    }
  }

  const hiddenModels = useStore((s) => s.hiddenModels)
  const hideModels = useStore((s) => s.hideModels)
  const unhideModel = useStore((s) => s.unhideModel)
  const unhideAll = useStore((s) => s.unhideAll)

  /**
   * 智能选模型：并发快速测所有模型，按质量 70% + 速度 30% 打分。
   * 自动切到最优的那个，把用不了的全部隐藏（当前模型除外）。
   */
  const smartPick = async () => {
    setBenching(true)
    setBench(null)
    setBenchNote('')
    try {
      let models = status.models
      if (!models.length) {
        const p = await api.ping(model)
        models = p.models ?? []
      }
      if (!models.length) {
        setBenchNote('这个网关不提供模型清单，只能手填模型名后逐个测')
        return
      }
      const r = await api.benchmark(model, models)
      setBench(r.results ?? [])
      const bad = (r.results ?? []).filter((x) => !x.ok).map((x) => x.model)
      if (bad.length) hideModels(bad)
      if (r.recommended) {
        setModel({ model: r.recommended, maxTokens: Math.max(model.maxTokens, 1024) })
        setAiError(null)
        void checkModel()
        const best = r.results.find((x) => x.model === r.recommended)
        setBenchNote(
          `已选中 ${r.recommended} · 评分 ${best?.score ?? 0}（质量 ${best?.quality ?? 0}，${best?.ms ?? 0}ms）` +
            (bad.length ? ` · 已隐藏 ${bad.length} 个用不了的` : ''),
        )
      } else {
        setBenchNote('这些模型没有一个能用，检查 Key 和 Base URL')
      }
    } catch (err) {
      setBenchNote(`没跑成：${(err as Error).message}`)
    } finally {
      setBenching(false)
    }
  }

  const hasKey = model.apiKey.trim().length > 0
  const dot =
    status.state === 'checking'
      ? 'bg-gold'
      : status.state === 'ok'
        ? 'bg-jade'
        : status.state === 'fail'
          ? 'bg-accent'
          : hasKey
            ? 'bg-gold'
            : 'bg-muted'

  const usable = status.models.filter((m) => !hiddenModels.includes(m))
  const shown = filter.trim()
    ? usable.filter((m) => m.toLowerCase().includes(filter.trim().toLowerCase()))
    : usable

  // 「试写一句」：真的让模型写一行中文，验证它能出正文，不只是能连上
  const trySample = async () => {
    setSampling(true)
    setSample(null)
    try {
      const text = await chatOnce(
        model,
        [
          { role: 'system', content: '你是中文小说写手，只输出正文，不超过 40 字。' },
          { role: 'user', content: '写一句夜里的巷子，冷一点。' },
        ],
        { maxTokens: 128, temperature: 0.8 },
      )
      setSample(text.trim())
      setAiError(null)
    } catch (err) {
      setSample(null)
      setAiError((err as Error).message)
    } finally {
      setSampling(false)
    }
  }

  const test = async () => {
    const ok = await checkModel()
    if (ok) setAiError(null)
  }

  const pull = async () => {
    setPulling(true)
    try {
      await checkModel()
      setShowList(true)
    } finally {
      setPulling(false)
    }
  }

  // 打开时若还没体检过，自动打一次，别让人干等
  useEffect(() => {
    if (status.state === 'idle') void checkModel()
  }, [status.state, checkModel])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute right-0 top-10 z-50 w-[380px] animate-fade-up rounded-xl border border-line bg-surface p-3 shadow-float">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className={`absolute inline-flex h-full w-full rounded-full ${dot}`} />
            {(status.state === 'checking' || status.state === 'ok') && (
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${dot} opacity-50`} />
            )}
          </span>
          <span className="flex-1 text-[12.5px] font-semibold text-ink">
            {status.state === 'checking'
              ? '正在体检…'
              : status.state === 'ok'
                ? `对话可用${status.latency ? ` · ${status.latency}ms` : ''}`
                : status.state === 'fail'
                  ? status.listOk
                    ? '列表能拉，但对话调不通'
                    : '用不了'
                  : hasKey
                    ? '还没体检'
                    : '没填 API Key'}
          </span>
          <button className="btn-icon h-5 w-5" onClick={onClose} title="关闭">
            <X size={12} />
          </button>
        </div>

        {status.state === 'fail' && status.error && (
          <div className="mt-2 flex gap-1.5 rounded-lg border border-accent/30 bg-accent-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-accent">
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            <span className="break-all">{status.error}</span>
          </div>
        )}

        {/* 智能选模型：一键测完所有模型，自动挑最快最稳的 */}
        <button
          className="btn btn-accent mt-2 h-8 w-full text-[11.5px]"
          onClick={smartPick}
          disabled={benching}
          title="并发快测所有模型，按质量与延迟打分，自动选中最优、隐藏用不了的"
        >
          {benching ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
          {benching ? '正在测所有模型…' : '智能选模型（自动挑最快最稳的）'}
        </button>
        {benchNote && (
          <div className="mt-1.5 rounded-lg border border-jade/30 bg-jade-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-soft">
            {benchNote}
          </div>
        )}
        {bench && bench.length > 0 && (
          <div className="scroll-thin mt-1.5 max-h-36 space-y-0.5 overflow-y-auto rounded-lg border border-line p-1">
            {bench.map((b) => (
              <div key={b.model} className="flex items-center gap-1.5 rounded px-1.5 py-1 text-[10.5px]">
                {b.ok ? <Check size={10} className="shrink-0 text-jade" /> : <X size={10} className="shrink-0 text-accent" />}
                <span className={`min-w-0 flex-1 truncate font-mono ${b.ok ? 'text-ink' : 'text-muted line-through'}`}>
                  {b.model}
                </span>
                {b.ok ? (
                  <span className="shrink-0 text-muted">
                    分 <span className="readout text-soft">{b.score}</span> · {b.ms}ms
                  </span>
                ) : (
                  <span className="shrink-0 text-accent/80">{b.error?.slice(0, 24)}</span>
                )}
              </div>
            ))}
          </div>
        )}

        {status.state === 'ok' && status.sample && (
          <div className="mt-2 rounded-lg border border-jade/30 bg-jade-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-soft">
            <span className="text-jade">真的回了一句：</span>
            {status.sample}
          </div>
        )}

        <div className="mt-2.5 space-y-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted">Base URL</span>
            <input
              className="field mt-0.5 font-mono text-[11.5px]"
              value={model.baseUrl}
              onChange={(e) => setModel({ baseUrl: e.target.value })}
              spellCheck={false}
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted">模型名</span>
            <div className="mt-0.5 flex gap-1.5">
              <input
                className="field font-mono text-[11.5px]"
                value={model.model}
                onChange={(e) => setModel({ model: e.target.value })}
                spellCheck={false}
              />
              <button
                className="btn btn-line h-8 shrink-0 px-2 text-[11px]"
                onClick={pull}
                disabled={pulling}
                title="向网关要一次模型清单，从真实列表里挑，不用猜"
              >
                {pulling ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                拉取
              </button>
            </div>
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted">
              API Key {hasKey && <span className="text-jade">· 已填</span>}
            </span>
            <input
              className="field mt-0.5 font-mono text-[11.5px]"
              type="password"
              value={model.apiKey}
              onChange={(e) => setModel({ apiKey: e.target.value })}
              placeholder="sk-…"
              spellCheck={false}
            />
          </label>

          <div className="flex items-center gap-2 pt-0.5">
            <button className="btn btn-jade h-7 flex-1 text-[11.5px]" onClick={test} disabled={status.state === 'checking'}>
              {status.state === 'checking' ? <Loader2 size={11} className="animate-spin" /> : <PlugZap size={11} />}
              测试连接
            </button>
            <button className="btn btn-line h-7 flex-1 text-[11.5px]" onClick={trySample} disabled={sampling}>
              {sampling ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
              试写一句
            </button>
          </div>

          <button
            className="btn btn-line h-7 w-full text-[11.5px]"
            onClick={selfcheck}
            disabled={checking}
            title="续写走流式、体检和提炼走 JSON，各自打一遍"
          >
            {checking ? <Loader2 size={11} className="animate-spin" /> : <ListChecks size={11} />}
            {checking ? '逐项自检中…' : '全面自检（续写 / 体检 / 提炼）'}
          </button>

          {checks && checks.length > 0 && (
            <div className="space-y-1 rounded-lg border border-line bg-panel/30 p-1.5">
              {checks.map((c) => (
                <div key={c.key} className="flex items-start gap-1.5 text-[10.5px] leading-relaxed">
                  {c.ok ? (
                    <Check size={10} className="mt-[3px] shrink-0 text-jade" />
                  ) : (
                    <X size={10} className="mt-[3px] shrink-0 text-accent" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={c.ok ? 'text-soft' : 'text-accent'}>{c.label}</span>
                    <span className="ml-1 text-muted">· {c.ms}ms</span>
                    <span className="mt-0.5 block break-all text-muted/85">{c.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {sample && (
            <div className="rounded-lg border border-jade/30 bg-jade-soft/40 px-2 py-1.5 text-[11.5px] leading-relaxed text-soft">
              <span className="text-jade">它能出正文：</span>
              {sample}
            </div>
          )}

          {status.checkedAt && (
            <div className="text-right text-[10px] text-muted">
              上次体检 {new Date(status.checkedAt).toLocaleTimeString('zh-CN', { hour12: false })}
            </div>
          )}
        </div>

        {(showList || usable.length > 0 || hiddenModels.length > 0) && (
          <div className="mt-2 rounded-lg border border-line">
            <div className="flex items-center gap-1.5 border-b border-line/70 px-2 py-1">
              <input
                className="min-w-0 flex-1 bg-transparent text-[11px] text-ink outline-none placeholder:text-muted/70"
                placeholder={`筛选（可用 ${usable.length} 个）…`}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                spellCheck={false}
              />
              <button className="btn-icon h-4 w-4" onClick={() => setShowList(false)} title="收起">
                <X size={10} />
              </button>
            </div>
            <div className="scroll-thin max-h-40 overflow-y-auto p-1">
              {shown.length === 0 && (
                <div className="px-2 py-2.5 text-center text-[10.5px] leading-relaxed text-muted">
                  这个网关没返回可用模型，直接在上面手填模型名
                </div>
              )}
              {shown.map((m) => {
                const active = m === model.model
                return (
                  <button
                    key={m}
                    onClick={() => {
                      // 换模型时把「单次最大输出」也托底，太小的值会让正文直接被截空
                      setModel({ model: m, maxTokens: Math.max(model.maxTokens, 1024) })
                      setAiError(null)
                      void checkModel()
                    }}
                    className={`flex w-full items-center gap-1 rounded px-1.5 py-1 text-left font-mono text-[11px] transition-colors hover:bg-panel ${
                      active ? 'text-accent' : 'text-soft'
                    }`}
                  >
                    {active ? <Check size={10} className="shrink-0" /> : <CircleSlash size={10} className="shrink-0 opacity-0" />}
                    <span className="truncate">{m}</span>
                  </button>
                )
              })}
            </div>

            {hiddenModels.length > 0 && (
              <div className="border-t border-line/70 px-2 py-1">
                <button
                  className="flex w-full items-center gap-1 text-[10.5px] text-muted hover:text-soft"
                  onClick={() => setShowHidden((v) => !v)}
                >
                  <CircleSlash size={10} />
                  已隐藏 {hiddenModels.length} 个用不了的模型 {showHidden ? '▲' : '▼'}
                </button>
                {showHidden && (
                  <div className="mt-1 space-y-0.5">
                    {hiddenModels.map((m) => (
                      <div key={m} className="flex items-center gap-1">
                        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-muted line-through">{m}</span>
                        <button
                          className="shrink-0 text-[10px] text-accent hover:underline"
                          onClick={() => unhideModel(m)}
                        >
                          恢复
                        </button>
                      </div>
                    ))}
                    <button className="pt-0.5 text-[10px] text-muted hover:text-accent" onClick={unhideAll}>
                      全部恢复
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <p className="mt-2 text-[10px] leading-relaxed text-muted">
          Key 只存在这台机器的浏览器里，不进仓库、不落盘到小说数据。国内网络一般要走本机代理（Clash 之类），代理没开会连不上。
        </p>
      </div>
    </>
  )
}
