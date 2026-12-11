import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from './api'
import { recordDaily } from './stats'
import {
  countWords,
  DEFAULT_MODEL,
  type ChapterMeta,
  type FrameworkInput,
  type MemoryEntry,
  type ModelConfig,
  type ProjectMeta,
  type ProjectSummary,
  type Skill,
} from './types'

export type ToastKind = 'ok' | 'err' | 'info'
export interface Toast {
  id: number
  text: string
  kind: ToastKind
}

/** 模型体检结果：顶栏那颗灯就是它的颜色，不用猜「到底能不能用」 */
export interface ModelStatus {
  state: 'idle' | 'checking' | 'ok' | 'fail'
  latency?: number
  error?: string
  /** 网关真实返回的模型清单，点一个就能换上 */
  models: string[]
  checkedAt?: number
  /** 模型清单拉得到吗（拉得到 ≠ 能用） */
  listOk?: boolean
  /** 真的发一次对话成功了吗 —— 这才是「能不能用」 */
  chatOk?: boolean
  /** 体检时模型回的原文，给人看一眼 */
  sample?: string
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
  /** 书架：这台机器上的所有小说 */
  projects: ProjectSummary[]
  activeId: string | null
  currentId: string | null
  content: string
  chapterTitle: string
  dirty: boolean
  saving: boolean
  savedAt: number | null
  streaming: boolean

  model: ModelConfig
  setModel: (patch: Partial<ModelConfig>) => void

  /** 模型可用性（运行时状态，不持久化） */
  modelStatus: ModelStatus
  setModelStatus: (patch: Partial<ModelStatus>) => void
  /** 真打一次网关，把结果写进 modelStatus；返回是否可用 */
  checkModel: () => Promise<boolean>

  /** 续写失败的原因，留在正文上方显眼处，直到手动关掉 */
  aiError: string | null
  setAiError: (text: string | null) => void

  /** 设置面板开关：正文页的「修一下模型」要能直接把它拉起来 */
  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void

  /** 被判定用不了的模型：从下拉清单里藏起来，别再让人点到 */
  hiddenModels: string[]
  hideModel: (name: string) => void
  hideModels: (names: string[]) => void
  unhideModel: (name: string) => void
  unhideAll: () => void

  /** 刚提炼出来、还没放进 Skill 面板的草稿卡 */
  draftSkill: Skill | null
  setDraftSkill: (skill: Skill | null) => void
  /** 把草稿卡收进 Skill 面板 */
  commitDraftSkill: () => void

  /** 最近一次「保存到正文」的结果，用来定位文件 */
  lastSaved: { file: string; path: string; dir: string; words: number } | null
  clearLastSaved: () => void
  revealLastSaved: () => Promise<void>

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

  /** 新建一部小说：先立框架，再逐章填 */
  createNovel: (input: FrameworkInput) => Promise<void>
  /** 翻到书架上的另一本 */
  switchProject: (id: string) => Promise<void>
  deleteNovel: (id: string) => Promise<void>
  refreshProjects: () => Promise<void>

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
let inflightWrites: Promise<unknown>[] = []

/** 记下在途写请求，翻书前等它们落地，免得写到下一本书里 */
function track<T>(p: Promise<T>): Promise<T> {
  let wrapped: Promise<unknown>
  wrapped = p.finally(() => {
    inflightWrites = inflightWrites.filter((x) => x !== wrapped)
  })
  inflightWrites.push(wrapped)
  return p
}

/**
 * 翻书/新建之前，把还没落盘的草稿和延迟补丁先写掉。
 * 不这么做，定时器会在切换之后才触发，把上一本的字写进新书目录。
 */
async function flushPending(get: () => Store, set: (partial: Partial<Store>) => void) {
  if (draftTimer) {
    clearTimeout(draftTimer)
    draftTimer = null
  }
  if (metaTimer) {
    clearTimeout(metaTimer)
    metaTimer = null
    const payload = pendingMeta
    pendingMeta = {}
    if (Object.keys(payload).length) {
      try {
        await api.saveProject(payload)
      } catch {
        /* 下面的显式保存兜底 */
      }
    }
  }
  const s = get()
  if (s.dirty && s.currentId) {
    try {
      await api.saveChapter(s.currentId, { title: s.chapterTitle, content: s.content })
    } catch {
      /* 离线时保持脏标记，不阻塞翻页 */
    }
    set({ dirty: false })
  }
  if (inflightWrites.length) await Promise.allSettled([...inflightWrites])
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ready: false,
      fatal: null,
      root: '',
      meta: null,
      projects: [],
      activeId: null,
      currentId: null,
      content: '',
      chapterTitle: '',
      dirty: false,
      saving: false,
      savedAt: null,
      streaming: false,

      model: DEFAULT_MODEL,
      setModel: (patch) => set((s) => ({ model: { ...s.model, ...patch } })),

      modelStatus: { state: 'idle', models: [] },
      setModelStatus: (patch) => set((s) => ({ modelStatus: { ...s.modelStatus, ...patch } })),

      checkModel: async () => {
        const m = get().model
        if (!m.apiKey.trim()) {
          set({
            modelStatus: {
              state: 'fail',
              models: get().modelStatus.models ?? [],
              error: '还没填 API Key —— 点这里填上，或先用下面的「拉取」看看这个网关给不给模型',
              checkedAt: Date.now(),
            },
          })
          return false
        }
        set({ modelStatus: { ...get().modelStatus, state: 'checking', error: undefined } })
        try {
          const r = await api.ping(m)
          if (r.ok) {
            set({
              modelStatus: {
                state: 'ok',
                latency: r.latency,
                models: r.models ?? get().modelStatus.models ?? [],
                error: undefined,
                checkedAt: Date.now(),
                listOk: r.listOk,
                chatOk: true,
                sample: r.sample,
              },
            })
            return true
          }
          set({
            modelStatus: {
              ...get().modelStatus,
              state: 'fail',
              models: r.models?.length ? r.models : get().modelStatus.models,
              listOk: r.listOk,
              chatOk: false,
              error: r.error || '网关没有回应',
              checkedAt: Date.now(),
            },
          })
          return false
        } catch (err) {
          set({
            modelStatus: {
              ...get().modelStatus,
              state: 'fail',
              error: (err as Error).message,
              checkedAt: Date.now(),
            },
          })
          return false
        }
      },

      aiError: null,
      setAiError: (text) => set({ aiError: text }),

      settingsOpen: false,
      setSettingsOpen: (open) => set({ settingsOpen: open }),

      hiddenModels: [],
      hideModel: (name) =>
        set((s) => ({
          hiddenModels: name && !s.hiddenModels.includes(name) ? [...s.hiddenModels, name] : s.hiddenModels,
        })),
      hideModels: (names) =>
        set((s) => ({
          hiddenModels: Array.from(new Set([...s.hiddenModels, ...names.filter((n) => n && n !== s.model.model)])),
        })),
      unhideModel: (name) => set((s) => ({ hiddenModels: s.hiddenModels.filter((m) => m !== name) })),
      unhideAll: () => set({ hiddenModels: [] }),

      draftSkill: null,
      setDraftSkill: (skill) => set({ draftSkill: skill }),
      commitDraftSkill: () => {
        const d = get().draftSkill
        if (!d) return
        const meta = get().meta
        if (!meta) return
        // 同名同内容就不重复加
        const exists = (meta.skills ?? []).some((s) => s.name === d.name && s.content === d.content)
        if (!exists) get().patchMeta({ skills: [...(meta.skills ?? []), d] })
        set({ draftSkill: null })
        get().notify(exists ? `「${d.name}」已经在列表里了` : `已把「${d.name}」放进 Skill`, exists ? 'info' : 'ok')
      },

      lastSaved: null,
      clearLastSaved: () => set({ lastSaved: null }),
      revealLastSaved: async () => {
        const s = get().lastSaved
        if (!s) return
        try {
          await api.reveal(s.path)
        } catch (err) {
          get().notify((err as Error).message, 'err')
        }
      },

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
          const { meta, root, activeId, projects } = await api.project()
          set({ meta, root, activeId, projects })
          const first = meta.chapters[0]
          if (first) await get().selectChapter(first.id)
          set({ ready: true })
        } catch (err) {
          set({ fatal: (err as Error).message, ready: true })
        }
      },

      createNovel: async (input) => {
        await flushPending(get, set)
        const res = await api.createProject(input)
        set({
          meta: res.meta,
          projects: res.projects,
          activeId: res.activeId,
          currentId: null,
          content: '',
          chapterTitle: '',
          dirty: false,
          savedAt: null,
        })
        const first = res.meta.chapters[0]
        if (first) await get().selectChapter(first.id)
        get().notify(`《${res.meta.title}》框架已铺开 · ${res.meta.chapters.length} 章待写`, 'ok')
      },

      switchProject: async (id) => {
        if (get().activeId === id) return
        await flushPending(get, set)
        const res = await api.activateProject(id)
        set({
          meta: res.meta,
          projects: res.projects,
          activeId: res.activeId,
          currentId: null,
          content: '',
          chapterTitle: '',
          dirty: false,
          savedAt: null,
        })
        const first = res.meta.chapters[0]
        if (first) await get().selectChapter(first.id)
        get().notify(`翻到《${res.meta.title}》`, 'info')
      },

      deleteNovel: async (id) => {
        const removingActive = get().activeId === id
        if (removingActive) await flushPending(get, set)
        const res = await api.deleteProject(id)
        if (!removingActive) {
          set({ projects: res.projects })
          get().notify('已从书架移除', 'ok')
          return
        }
        set({
          meta: res.meta,
          projects: res.projects,
          activeId: res.activeId,
          currentId: null,
          content: '',
          chapterTitle: '',
          dirty: false,
          savedAt: null,
        })
        const first = res.meta.chapters[0]
        if (first) await get().selectChapter(first.id)
        get().notify('已从书架移除，翻到上一本', 'ok')
      },

      refreshProjects: async () => {
        const ws = await api.projects()
        set({ projects: ws.projects, activeId: ws.activeId })
      },

      patchMeta: (patch) => {
        const meta = get().meta
        if (!meta) return
        const next: ProjectMeta = { ...meta, ...patch, updatedAt: Date.now() }
        const activeId = get().activeId
        const projects = get().projects.map((p) =>
          p.id === activeId
            ? {
                ...p,
                title: next.title,
                targetWords: next.settings.targetWords,
                chapters: next.chapters.length,
                words: next.chapters.reduce((n, c) => n + (c.words || 0), 0),
              }
            : p,
        )
        set({ meta: next, projects })
        track(api.saveProject(patch)).catch((err) => get().notify((err as Error).message, 'err'))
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
          track(api.saveProject(payload)).catch((err) => get().notify((err as Error).message, 'err'))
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
          track(api.saveChapter(s.currentId, { title: s.chapterTitle, content: s.content }))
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
          set({ dirty: false, savedAt: Date.now(), lastSaved: result })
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
        const current = meta.chapters.find((c) => c.id === currentId)
        const row = await api.createChapter(
          title || `第${meta.chapters.length + 1}章 未命名`,
          currentId ?? undefined,
          current?.volume,
        )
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
      partialize: (s) => ({ model: s.model, ui: s.ui, hiddenModels: s.hiddenModels }),
      merge: (persisted: any, current) => {
        const p = persisted ?? {}
        return {
          ...current,
          ...p,
          model: { ...current.model, ...(p.model ?? {}) },
          hiddenModels: Array.isArray(p.hiddenModels) ? p.hiddenModels : [],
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
