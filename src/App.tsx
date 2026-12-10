import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { api, chatOnce } from './lib/api'
import { buildOutlineMessages } from './lib/prompts'
import { useStore } from './lib/store'
import type { AtlasCharacter, AtlasPlace, MemoryEntry } from './lib/types'
import { AtlasModal, type AtlasDraft } from './components/AtlasModal'
import { CenterStage } from './components/CenterStage'
import { FrameworkModal } from './components/FrameworkModal'
import { ContinuityModal, SearchModal, StatsModal } from './components/InsightModals'
import { LeftRail } from './components/LeftRail'
import { MemoryEditModal, MemoryIngestModal } from './components/MemoryModals'
import { NewNovelWizard } from './components/NewNovelWizard'
import { RightRail } from './components/RightRail'
import { SettingsModal } from './components/SettingsModal'
import { TopBar } from './components/TopBar'
import type { ProseEditorHandle } from './components/ProseEditor'

const uid = () => Math.random().toString(36).slice(2, 10)

export default function App() {
  const ready = useStore((s) => s.ready)
  const fatal = useStore((s) => s.fatal)
  const meta = useStore((s) => s.meta)
  const activeId = useStore((s) => s.activeId)
  const boot = useStore((s) => s.boot)
  const notify = useStore((s) => s.notify)
  const toast = useStore((s) => s.toast)
  const model = useStore((s) => s.model)
  const patchMeta = useStore((s) => s.patchMeta)
  const setMemory = useStore((s) => s.setMemory)
  const setAtlas = useStore((s) => s.setAtlas)
  const addChapter = useStore((s) => s.addChapter)
  const settingsOpen = useStore((s) => s.settingsOpen)
  const setSettingsOpen = useStore((s) => s.setSettingsOpen)

  const editorRef = useRef<ProseEditorHandle>(null)

  const [settingsOpenLocal, setSettingsOpenLocal] = useState(false)
  const [ingestOpen, setIngestOpen] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [frameworkOpen, setFrameworkOpen] = useState(false)
  const [newNovelOpen, setNewNovelOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(true)
  const [popped, setPopped] = useState<string | null>(null)
  const [memoryEdit, setMemoryEdit] = useState<MemoryEntry | null>(null)
  const [atlasDraft, setAtlasDraft] = useState<AtlasDraft | null>(null)
  const [outlineBusy, setOutlineBusy] = useState(false)
  const booted = useRef(false)

  useEffect(() => {
    if (booted.current) return
    booted.current = true
    void boot()
  }, [boot])

  // 主题：存在本机，默认浅色，不受项目数据影响
  const uiTheme = useStore((s) => s.ui.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = uiTheme
  }, [uiTheme])

  // 空项目自动建第一章
  useEffect(() => {
    if (!ready || !meta || fatal) return
    if (meta.chapters.length === 0) void addChapter('第一章 未命名')
  }, [ready, meta, fatal, addChapter])

  // 快捷键：Ctrl/⌘ + Shift + F 全文检索；Ctrl/⌘ + N 新建小说
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSearchOpen(true)
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setNewNovelOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 翻到另一本书时，旧书的框架面板不该继续开着
  useEffect(() => {
    setFrameworkOpen(false)
    setPopped(null)
  }, [activeId])

  // 收起右栏时，右栏里弹出来的大窗也要一起收掉
  useEffect(() => {
    if (!rightOpen) setPopped(null)
  }, [rightOpen])

  // 弹窗状态：同一个 key 再点一次收回，任意一个面板同时只弹一个
  const popout = (key: string) => setPopped((k) => (k === key ? null : key))

  useEffect(() => {
    if (!popped) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopped(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [popped])

  const suggestOutline = async () => {
    if (!meta) return
    if (!model.apiKey) {
      notify('先在「设置」里填入 API Key', 'err')
      return
    }
    setOutlineBusy(true)
    try {
      const idx = meta.chapters.findIndex((c) => c.id === useStore.getState().currentId)
      let tail = useStore.getState().content
      if (idx > 0) {
        try {
          tail = (await api.chapter(meta.chapters[idx - 1].id)).content + '\n' + tail
        } catch {
          /* 忽略 */
        }
      }
      const text = await chatOnce(
        model,
        buildOutlineMessages(meta, useStore.getState().chapterTitle || `第${idx + 1}章`, tail),
        { maxTokens: 700, temperature: 0.8 },
      )
      if (text.trim()) patchMeta({ nextOutline: text.trim() })
    } catch (err) {
      notify((err as Error).message, 'err')
    } finally {
      setOutlineBusy(false)
    }
  }

  const saveMemory = (entry: MemoryEntry) => {
    const list = meta?.memory ?? []
    const exists = list.some((m) => m.id === entry.id)
    setMemory(exists ? list.map((m) => (m.id === entry.id ? entry : m)) : [...list, entry])
  }

  const saveAtlas = (draft: AtlasDraft) => {
    if (!meta) return
    if (draft.kind === 'place') {
      const p = draft.value as AtlasPlace
      const places = draft.isNew ? [...meta.atlas.places, p] : meta.atlas.places.map((x) => (x.id === p.id ? p : x))
      setAtlas({ ...meta.atlas, places })
    } else {
      const c = draft.value as AtlasCharacter
      const characters = draft.isNew
        ? [...meta.atlas.characters, c]
        : meta.atlas.characters.map((x) => (x.id === c.id ? c : x))
      setAtlas({ ...meta.atlas, characters })
    }
    setAtlasDraft(null)
  }

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-paper">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-10 w-10 animate-pulse-soft items-center justify-center rounded-xl bg-accent text-white">
            ✒
          </div>
          <span className="text-[12px] text-muted">正在打开墨隐…</span>
        </div>
      </div>
    )
  }

  if (fatal) {
    return (
      <div className="flex h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md rounded-xl border border-line bg-surface p-6 text-center">
          <AlertCircle className="mx-auto mb-2 text-accent" size={22} />
          <h1 className="text-[14px] font-semibold text-ink">后端没起来</h1>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{fatal}</p>
          <p className="mt-3 rounded-lg bg-panel px-3 py-2 text-left text-[11px] leading-relaxed text-soft">
            在项目目录执行 <code className="readout">npm run dev</code>，
            或先 <code className="readout">npm run build</code> 再 <code className="readout">npm start</code>。
          </p>
        </div>
      </div>
    )
  }

  return (
    <div key={activeId ?? 'boot'} className="page-turn flex h-screen flex-col">
      <TopBar
        onOpenSettings={() => setSettingsOpenLocal(true)}
        onSearch={() => setSearchOpen(true)}
        onNewNovel={() => setNewNovelOpen(true)}
        rightOpen={rightOpen}
        onToggleRight={() => setRightOpen((v) => !v)}
      />

      <div className="flex min-h-0 flex-1">
        <LeftRail
          onEditMemory={(e) => setMemoryEdit(e)}
          onNewMemory={() =>
            setMemoryEdit({ id: uid(), kind: '人物', title: '', text: '', tags: [] })
          }
          onSuggestOutline={suggestOutline}
          onStats={() => setStatsOpen(true)}
          onFramework={() => setFrameworkOpen(true)}
          outlineBusy={outlineBusy}
          popped={popped}
          onPopout={popout}
        />

        <CenterStage editorRef={editorRef} onExtract={() => setIngestOpen(true)} onCheck={() => setCheckOpen(true)} />

        {rightOpen && (
          <RightRail
            onEditPlace={(p) => setAtlasDraft({ kind: 'place', value: p, isNew: false })}
            onNewPlace={() =>
              setAtlasDraft({
                kind: 'place',
                isNew: true,
                value: { id: uid(), name: '', region: '', note: '', x: 50, y: 50 },
              })
            }
            onEditCharacter={(c) => setAtlasDraft({ kind: 'character', value: c, isNew: false })}
            onNewCharacter={() =>
              setAtlasDraft({
                kind: 'character',
                isNew: true,
                value: { id: uid(), name: '', role: '配角', traits: '', color: '#bf5f3c' },
              })
            }
            onInsert={(text) => editorRef.current?.insertAtCursor(text)}
            popped={popped}
            onPopout={popout}
          />
        )}
      </div>

      <SettingsModal
        open={settingsOpenLocal || settingsOpen}
        onClose={() => {
          setSettingsOpenLocal(false)
          setSettingsOpen(false)
        }}
      />
      <MemoryIngestModal open={ingestOpen} onClose={() => setIngestOpen(false)} />
      <MemoryEditModal entry={memoryEdit} onClose={() => setMemoryEdit(null)} onSave={saveMemory} />
      <AtlasModal draft={atlasDraft} onClose={() => setAtlasDraft(null)} onSave={saveAtlas} />
      <ContinuityModal open={checkOpen} onClose={() => setCheckOpen(false)} />
      <StatsModal open={statsOpen} onClose={() => setStatsOpen(false)} />
      <FrameworkModal
        open={frameworkOpen}
        onClose={() => setFrameworkOpen(false)}
        onJump={(id) => void useStore.getState().selectChapter(id)}
      />
      <NewNovelWizard open={newNovelOpen} onClose={() => setNewNovelOpen(false)} />
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onJump={(id) => void useStore.getState().selectChapter(id)}
      />

      {toast && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] -translate-x-1/2">
          <div
            className={`animate-fade-up flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12px] shadow-float ${
              toast.kind === 'err'
                ? 'border-accent/40 bg-accent-soft text-accent'
                : toast.kind === 'ok'
                  ? 'border-jade/35 bg-jade-soft text-jade'
                  : 'border-line bg-surface text-soft'
            }`}
          >
            {toast.kind === 'err' ? <AlertCircle size={13} /> : toast.kind === 'ok' ? <CheckCircle2 size={13} /> : <Info size={13} />}
            <span className="max-w-[70vw] truncate">{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  )
}
