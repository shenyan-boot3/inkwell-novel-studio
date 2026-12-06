export type MemoryKind = '人物' | '地点' | '物品' | '设定' | '伏笔' | '事件' | '关系' | '其他'

export interface MemoryEntry {
  id: string
  kind: MemoryKind
  title: string
  text: string
  tags: string[]
  pinned?: boolean
  source?: string
  updatedAt?: number
}

export interface AtlasPlace {
  id: string
  name: string
  region: string
  note: string
  x: number
  y: number
}

export interface AtlasCharacter {
  id: string
  name: string
  role: string
  traits: string
  color: string
}

export type SkillSource = 'manual' | 'distilled' | 'github'

export interface Skill {
  id: string
  name: string
  description: string
  content: string
  source: SkillSource
  url?: string
  enabled: boolean
  createdAt: number
}

export interface ChapterMeta {
  id: string
  title: string
  /** 所属卷名（新建框架时写入，用于左侧目录与框架总览分组） */
  volume?: string
  words: number
  createdAt: number
  updatedAt: number
}

export interface WritingSettings {
  fontFamily: 'sans' | 'serif' | 'kai'
  fontSize: number
  lineHeight: number
  indent: boolean
  theme: 'light' | 'dark'
  textDir: string
  autoSaveMs: number
  /** 全书目标字数 */
  targetWords: number
  /** 单章目标字数 */
  wordsPerChapter: number
}

export interface ProjectMeta {
  title: string
  subtitle: string
  /** 下章大纲要领 */
  nextOutline: string
  /** 全书主旨 / 一句话故事 */
  premise: string
  /** 题材：玄幻 / 都市 / 悬疑 … */
  genre: string
  /** 建书时选的框架模板 */
  template: string
  /** 叙事视角 */
  pov: string
  /** 语气基调 */
  tone: string
  memory: MemoryEntry[]
  atlas: {
    places: AtlasPlace[]
    characters: AtlasCharacter[]
  }
  chapters: ChapterMeta[]
  skills: Skill[]
  settings: WritingSettings
  updatedAt: number
}

/** 书架里的一本书（只放列表需要的轻量信息，正文留在各自目录） */
export interface ProjectSummary {
  id: string
  title: string
  subtitle: string
  genre: string
  template: string
  chapters: number
  words: number
  targetWords: number
  createdAt: number
  updatedAt: number
}

export interface Workspace {
  activeId: string
  projects: ProjectSummary[]
}

export const DEFAULT_META: ProjectMeta = {
  title: '未命名长篇',
  subtitle: '',
  nextOutline: '',
  premise: '',
  genre: '',
  template: 'blank',
  pov: '第三人称限知',
  tone: '',
  memory: [],
  atlas: { places: [], characters: [] },
  chapters: [],
  skills: [],
  settings: {
    fontFamily: 'sans',
    fontSize: 19,
    lineHeight: 2,
    indent: true,
    theme: 'light',
    textDir: '正文',
    autoSaveMs: 1200,
    targetWords: 300000,
    wordsPerChapter: 3000,
  },
  updatedAt: Date.now(),
}
