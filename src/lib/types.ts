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

export interface ChapterMeta {
  id: string
  title: string
  /** 所属卷名（新建框架时写入） */
  volume?: string
  words: number
  createdAt: number
  updatedAt: number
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
  nextOutline: string
  premise: string
  genre: string
  template: string
  pov: string
  tone: string
  memory: MemoryEntry[]
  atlas: { places: AtlasPlace[]; characters: AtlasCharacter[] }
  chapters: ChapterMeta[]
  skills: Skill[]
  settings: WritingSettings
  updatedAt: number
}

/** 书架条目：一本书的轻量信息 */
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

export type NovelTemplate = 'blank' | 'three-act' | 'four-beat' | 'webnovel' | 'mystery'

/** 新建小说的配置：字数、卷章、模板都由作者定 */
export interface FrameworkInput {
  title?: string
  subtitle?: string
  premise?: string
  genre?: string
  template?: NovelTemplate
  volumes?: number
  chaptersPerVolume?: number
  wordsPerChapter?: number
  targetWords?: number
  pov?: string
  tone?: string
}

export interface FrameworkPreview {
  template: NovelTemplate
  templateName: string
  title: string
  volumes: { name: string; chapters: string[] }[]
  chapters: number
  targetWords: number
  wordsPerChapter: number
  memory: number
  characters: number
}

export const TEMPLATE_LABEL: Record<string, string> = {
  blank: '空白骨架',
  'three-act': '三幕式',
  'four-beat': '起承转合',
  webnovel: '网文长篇',
  mystery: '悬疑推理',
}

export interface ModelConfig {
  provider: 'deepseek' | 'dsh' | 'custom'
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
  maxTokens: number
}

export const DEFAULT_MODEL: ModelConfig = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.88,
  maxTokens: 4096,
}

export const MEMORY_KINDS: MemoryKind[] = ['人物', '地点', '物品', '设定', '伏笔', '事件', '关系', '其他']

export const KIND_COLOR: Record<MemoryKind, string> = {
  人物: '#bf5f3c',
  地点: '#2f6b62',
  物品: '#a67c2e',
  设定: '#6b5aa6',
  伏笔: '#a6493f',
  事件: '#3f6ba6',
  关系: '#8a5a2f',
  其他: '#8a8073',
}

export function countWords(text: string): number {
  if (!text) return 0
  const cjk = text.match(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g)?.length ?? 0
  const latin =
    text.replace(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9]+/g)?.length ?? 0
  return cjk + latin
}

export function splitParagraphs(text: string): string[] {
  return (text || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
}
