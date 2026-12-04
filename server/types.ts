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
}

export interface ProjectMeta {
  title: string
  subtitle: string
  /** 下章大纲要领 */
  nextOutline: string
  /** 全书主旨 / 一句话故事 */
  premise: string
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

export const DEFAULT_META: ProjectMeta = {
  title: '未命名长篇',
  subtitle: '',
  nextOutline: '',
  premise: '',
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
  },
  updatedAt: Date.now(),
}
