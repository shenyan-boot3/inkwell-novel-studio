import { useEffect, useState } from 'react'
import { BookPlus, Check, ChevronLeft, ChevronRight, Feather, Loader2, Sparkles, Target } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { FrameworkInput, FrameworkPreview, NovelTemplate } from '../lib/types'
import { Field } from './ui'

/**
 * 新建小说向导：像 IDE 新建工程那样一步步点。
 * 只立框架（卷、章、目标字数、槽位），正文一个字都不预填。
 */

const STEPS = [
  { key: 'template', label: '选模板', desc: '空白骨架，或成熟的结构' },
  { key: 'story', label: '书名与故事', desc: '叫什么，讲什么' },
  { key: 'scale', label: '篇幅与字数', desc: '卷、章、每章目标' },
  { key: 'review', label: '确认框架', desc: '看一眼目录再创建' },
] as const

const TEMPLATES: { key: NovelTemplate; name: string; desc: string; volumes: number; chapters: number }[] = [
  { key: 'blank', name: '空白骨架', desc: '只给卷和章的骨架，章名留「未命名」，故事完全由你起头。', volumes: 1, chapters: 12 },
  { key: 'three-act', name: '三幕式', desc: '建置 → 对抗 → 解决。最稳的长篇结构，冲突层层加码。', volumes: 3, chapters: 10 },
  { key: 'four-beat', name: '起承转合', desc: '四卷推进，节奏匀称，适合传统长篇与慢热故事。', volumes: 4, chapters: 12 },
  { key: 'webnovel', name: '网文长篇', desc: '黄金开篇、打脸升级、换地图，按连载节奏铺章。', volumes: 4, chapters: 20 },
  { key: 'mystery', name: '悬疑推理', desc: '案发 → 追查 → 反转 → 真相，线索一章推一步。', volumes: 4, chapters: 10 },
]

const GENRES = ['玄幻', '都市', '悬疑', '科幻', '历史', '武侠', '言情', '其他']
const POVS = ['第三人称限知', '第三人称全知', '第一人称']
const WORD_PRESETS = [2000, 3000, 4000, 6000]

export function NewNovelWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const createNovel = useStore((s) => s.createNovel)
  const notify = useStore((s) => s.notify)

  const [step, setStep] = useState(0)
  const [template, setTemplate] = useState<NovelTemplate>('blank')
  const [title, setTitle] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [genre, setGenre] = useState('')
  const [pov, setPov] = useState(POVS[0])
  const [tone, setTone] = useState('')
  const [premise, setPremise] = useState('')
  const [volumes, setVolumes] = useState(1)
  const [chaptersPerVolume, setChaptersPerVolume] = useState(12)
  const [wordsPerChapter, setWordsPerChapter] = useState(3000)
  const [targetOverride, setTargetOverride] = useState<number | null>(null)
  const [preview, setPreview] = useState<FrameworkPreview | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [creating, setCreating] = useState(false)

  const autoTarget = volumes * chaptersPerVolume * wordsPerChapter
  const targetWords = targetOverride ?? autoTarget

  useEffect(() => {
    if (!open) return
    setStep(0)
    setPreview(null)
    setCreating(false)
  }, [open])

  const pickTemplate = (key: NovelTemplate) => {
    const spec = TEMPLATES.find((t) => t.key === key)
    setTemplate(key)
    if (spec) {
      setVolumes(spec.volumes)
      setChaptersPerVolume(spec.chapters)
      setTargetOverride(null)
    }
  }

  const changeVolumes = (next: number) => {
    const v = Math.max(1, Math.min(24, Math.round(next) || 1))
    setVolumes(v)
    if (targetOverride !== null) setWordsPerChapter(Math.max(200, Math.round(targetOverride / (v * chaptersPerVolume))))
  }

  const changeChapters = (next: number) => {
    const c = Math.max(1, Math.min(200, Math.round(next) || 1))
    setChaptersPerVolume(c)
    if (targetOverride !== null) setWordsPerChapter(Math.max(200, Math.round(targetOverride / (volumes * c))))
  }

  const changeWords = (next: number) => {
    setWordsPerChapter(Math.max(200, Math.min(20000, Math.round(next) || 200)))
    setTargetOverride(null)
  }

  const changeTarget = (next: number) => {
    const total = Math.max(1000, Math.round(next) || 1000)
    setTargetOverride(total)
    setWordsPerChapter(Math.max(200, Math.round(total / (volumes * chaptersPerVolume))))
  }

  const buildInput = (): FrameworkInput => ({
    title: title.trim(),
    subtitle: subtitle.trim(),
    premise: premise.trim(),
    genre,
    template,
    volumes,
    chaptersPerVolume,
    wordsPerChapter,
    targetWords,
    pov,
    tone: tone.trim(),
  })

  useEffect(() => {
    if (!open || step !== 3) return
    let alive = true
    setPreviewBusy(true)
    const timer = setTimeout(() => {
      api
        .previewProject(buildInput())
        .then((p) => {
          if (alive) setPreview(p)
        })
        .catch((err) => {
          if (alive) notify((err as Error).message, 'err')
        })
        .finally(() => {
          if (alive) setPreviewBusy(false)
        })
    }, 120)
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, title, template, volumes, chaptersPerVolume, wordsPerChapter, targetOverride, genre, pov, tone])

  if (!open) return null

  const canNext = step !== 1 || title.trim().length > 0

  const next = () => {
    if (!canNext) {
      notify('先给这本书起个名字', 'info')
      return
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const back = () => setStep((s) => Math.max(0, s - 1))

  const create = async () => {
    if (!title.trim() || creating) return
    setCreating(true)
    try {
      await createNovel(buildInput())
      onClose()
      setTitle('')
      setSubtitle('')
      setPremise('')
      setTone('')
      setPreview(null)
      setStep(0)
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setCreating(false)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
      return
    }
    if (e.key !== 'Enter') return
    const tag = (e.target as HTMLElement).tagName
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT') return
    e.preventDefault()
    if (step < STEPS.length - 1) next()
    else void create()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5">
      <div className="overlay absolute inset-0" onClick={onClose} />
      <div
        className="relative flex h-[620px] max-h-[92vh] w-full max-w-[940px] animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface shadow-float"
        onKeyDown={onKeyDown}
      >
        {/* 左侧步骤 */}
        <aside className="flex w-[228px] shrink-0 flex-col border-r border-line bg-panel/25 p-4">
          <div className="flex items-center gap-2 px-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white">
              <BookPlus size={14} />
            </div>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold text-ink">新建小说</div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-muted">new book</div>
            </div>
          </div>

          <div className="mt-5 space-y-0.5">
            {STEPS.map((s, i) => {
              const done = i < step
              const active = i === step
              return (
                <button
                  key={s.key}
                  onClick={() => setStep(i)}
                  className={`group flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                    active ? 'bg-surface shadow-[0_0_0_1px_var(--c-line)]' : 'hover:bg-panel/60'
                  }`}
                >
                  <span
                    className={`mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                      active
                        ? 'border-accent bg-accent text-white'
                        : done
                          ? 'border-jade/40 bg-jade-soft text-jade'
                          : 'border-line text-muted'
                    }`}
                  >
                    {done ? <Check size={11} /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[12px] ${active ? 'font-medium text-ink' : 'text-soft'}`}>
                      {s.label}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted">{s.desc}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex-1" />
          <div className="rounded-lg border border-dashed border-line px-2.5 py-2 text-[10px] leading-relaxed text-muted">
            <Feather size={11} className="mb-1 text-accent/70" />
            框架先立起来，正文一个字都不预填。写完一章，骨架就长出一节。
          </div>
        </aside>

        {/* 右侧内容 */}
        <section className="flex min-w-0 flex-1 flex-col">
          <header className="border-b border-line px-6 py-4">
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">
              {step === 0 && '从哪种骨架开始'}
              {step === 1 && '这本书叫什么'}
              {step === 2 && '写多长'}
              {step === 3 && '确认框架'}
            </h2>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              {step === 0 && '模板只决定卷怎么分、章叫什么，不写正文。之后随时能改。'}
              {step === 1 && '书名必填，其余都可以先空着，写到一半再补。'}
              {step === 2 && '字数目标随时能改；这里定的是骨架的规模。'}
              {step === 3 && '创建后直接翻到这本新书，目录已经是空白的。'}
            </p>
          </header>

          <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">
            {step === 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {TEMPLATES.map((t) => {
                  const active = template === t.key
                  return (
                    <button
                      key={t.key}
                      onClick={() => pickTemplate(t.key)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        active ? 'border-accent/60 bg-accent-soft/40' : 'border-line bg-surface hover:border-accent/30'
                      } ${t.key === 'blank' ? 'col-span-2' : ''}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-medium text-ink">{t.name}</span>
                        {active && <Check size={12} className="text-accent" />}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted">{t.desc}</p>
                      <div className="mt-2 flex gap-1.5">
                        <span className="tag">{t.volumes} 卷</span>
                        <span className="tag">默认 {t.chapters} 章 / 卷</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <Field label="书名" hint="必填">
                  <input
                    autoFocus
                    className="field font-prose text-[15px]"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例如：长夜将尽"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="副标题" hint="可选">
                    <input
                      className="field"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="一句话副题"
                    />
                  </Field>
                  <Field label="类型">
                    <select className="field" value={genre} onChange={(e) => setGenre(e.target.value)}>
                      <option value="">未定</option>
                      {GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="叙事视角">
                    <select className="field" value={pov} onChange={(e) => setPov(e.target.value)}>
                      {POVS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="语气基调" hint="可选">
                    <input
                      className="field"
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      placeholder="冷峻克制 / 轻快诙谐…"
                    />
                  </Field>
                </div>
                <Field label="一句话故事" hint="主角要什么、被什么挡住、代价是什么">
                  <textarea
                    rows={4}
                    className="field leading-relaxed"
                    value={premise}
                    onChange={(e) => setPremise(e.target.value)}
                    placeholder="写一句就行，AI 续写会照着走；现在空着也可以。"
                  />
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <Field label="卷数">
                    <input
                      type="number"
                      min={1}
                      max={24}
                      className="field readout"
                      value={volumes}
                      onChange={(e) => changeVolumes(Number(e.target.value))}
                    />
                  </Field>
                  <Field label="每卷章数">
                    <input
                      type="number"
                      min={1}
                      max={200}
                      className="field readout"
                      value={chaptersPerVolume}
                      onChange={(e) => changeChapters(Number(e.target.value))}
                    />
                  </Field>
                  <Field label="每章目标字数">
                    <input
                      type="number"
                      min={200}
                      max={20000}
                      step={100}
                      className="field readout"
                      value={wordsPerChapter}
                      onChange={(e) => changeWords(Number(e.target.value))}
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted">每章常用：</span>
                  {WORD_PRESETS.map((n) => (
                    <button
                      key={n}
                      onClick={() => changeWords(n)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                        wordsPerChapter === n
                          ? 'border-accent/50 bg-accent-soft text-accent'
                          : 'border-line text-soft hover:border-accent/30'
                      }`}
                    >
                      {n.toLocaleString()} 字
                    </button>
                  ))}
                </div>

                <Field
                  label="全书目标字数"
                  hint={targetOverride !== null ? '已按总字数反推每章' : '自动 = 卷 × 章 × 每章'}
                >
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    className="field readout"
                    value={targetWords}
                    onChange={(e) => changeTarget(Number(e.target.value))}
                  />
                </Field>

                <div className="flex items-center gap-3 rounded-xl border border-line bg-panel/40 px-3.5 py-3">
                  <Target size={16} className="shrink-0 text-accent/80" />
                  <div className="text-[11.5px] leading-relaxed text-soft">
                    全书 <b className="text-ink">{volumes * chaptersPerVolume}</b> 章 · 目标{' '}
                    <b className="text-ink">{targetWords.toLocaleString()}</b> 字 · 每章约{' '}
                    <b className="text-ink">{wordsPerChapter.toLocaleString()}</b> 字
                    <div className="mt-0.5 text-[10.5px] text-muted">
                      按每天 2 章算，约 {Math.ceil((volumes * chaptersPerVolume) / 2)} 天写完。
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                {previewBusy && !preview && (
                  <div className="flex items-center gap-2 px-1 py-8 text-[12px] text-muted">
                    <Loader2 size={14} className="animate-spin" /> 正在铺框架…
                  </div>
                )}

                {preview && (
                  <>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: '章数', value: String(preview.chapters) },
                        { label: '目标字数', value: preview.targetWords.toLocaleString() },
                        { label: '每章', value: preview.wordsPerChapter.toLocaleString() },
                        { label: '模板', value: preview.templateName },
                      ].map((item) => (
                        <div key={item.label} className="rounded-lg border border-line bg-surface px-2.5 py-2">
                          <div className="cap">{item.label}</div>
                          <div className="readout mt-1 text-[14px] text-ink">{item.value}</div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <span className="tag">
                        <Sparkles size={9} /> {preview.title}
                      </span>
                      {genre && <span className="tag">{genre}</span>}
                      <span className="tag">{pov}</span>
                      {tone && <span className="tag">{tone}</span>}
                      <span className="tag">人物槽位 {preview.characters}</span>
                      <span className="tag">记忆槽位 {preview.memory}</span>
                    </div>

                    <div className="space-y-2">
                      {preview.volumes.map((v) => (
                        <div key={v.name} className="overflow-hidden rounded-lg border border-line">
                          <div className="flex items-center justify-between border-b border-line/70 bg-panel/30 px-2.5 py-1.5">
                            <span className="text-[12px] font-medium text-ink">{v.name}</span>
                            <span className="text-[10.5px] text-muted">{v.chapters.length} 章</span>
                          </div>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-2.5 py-2">
                            {v.chapters.slice(0, 6).map((c) => (
                              <span key={c} className="truncate text-[10.5px] text-soft/85">
                                · {c}
                              </span>
                            ))}
                            {v.chapters.length > 6 && (
                              <span className="text-[10.5px] text-muted">…还有 {v.chapters.length - 6} 章</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="rounded-lg bg-panel/40 px-3 py-2 text-[11px] leading-relaxed text-muted">
                      正文全部留白；人物、设定、伏笔各留了槽位。创建后左栏会直接列出这套目录，随时点「框架」看全貌或改字数目标。
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          <footer className="flex items-center gap-2 border-t border-line px-6 py-3">
            <span className="readout text-[10.5px] text-muted">
              第 {step + 1} / {STEPS.length} 步
            </span>
            <div className="flex-1" />
            <button className="btn btn-ghost h-8" onClick={onClose}>
              取消
            </button>
            {step > 0 && (
              <button className="btn btn-line h-8" onClick={back}>
                <ChevronLeft size={13} /> 上一步
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button className="btn btn-accent h-8 px-4" onClick={next} disabled={!canNext}>
                下一步 <ChevronRight size={13} />
              </button>
            ) : (
              <button
                className="btn btn-accent h-8 px-4"
                onClick={create}
                disabled={creating || !title.trim()}
              >
                {creating ? <Loader2 size={13} className="animate-spin" /> : <BookPlus size={13} />}
                {creating ? '正在铺框架' : '创建这本小说'}
              </button>
            )}
          </footer>
        </section>
      </div>
    </div>
  )
}
