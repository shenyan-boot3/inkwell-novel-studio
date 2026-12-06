import { BookOpen, Target } from 'lucide-react'
import { useStore } from '../lib/store'
import { TEMPLATE_LABEL, type ChapterMeta } from '../lib/types'
import { Modal } from './ui'

/**
 * 全书框架总览：卷 → 章 → 字数进度，人物/设定/伏笔槽位。
 * 新建的书在这里看骨架，正文依旧是空的。
 */
export function FrameworkModal({
  open,
  onClose,
  onJump,
}: {
  open: boolean
  onClose: () => void
  onJump: (id: string) => void
}) {
  const meta = useStore((s) => s.meta)
  const patchMeta = useStore((s) => s.patchMeta)

  if (!meta) return null

  const totalWords = meta.chapters.reduce((n, c) => n + (c.words || 0), 0)
  const target = meta.settings.targetWords || 0
  const perChapter = meta.settings.wordsPerChapter || 0
  const pct = target > 0 ? Math.min(100, (totalWords / target) * 100) : 0
  const written = meta.chapters.filter((c) => (c.words || 0) > 0).length

  const groups: { name: string; chapters: ChapterMeta[] }[] = []
  for (const chapter of meta.chapters) {
    const name = chapter.volume || '未分卷'
    let bucket = groups.find((g) => g.name === name)
    if (!bucket) {
      bucket = { name, chapters: [] }
      groups.push(bucket)
    }
    bucket.chapters.push(chapter)
  }

  const firstBlank = meta.chapters.find((c) => (c.words || 0) === 0) ?? meta.chapters[0]

  const patchSettings = (patch: Partial<typeof meta.settings>) =>
    patchMeta({ settings: { ...meta.settings, ...patch } })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="全书框架"
      subtitle="骨架在这儿，正文还在纸的另一面。"
      width="max-w-[860px]"
      footer={
        <>
          <span className="mr-auto text-[11px] text-muted">
            {TEMPLATE_LABEL[meta.template] ?? '空白骨架'} · {meta.chapters.length} 章 · 已写 {written} 章
          </span>
          <button className="btn btn-line h-8" onClick={onClose}>
            关闭
          </button>
          {firstBlank && (
            <button
              className="btn btn-accent h-8 px-3.5"
              onClick={() => {
                onJump(firstBlank.id)
                onClose()
              }}
            >
              <BookOpen size={13} /> 去写「{firstBlank.title}」
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* 进度与目标 */}
        <div className="rounded-xl border border-line bg-surface p-3.5">
          <div className="flex items-end justify-between">
            <div>
              <div className="cap">全书进度</div>
              <div className="readout mt-1 text-[20px] font-medium text-ink">
                {totalWords.toLocaleString()}
                <span className="ml-1 text-[12px] font-normal text-muted">/ {target.toLocaleString()} 字</span>
              </div>
            </div>
            <div className="text-right text-[11px] leading-relaxed text-muted">
              <div>
                已写 {written} / {meta.chapters.length} 章
              </div>
              <div>每章目标 {perChapter.toLocaleString()} 字</div>
            </div>
          </div>
          <div className="mt-2.5 h-[5px] overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent/75 transition-all" style={{ width: `${Math.max(pct, 0.6)}%` }} />
          </div>
        </div>

        {/* 可改的目标 */}
        <div className="grid grid-cols-3 gap-2.5">
          <label className="rounded-lg border border-line bg-surface px-2.5 py-2">
            <span className="cap flex items-center gap-1">
              <Target size={10} /> 全书目标字数
            </span>
            <input
              type="number"
              min={1000}
              step={1000}
              className="readout mt-1 w-full bg-transparent text-[13px] text-ink outline-none"
              value={meta.settings.targetWords}
              onChange={(e) => patchSettings({ targetWords: Math.max(0, Number(e.target.value) || 0) })}
            />
          </label>
          <label className="rounded-lg border border-line bg-surface px-2.5 py-2">
            <span className="cap">每章目标字数</span>
            <input
              type="number"
              min={200}
              step={100}
              className="readout mt-1 w-full bg-transparent text-[13px] text-ink outline-none"
              value={meta.settings.wordsPerChapter}
              onChange={(e) => patchSettings({ wordsPerChapter: Math.max(200, Number(e.target.value) || 200) })}
            />
          </label>
          <div className="rounded-lg border border-line bg-surface px-2.5 py-2">
            <span className="cap">设定</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {meta.genre && <span className="tag">{meta.genre}</span>}
              <span className="tag">{meta.pov}</span>
              {meta.tone && <span className="tag">{meta.tone}</span>}
              {!meta.genre && !meta.tone && <span className="text-[11px] text-muted">类型 / 语气未填</span>}
            </div>
          </div>
        </div>

        {/* 卷与章 */}
        <div className="space-y-2.5">
          {groups.map((group) => (
            <div key={group.name} className="overflow-hidden rounded-xl border border-line">
              <div className="flex items-center justify-between border-b border-line/70 bg-panel/30 px-3 py-1.5">
                <span className="text-[12px] font-medium text-ink">{group.name}</span>
                <span className="text-[10.5px] text-muted">
                  {group.chapters.length} 章 ·{' '}
                  {group.chapters.reduce((n, c) => n + (c.words || 0), 0).toLocaleString()} 字
                </span>
              </div>
              <div className="divide-y divide-line/50">
                {group.chapters.map((chapter) => {
                  const words = chapter.words || 0
                  const ratio = perChapter > 0 ? Math.min(100, (words / perChapter) * 100) : 0
                  return (
                    <button
                      key={chapter.id}
                      onClick={() => {
                        onJump(chapter.id)
                        onClose()
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-panel/50"
                    >
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-soft">{chapter.title || '未命名'}</span>
                      <span className="h-[3px] w-14 shrink-0 overflow-hidden rounded-full bg-line">
                        <span className="block h-full rounded-full bg-jade/70" style={{ width: `${ratio}%` }} />
                      </span>
                      <span className="readout w-[64px] shrink-0 text-right text-[10px] text-muted">
                        {words ? `${words} 字` : '空白'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* 记忆槽位 */}
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="cap">记忆与人物槽位</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {meta.memory.map((m) => (
              <span key={m.id} className={`tag ${m.text ? '' : 'border border-dashed border-line bg-transparent'}`}>
                {m.kind} · {m.title}
                {!m.text && <span className="text-muted/70"> 待填</span>}
              </span>
            ))}
            {meta.memory.length === 0 && <span className="text-[11px] text-muted">还没有记忆条目</span>}
          </div>
          {meta.atlas.characters.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-line/60 pt-2">
              {meta.atlas.characters.map((c) => (
                <span key={c.id} className="tag">
                  {c.role} · {c.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
