import { useEffect, useRef, useState } from 'react'
import {
  Square,
  Sparkles,
  Save,
  BrainCircuit,
  Loader2,
  Type,
  Eraser,
  ChevronDown,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  SpellCheck,
  X,
} from 'lucide-react'
import { api, chatOnce, chatStream } from '../lib/api'
import { buildPolishMessages, buildWriteMessages } from '../lib/prompts'
import { chapterIndexOf, useStore } from '../lib/store'
import { countWords } from '../lib/types'
import { ProseEditor, type ProseEditorHandle } from './ProseEditor'
import { ProofreadModal } from './ProofreadModal'

const CHUNK = 700

export function CenterStage({
  onExtract,
  onCheck,
  editorRef,
}: {
  onExtract: () => void
  onCheck: () => void
  editorRef: React.RefObject<ProseEditorHandle | null>
}) {
  const meta = useStore((s) => s.meta)
  const model = useStore((s) => s.model)
  const currentId = useStore((s) => s.currentId)
  const content = useStore((s) => s.content)
  const chapterTitle = useStore((s) => s.chapterTitle)
  const dirty = useStore((s) => s.dirty)
  const savedAt = useStore((s) => s.savedAt)
  const saving = useStore((s) => s.saving)
  const setContent = useStore((s) => s.setContent)
  const setChapterTitle = useStore((s) => s.setChapterTitle)
  const saveToDisk = useStore((s) => s.saveToDisk)
  const notify = useStore((s) => s.notify)
  const checkModel = useStore((s) => s.checkModel)
  const modelStatus = useStore((s) => s.modelStatus)
  const aiError = useStore((s) => s.aiError)
  const setAiError = useStore((s) => s.setAiError)
  const setSettingsOpen = useStore((s) => s.setSettingsOpen)
  const hideModel = useStore((s) => s.hideModel)
  const lastSaved = useStore((s) => s.lastSaved)
  const clearLastSaved = useStore((s) => s.clearLastSaved)
  const revealLastSaved = useStore((s) => s.revealLastSaved)

  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  /** 一次续写只往下铺一段：500–900 字。不是「本章还剩多少字要凑」 */
  const CHUNK = 700
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [selection, setSelection] = useState('')
  const [polishing, setPolishing] = useState(false)
  const [proofOpen, setProofOpen] = useState(false)

  const idx = chapterIndexOf(meta, currentId)
  const words = countWords(content)

  const ui = useStore((s) => s.ui)

  const continueWrite = async () => {
    if (!meta || !currentId || busy) return
    // 先自检：Key 有没有、网关通不通，都要在「点下去之前」说清楚
    if (!model.apiKey.trim()) {
      setAiError('还没填 API Key —— 没 Key 就发不出请求，点了当然没反应。点右边按钮填上，或直接点顶栏「model」那一小块。')
      notify('缺 API Key：点顶栏 model 那块，或这里直接填', 'err')
      setSettingsOpen(true)
      return
    }
    // 刚体检过 60 秒内就不再重复打一遍，省得每次续写都多等两趟
    const st = useStore.getState().modelStatus
    const fresh = st.state === 'ok' && st.checkedAt && Date.now() - st.checkedAt < 60_000
    if (!fresh) {
      const preflight = await checkModel()
      if (!preflight) {
        const why = useStore.getState().modelStatus.error || '网关没回应'
        setAiError(`模型用不了：${why}`)
        notify(`模型用不了：${why}`, 'err')
        return
      }
    }

    const base = editorRef.current?.getText() ?? ''
    let prevText = ''
    if (idx > 0) {
      try {
        prevText = (await api.chapter(meta.chapters[idx - 1].id)).content
      } catch {
        prevText = ''
      }
    }
    const messages = buildWriteMessages({
      meta,
      chapterTitle,
      currentText: base,
      prevText,
      instruction: hint.trim() || meta.nextOutline,
      targetWords: CHUNK,
    })

    setAiError(null)
    setBusy(true)
    useStore.getState().setStreaming(true)
    abortRef.current = new AbortController()
    try {
      let got = 0
      await chatStream(model, messages, {
        signal: abortRef.current.signal,
        onDelta: (_chunk, full) => {
          got = full.length
          editorRef.current?.pushStream(full)
        },
      })
      const streamed = editorRef.current?.getText() ?? ''
      editorRef.current?.clearStream()
      const merged = streamed.trim()
      if (!merged) {
        editorRef.current?.setText(base)
        setAiError('模型连通了，但这个模型一个字都没返回（常见于空回复、额度用完、或 maxTokens 太小）。换个模型或在设置里把「单次最大输出」调大。')
        notify('续写拿回空内容', 'err')
        return
      }
      editorRef.current?.setText(merged)
      setContent(merged)
      if (got === 0) notify('这次没写进任何字，检查模型输出设置', 'err')
    } catch (err) {
      editorRef.current?.clearStream()
      const restored = base
      editorRef.current?.setText(restored)
      const msg = (err as Error).message || ''
      if (!msg.includes('abort')) {
        setAiError(`续写中断：${msg}`)
        notify(`续写中断：${msg}`, 'err')
      }
    } finally {
      setBusy(false)
      useStore.getState().setStreaming(false)
      abortRef.current = null
    }
  }

  const stop = () => {
    abortRef.current?.abort()
  }

  const polish = async () => {
    const picked = selection || editorRef.current?.getSelectionText() || ''
    if (!picked) {
      notify('先在正文里选中一段', 'info')
      return
    }
    setPolishing(true)
    try {
      const text = await chatOnce(model, buildPolishMessages(picked, ''), { maxTokens: 1200, temperature: 0.7 })
      const clean = text.trim()
      if (clean) editorRef.current?.replaceSelection(clean)
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setPolishing(false)
    }
  }

  // 某个模型明确用不了（空回复 / 只出思维链 / 模型名不对），就从清单里藏掉，别再让人点
  useEffect(() => {
    if (!aiError) return
    if (!/空|思维链|reasoning|不支持流式|额度|返回 404|模型名|not found/i.test(aiError)) return
    if (model.model) hideModel(model.model)
  }, [aiError, model.model, hideModel])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void continueWrite()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void saveToDisk()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const savedLabel = saving
    ? '写入中…'
    : dirty
      ? '草稿未落盘'
      : savedAt
        ? `已保存 ${new Date(savedAt).toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5)}`
        : '已同步'

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col bg-paper">
      {/* 工具条 */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-surface/70 px-3 backdrop-blur">
        <span className="cap">正文</span>
        <span className="readout text-[11px] text-muted">
          {idx >= 0 ? `第 ${idx + 1} 章` : '未选择'}
        </span>
        <span className="text-line">·</span>
        <span className="readout text-[11px] text-soft">{words.toLocaleString()} 字</span>
        <span
          className={`ml-1 inline-flex items-center gap-1 text-[10.5px] ${dirty ? 'text-gold' : 'text-muted'}`}
        >
          <span className={`h-1 w-1 rounded-full ${dirty ? 'bg-gold' : 'bg-jade'}`} />
          {savedLabel}
        </span>

        <div className="flex-1" />

        <div className="hidden items-center gap-1.5 xl:flex">
          <input
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="这一段要写什么（可选）"
            className="w-[196px] rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] text-ink outline-none placeholder:text-muted/70 focus:border-accent/50"
            title="留空就按左侧「下章要领」；填了就只按你写的这段走"
          />
        </div>

        {selection && (
          <button className="btn btn-line h-7 text-[11.5px]" onClick={polish} disabled={polishing} title="润色选中的段落">
            {polishing ? <Loader2 size={12} className="animate-spin" /> : <Eraser size={12} />}
            润色选中
          </button>
        )}

        <button className="btn btn-line h-7 text-[11.5px]" onClick={onCheck} title="核对人物、地点、时间与设定是否矛盾">
          <ShieldCheck size={12} /> 体检
        </button>

        <button
          className="btn btn-line h-7 text-[11.5px]"
          onClick={() => setProofOpen(true)}
          title="找出这一章的错别字、叠字、半角标点，可以逐条替换"
        >
          <SpellCheck size={12} /> 校对
        </button>

        {busy ? (
          <button className="btn btn-line h-7 border-accent/40 text-[11.5px] text-accent" onClick={stop}>
            <Square size={11} /> 停止
          </button>
        ) : (
          <button className="btn btn-jade h-7 text-[11.5px]" onClick={continueWrite} title="Ctrl + Enter">
            <Sparkles size={12} /> 续写
          </button>
        )}
      </div>

      {/* 续写失败的说明：留在正文上方，不会自己消失，直到你处理掉 */}
      {aiError && (
        <div className="shrink-0 border-b border-accent/30 bg-accent-soft/50 px-3 py-2">
          <div className="mx-auto flex max-w-[752px] items-start gap-2">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-medium text-accent">续写没有跑起来</div>
              <div className="mt-0.5 break-words text-[11.5px] leading-relaxed text-soft">{aiError}</div>
              <div className="mt-1.5 flex items-center gap-2">
                <button className="btn btn-line h-6 text-[11px]" onClick={() => setSettingsOpen(true)}>
                  打开模型设置
                </button>
                <button
                  className="btn btn-line h-6 text-[11px]"
                  onClick={() => {
                    void checkModel()
                  }}
                >
                  重新检测
                </button>
                <span className="text-[10.5px] text-muted">
                  当前模型 {model.model || '未填'}
                  {modelStatus.latency ? ` · ${modelStatus.latency}ms` : ''}
                </span>
              </div>
            </div>
            <button className="btn-icon h-6 w-6 shrink-0" onClick={() => setAiError(null)} title="知道了，关掉">
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {/* 纸面 */}
      <div ref={scrollRef} className="scroll-thin flex-1 overflow-y-auto">
        <div className="px-6 pb-24 pt-7">
          <div
            className="relative mx-auto max-w-[752px] rounded-[14px] border border-line bg-surface shadow-card"
            style={{ minHeight: 'calc(100vh - 260px)' }}
          >
            {/* 页眉 */}
            <div className="border-b border-line/70 px-14 pb-6 pt-12 text-center">
              <div className="cap text-muted/80">第 {idx >= 0 ? idx + 1 : '—'} 章</div>
              <input
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="章节标题"
                className="mt-2 w-full border-none bg-transparent text-center font-prose text-[23px] font-semibold tracking-[0.02em] text-ink outline-none placeholder:text-muted/40"
              />
              <div className="mx-auto mt-4 flex items-center justify-center gap-2">
                <span className="h-px w-8 bg-line" />
                <span className="text-[10px] tracking-[0.3em] text-muted">INKWELL</span>
                <span className="h-px w-8 bg-line" />
              </div>
            </div>

            {/* 正文 */}
            <div className="px-14 pb-16 pt-9">
              <ProseEditor
                ref={editorRef}
                docId={currentId ?? 'none'}
                initialText={content}
                readOnly={busy}
                placeholder="在这里写下第一个句子，或让 AI 按左侧要领先铺一段……"
                onChange={setContent}
                onSelectionChange={setSelection}
                fontFamily={ui.fontFamily}
                fontSize={ui.fontSize}
                lineHeight={ui.lineHeight}
                indent={ui.indent}
                scrollRef={scrollRef}
              />
            </div>

            {busy && (
              <div className="pointer-events-none absolute bottom-4 right-5 flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[10.5px] text-jade shadow-sm">
                <Loader2 size={10} className="animate-spin" />
                AI 正在续写
              </div>
            )}
          </div>

          <div className="mx-auto mt-3 max-w-[752px] px-1 text-center text-[10.5px] leading-relaxed text-muted/70">
            正文与草稿自动保存到 data/ · 点右下角「保存到正文」才会写入 {meta?.settings.textDir ?? '正文'}\ 目录
          </div>
        </div>
      </div>

      {/* 刚保存到哪：写清路径，一键在资源管理器里定位 */}
      {lastSaved && (
        <div className="shrink-0 border-t border-jade/30 bg-jade-soft/40 px-3 py-1.5">
          <div className="mx-auto flex max-w-[752px] items-center gap-2">
            <CheckCircle2 size={13} className="shrink-0 text-jade" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11.5px] text-soft">
                已写入 <span className="font-mono text-ink">{lastSaved.dir}\{lastSaved.file}</span>
                <span className="ml-1 text-muted">· {lastSaved.words} 字</span>
              </div>
              <div className="truncate font-mono text-[9.5px] text-muted/80" title={lastSaved.path}>
                {lastSaved.path}
              </div>
            </div>
            <button
              className="btn btn-jade h-6 shrink-0 px-2 text-[11px]"
              onClick={() => void revealLastSaved()}
              title="在资源管理器里选中这个文件"
            >
              <FolderOpen size={11} /> 打开文件夹
            </button>
            <button className="btn-icon h-6 w-6 shrink-0" onClick={clearLastSaved} title="收起">
              <X size={11} />
            </button>
          </div>
        </div>
      )}

      {/* 底部操作条 */}
      <div className="flex h-[52px] shrink-0 items-center gap-3 border-t border-line bg-surface/85 px-3 backdrop-blur">
        <button className="btn btn-line h-8 border-jade/35 text-[12px] text-jade" onClick={onExtract}>
          <BrainCircuit size={13} /> 提取记忆
        </button>
        <span className="hidden text-[10.5px] leading-tight text-muted md:block">
          AI 先列候选条目 → 你逐条批改 → 再点「植入完成」合并进记忆大纲
        </span>

        <div className="flex-1" />

        <span className="hidden items-center gap-1 text-[10.5px] text-muted lg:flex">
          <Type size={11} />
          {ui.fontFamily === 'serif' ? '宋体' : ui.fontFamily === 'kai' ? '楷体' : '黑体'} · {ui.fontSize}px ·{' '}
          {ui.lineHeight}x
        </span>

        <button
          className="btn btn-accent h-8 px-3.5 text-[12.5px]"
          onClick={saveToDisk}
          disabled={saving || !currentId}
          title="写入正文目录（Ctrl + S）"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          保存到正文
        </button>
      </div>

      {/* 校对：错别字逐条替换 */}
      <ProofreadModal
        open={proofOpen}
        onClose={() => setProofOpen(false)}
        getText={() => editorRef.current?.getText() ?? content}
        applyText={(text) => {
          editorRef.current?.setText(text)
          setContent(text)
        }}
      />
    </main>
  )
}
