import type { MemoryKind } from './types.js'

/**
 * 新建小说的框架生成器。
 *
 * 新建一本书只铺骨架：卷名、章名、目标字数、记忆槽位，正文一律留白。
 * 模板决定「卷怎么分、章叫什么」，但不会替你写任何一句正文。
 */

export type NovelTemplate = 'blank' | 'three-act' | 'four-beat' | 'webnovel' | 'mystery'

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

export interface FrameworkChapter {
  title: string
  volume: string
}

export interface FrameworkMemorySlot {
  kind: MemoryKind
  title: string
  text: string
  tags: string[]
}

export interface FrameworkCharacterSlot {
  name: string
  role: string
  traits: string
  color: string
}

export interface Framework {
  title: string
  subtitle: string
  premise: string
  genre: string
  template: NovelTemplate
  pov: string
  tone: string
  targetWords: number
  wordsPerChapter: number
  chapters: FrameworkChapter[]
  memory: FrameworkMemorySlot[]
  characters: FrameworkCharacterSlot[]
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

interface VolumeSpec {
  name: string
  beats: string[]
}

interface TemplateSpec {
  name: string
  volumes: VolumeSpec[]
}

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十']

const TEMPLATES: Record<NovelTemplate, TemplateSpec> = {
  blank: {
    name: '空白骨架',
    volumes: [{ name: '第一卷', beats: [] }],
  },
  'three-act': {
    name: '三幕式',
    volumes: [
      { name: '第一幕 建置', beats: ['日常与缺口', '第一次选择', '拒绝召唤', '跨过门槛'] },
      { name: '第二幕 对抗', beats: ['试炼与盟友', '敌人显形', '中点反转', '代价', '至暗时刻'] },
      { name: '第三幕 解决', beats: ['最后的准备', '高潮对决', '余波与新生'] },
    ],
  },
  'four-beat': {
    name: '起承转合',
    volumes: [
      { name: '第一卷 起', beats: ['开局', '人物登场', '第一件小事', '隐忧'] },
      { name: '第二卷 承', beats: ['推进', '误会', '第一次失败', '关系变化'] },
      { name: '第三卷 转', beats: ['真相露头', '反转', '失去', '决断'] },
      { name: '第四卷 合', beats: ['终局', '对决', '收束', '尾声'] },
    ],
  },
  webnovel: {
    name: '网文长篇',
    volumes: [
      { name: '第一卷 起势', beats: ['黄金开篇', '底牌亮相', '第一次打脸', '小高潮', '换地图'] },
      { name: '第二卷 立名', beats: ['势力登场', '资源争夺', '升级节点', '盟友与背叛', '卷末大高潮'] },
      { name: '第三卷 破局', beats: ['旧敌回归', '规则反转', '牺牲', '越级挑战', '势力洗牌'] },
      { name: '第四卷 登顶', beats: ['终局布局', '底牌尽出', '决战', '尘埃落定', '新世界的门'] },
    ],
  },
  mystery: {
    name: '悬疑推理',
    volumes: [
      { name: '第一卷 案发', beats: ['日常被打破', '第一现场', '可疑的人', '第一个疑点'] },
      { name: '第二卷 追查', beats: ['第一条线索', '伪解答', '第二个死者', '证词矛盾', '夜访'] },
      { name: '第三卷 反转', beats: ['旧案重提', '身份揭露', '凶手假象', '密室解释'] },
      { name: '第四卷 真相', beats: ['最后的线索', '对峙', '动机', '余味'] },
    ],
  },
}

const TEMPLATE_KEYS = Object.keys(TEMPLATES) as NovelTemplate[]

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)))

export function isTemplate(value: unknown): value is NovelTemplate {
  return typeof value === 'string' && (TEMPLATE_KEYS as string[]).includes(value)
}

export function templateName(template: string): string {
  return isTemplate(template) ? TEMPLATES[template].name : TEMPLATES.blank.name
}

function volumeName(template: NovelTemplate, index: number): string {
  const spec = TEMPLATES[template].volumes[index]
  if (spec) return spec.name
  return `第${CN_NUM[index] ?? index + 1}卷`
}

function chapterTitle(template: NovelTemplate, volumeIndex: number, indexInVolume: number, globalIndex: number): string {
  const beats = TEMPLATES[template].volumes[volumeIndex]?.beats ?? []
  const seq = String(globalIndex).padStart(2, '0')
  if (!beats.length) return `第${seq}章 未命名`
  const beat = beats[indexInVolume % beats.length]
  const round = Math.floor(indexInVolume / beats.length)
  const suffix = round > 0 ? `（${CN_NUM[round] ?? round + 1}）` : ''
  return `第${seq}章 ${beat}${suffix}`
}

function memorySlots(): FrameworkMemorySlot[] {
  return [
    { kind: '人物', title: '主角', text: '', tags: ['框架', '人物'] },
    { kind: '人物', title: '对手', text: '', tags: ['框架', '人物'] },
    { kind: '人物', title: '关键配角', text: '', tags: ['框架', '人物'] },
    { kind: '设定', title: '世界规则', text: '', tags: ['框架', '设定'] },
    { kind: '设定', title: '核心冲突', text: '', tags: ['框架', '设定'] },
    { kind: '伏笔', title: '主线伏笔', text: '', tags: ['框架', '伏笔'] },
    { kind: '伏笔', title: '开篇钩子', text: '', tags: ['框架', '伏笔'] },
  ]
}

function characterSlots(): FrameworkCharacterSlot[] {
  return [
    { name: '主角', role: '主角', traits: '', color: '#bf5f3c' },
    { name: '对手', role: '对手', traits: '', color: '#a6493f' },
    { name: '关键配角', role: '配角', traits: '', color: '#2f6b62' },
  ]
}

export function buildFramework(input: FrameworkInput = {}): Framework {
  const template: NovelTemplate = isTemplate(input.template) ? input.template : 'blank'
  const volumes = clamp(input.volumes ?? TEMPLATES[template].volumes.length, 1, 24)
  const chaptersPerVolume = clamp(input.chaptersPerVolume ?? 12, 1, 200)
  const wordsPerChapter = clamp(input.wordsPerChapter ?? 3000, 200, 20000)
  const autoTarget = volumes * chaptersPerVolume * wordsPerChapter
  const targetWords = clamp(input.targetWords ?? autoTarget, 1000, 50_000_000)

  const chapters: FrameworkChapter[] = []
  for (let v = 0; v < volumes; v += 1) {
    const name = volumeName(template, v)
    for (let i = 0; i < chaptersPerVolume; i += 1) {
      chapters.push({ title: chapterTitle(template, v, i, chapters.length + 1), volume: name })
    }
  }

  return {
    title: (input.title ?? '').trim() || '未命名长篇',
    subtitle: (input.subtitle ?? '').trim(),
    premise: (input.premise ?? '').trim(),
    genre: (input.genre ?? '').trim(),
    template,
    pov: (input.pov ?? '').trim() || '第三人称限知',
    tone: (input.tone ?? '').trim(),
    targetWords,
    wordsPerChapter,
    chapters,
    memory: memorySlots(),
    characters: characterSlots(),
  }
}

export function previewFramework(input: FrameworkInput = {}): FrameworkPreview {
  const fw = buildFramework(input)
  const volumes: { name: string; chapters: string[] }[] = []
  for (const chapter of fw.chapters) {
    let bucket = volumes.find((v) => v.name === chapter.volume)
    if (!bucket) {
      bucket = { name: chapter.volume, chapters: [] }
      volumes.push(bucket)
    }
    bucket.chapters.push(chapter.title)
  }
  return {
    template: fw.template,
    templateName: templateName(fw.template),
    title: fw.title,
    volumes,
    chapters: fw.chapters.length,
    targetWords: fw.targetWords,
    wordsPerChapter: fw.wordsPerChapter,
    memory: fw.memory.length,
    characters: fw.characters.length,
  }
}
