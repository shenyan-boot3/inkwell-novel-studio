import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from './api'
import { recordDaily } from './stats'
import {
  countWords,
  DEFAULT_MODEL,
  type ChapterMeta,
  type MemoryEntry,
  type ModelConfig,
  type ProjectMeta,
  type Skill,
} from './types'

export type ToastKind = 'ok' | 'err' | 'info'
export interface Toast {
  id: number
  text: string
  kind: ToastKind
}

export interface UiPrefs {
  theme: 'light' | 'dark'
  fontFamily: 'sans' | 'serif' | 'kai'
  fontSize: number
  lineHeight: number
  indent: boolean
  /** 每块面板的折叠状态：第一次用只露出重要的几块 */
  collapsed: Record<string, boolean>
  /** 右栏下方：对话 / 贴 */
  rightTab: 'chat' | 'paste'
}

export const DEFAULT_COLLAPSED: Record<string, boolean> = {
  outline: false,
  memory: false,
  chapters: false,
  atlas: false,
  chat: false,
  skills: true,
}

/** 排版与主题是个人偏好，存在本机浏览器里：换项目、换设备都不会被别人的设置覆盖 */
export const DEFAULT_UI: UiPrefs = {
  theme: 'light',
  fontFamily: 'sans',
  fontSize: 19,
  lineHeight: 2,
  indent: true,
  collapsed: DEFAULT_COLLAPSED,
  rightTab: 'chat',
}

interface Store {
  ready: boolean
  fatal: string | null
  root: string
  meta: ProjectMeta | null
  currentId: string | null
  content: string
  chapterTitle: string
  dirty: boolean
  saving: boolean
  savedAt: number | null
  streaming: boolean

  model: ModelConfig
  setModel: (patch: Partial<ModelConfig>) => void

  ui: UiPrefs
  setUi: (patch: Partial<UiPrefs>) => void
  togglePanel: (key: string) => void
  isCollapsed: (key: string) => boolean

  addSkill: (skill: Skill) => void
  updateSkill: (id: string, patch: Partial<Skill>) => void
  removeSkill: (id: string) => void

  toast: Toast | null
  notify: (text: string, kind?: ToastKind) => void
  clearToast: () => void

  boot: () => Promise<void>
  patchMeta: (patch: Partial<ProjectMeta>) => void
  patchMetaSoon: (patch: Partial<ProjectMeta>) => void

  selectChapter: (id: string) => Promise<void>
  setContent: (text: string) => void
  setChapterTitle: (title: string) => void
  saveDraft: () => Promise<void>
  saveToDisk: () => Promise<void>
  setStreaming: (v: boolean) => void

  addChapter: (title?: string) => Promise<void>
  removeChapter: (id: string) => Promise<void>
  shiftChapter: (dir: 'up' | 'down') => Promise<void>
  moveAny: (id: string, dir: 'up' | 'down') => Promise<void>
  gotoChapter: (delta: 1 | -1) => Promise<void>

  setMemory: (list: MemoryEntry[]) => void
  mergeMemory: (list: MemoryEntry[]) => void
  setAtlas: (atlas: ProjectMeta['atlas']) => void
}

let draftTimer: ReturnType<typeof setTimeout> | null = null
let metaTimer: ReturnType<typeof setTimeout> | null = null
let pendingMeta: Partial<ProjectMeta> = {}
let toastSeq = 1

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ready: false,
      fatal: null,
      root: '',
      meta: null,
      currentId: null,
      content: '',
      chapterTitle: '',
      dirty: false,
      saving: false,
      savedAt: null,
      streaming: false,

      model: DEFAULT_MODEL,
      setModel: (patch) => set((s) => ({ model: { ...s.model, ...patch } })),

      ui: DEFAULT_UI,
      setUi: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),
      togglePanel: (key) =>
        set((s) => ({
          ui: { ...s.ui, collapsed: { ...DEFAULT_COLLAPSED, ...s.ui.collapsed, [key]: !s.ui.collapsed?.[key] } },
        })),
      isCollapsed: (key) => get().ui.collapsed?.[key] ?? DEFAULT_COLLAPSED[key] ?? false,

      addSkill: (skill) => {
        const meta = get().meta
        if (!meta) return
        get().patchMeta({ skills: [...(meta.skills ?? []), skill] })
      },
      updateSkill: (id, patch) => {
        const meta = get().meta
        if (!meta) return
        get().patchMeta({ skills: (meta.skills ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)) })
      },
      removeSkill: (id) => {
        const meta = get().meta
        if (!meta) return
        get().patchMeta({ skills: (meta.skills ?? []).filter((s) => s.id !== id) })
      },

      toast: null,
      notify: (text, kind = 'info') => {
        const id = toastSeq++
        set({ toast: { id, text, kind } })
        setTimeout(() => {
          if (get().toast?.id === id) set({ toast: null })
        }, kind === 'err' ? 5200 : 2600)
      },
      clearToast: () => set({ toast: null }),

      boot: async () => {
        try {
          const { meta, root } = await api.project()
          set({ meta, root })
          const first = meta.chapters[0]
          if (first) await get().selectChapter(first.id)
          set({ ready: true })
        } catch (err) {
          set({ fatal: (err as Error).message, ready: true })
        }
      },

      patchMeta: (patch) => {
        const meta = get().meta
        if (!meta) return
        const next: ProjectMeta = { ...meta, ...patch, updatedAt: Date.now() }
        set({ meta: next })
        api.saveProject(patch).catch((err) => get().notify((err as Error).message, 'err'))
      },

      patchMetaSoon: (patch) => {
        const meta = get().meta
        if (!meta) return
        set({ meta: { ...meta, ...patch } })
        pendingMeta = { ...pendingMeta, ...patch }
        if (metaTimer) clearTimeout(metaTimer)
        metaTimer = setTimeout(() => {
          const payload = pendingMeta
          pendingMeta = {}
          metaTimer = null
          api.saveProject(payload).catch((err) => get().notify((err as Error).message, 'err'))
        }, 700)
      },

      selectChapter: async (id) => {
        const state = get()
        if (state.currentId === id && state.ready) return
        if (state.dirty && state.currentId) {
          await api.saveChapter(state.currentId, { title: state.chapterTitle, content: state.content })
        }
        const data = await api.chapter(id)
        set({
          currentId: id,
          content: data.content,
          chapterTitle: data.title,
          dirty: false,
          savedAt: null,
        })
      },

      setContent: (text) => {
        set({ content: text, dirty: true })
        const { currentId, meta } = get()
        if (!currentId || !meta) return
        if (draftTimer) clearTimeout(draftTimer)
        draftTimer = setTimeout(() => {
          draftTimer = null
          const s = get()
          if (!s.currentId || !s.dirty) return
          api
            .saveChapter(s.currentId, { title: s.chapterTitle, content: s.content })
            .then((row) => {
              const m = get().meta
              if (!m) return
              const chapters = m.chapters.map((c) => (c.id === row.id ? row : c))
              set({
                dirty: false,
                savedAt: Date.now(),
                meta: { ...m, chapters },
              })
              recordDaily(chapters.reduce((n, c) => n + (c.words || 0), 0))
            })
            .catch((err) => get().notify(`草稿保存失败：${(err as Error).message}`, 'err'))
        }, meta.settings.autoSaveMs)
      },

      setChapterTitle: (title) => {
        set({ chapterTitle: title, dirty: true })
        const { currentId, meta } = get()
        if (!currentId || !meta) return
        const m = { ...meta, chapters: meta.chapters.map((c) => (c.id === currentId ? { ...c, title } : c)) }
        set({ meta: m })
        get().setContent(get().content)
      },

      saveDraft: async () => {
        const { currentId, content, chapterTitle, meta } = get()
        if (!currentId) return
        set({ saving: true })
        try {
          const row = await api.saveChapter(currentId, { title: chapterTitle, content })
          const m = get().meta
          if (m) set({ meta: { ...m, chapters: m.chapters.map((c) => (c.id === row.id ? row : c)) } })
          set({ dirty: false, savedAt: Date.now() })
          if (!meta) return
        } catch (err) {
          get().notify((err as Error).message, 'err')
        } finally {
          set({ saving: false })
        }
      },

      saveToDisk: async () => {
        const { currentId, content, chapterTitle, meta } = get()
        if (!currentId || !meta) return
        set({ saving: true })
        try {
          await api.saveChapter(currentId, { title: chapterTitle, content })
          const result = await api.exportChapter(currentId, meta.settings.textDir)
          set({ dirty: false, savedAt: Date.now() })
          const m = get().meta
          if (m) {
            const chapters = m.chapters.map((c) =>
              c.id === currentId
                ? { ...c, title: chapterTitle, words: countWords(content), updatedAt: Date.now() }
                : c,
            )
            set({ meta: { ...m, chapters } })
            recordDaily(chapters.reduce((n, c) => n + (c.words || 0), 0))
          }
          get().notify(`已写入 ${result.dir}\\${result.file}`, 'ok')
        } catch (err) {
          get().notify((err as Error).message, 'err')
        } finally {
          set({ saving: false })
        }
      },

      setStreaming: (v) => set({ streaming: v }),

      addChapter: async (title) => {
        const { meta, currentId } = get()
        if (!meta) return
        const row = await api.createChapter(title || `第${meta.chapters.length + 1}章 未命名`, currentId ?? undefined)
        set({ meta: { ...meta, chapters: [...meta.chapters, row] } })
        const fresh = await api.project()
        set({ meta: fresh.meta })
        await get().selectChapter(row.id)
        get().notify('已新建章节', 'ok')
      },

      removeChapter: async (id) => {
        const { meta, currentId } = get()
        if (!meta || meta.chapters.length <= 1) {
          get().notify('至少保留一章', 'err')
          return
        }
        const { chapters } = await api.deleteChapter(id)
        set({ meta: { ...meta, chapters } })
        if (currentId === id) {
          const next = chapters[0]
          set({ currentId: null })
          if (next) await get().selectChapter(next.id)
        }
        get().notify('章节已删除', 'ok')
      },

      shiftChapter: async (dir) => {
        const { currentId, meta } = get()
        if (!currentId || !meta) return
        const { chapters } = await api.moveChapter(currentId, dir)
        set({ meta: { ...meta, chapters } })
      },

      moveAny: async (id, dir) => {
        const meta = get().meta
        if (!meta) return
        const { chapters } = await api.moveChapter(id, dir)
        set({ meta: { ...meta, chapters } })
      },

      gotoChapter: async (delta) => {
        const { currentId, meta } = get()
        if (!currentId || !meta) return
        const i = meta.chapters.findIndex((c) => c.id === currentId)
        const target = meta.chapters[i + delta]
        if (target) await get().selectChapter(target.id)
        else get().notify(delta > 0 ? '已经是最后一章了' : '已经是第一章了', 'info')
      },

      setMemory: (list) => {
        const meta = get().meta
        if (!meta) return
        get().patchMeta({ memory: list })
      },

      mergeMemory: (list) => {
        const meta = get().meta
        if (!meta) return
        get().patchMeta({ memory: list })
      },

      setAtlas: (atlas) => get().patchMeta({ atlas }),
    }),
    {
      name: 'inkwell-settings',
      partialize: (s) => ({ model: s.model, ui: s.ui }),
      merge: (persisted: any, current) => {
        const p = persisted ?? {}
        return {
          ...current,
          ...p,
          model: { ...current.model, ...(p.model ?? {}) },
          ui: {
            ...DEFAULT_UI,
            ...(p.ui ?? {}),
            collapsed: { ...DEFAULT_COLLAPSED, ...(p.ui?.collapsed ?? {}) },
          },
        }
      },
    },
  ),
)

export function chapterIndexOf(meta: ProjectMeta | null, id: string | null) {
  if (!meta || !id) return -1
  return meta.chapters.findIndex((c) => c.id === id)
}

export function neighborOf(meta: ProjectMeta | null, id: string | null): { prev?: ChapterMeta; next?: ChapterMeta } {
  const i = chapterIndexOf(meta, id)
  if (!meta || i < 0) return {}
  return { prev: meta.chapters[i - 1], next: meta.chapters[i + 1] }
}
