import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { DATA_DIR, DEFAULT_TEXT_DIR, ROOT } from './paths.js'
import { DEFAULT_META, type ChapterMeta, type ProjectMeta, type ProjectSummary, type Workspace } from './types.js'
import { buildFramework, type FrameworkInput } from './framework.js'

export const uid = () => crypto.randomBytes(6).toString('hex')

/** 所有书都放在 data/projects/<id>/ 下，一本一个目录：project.json + chapters/ */
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects')
const WORKSPACE_FILE = path.join(DATA_DIR, 'workspace.json')

/** 旧版单项目布局：首次启动时会被搬进 projects/，原文件保留不删 */
const LEGACY_META_FILE = path.join(DATA_DIR, 'project.json')
const LEGACY_CHAPTERS_DIR = path.join(DATA_DIR, 'chapters')

let activeIdCache: string | null = null
let workspacePromise: Promise<Workspace> | null = null
/** 工作区对象在进程内只保留一份，所有书架变更都改它再落盘，避免互相覆盖 */
let wsCache: Workspace | null = null

/* ------------------------------------------------------------------ */
/* 基础读写                                                            */
/* ------------------------------------------------------------------ */

async function readJson<T>(file: string): Promise<T | null> {
  try {
    const raw = (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '')
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

async function writeJson(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8')
}

export function projectDir(id: string) {
  return path.join(PROJECTS_DIR, id)
}

const metaFileOf = (id: string) => path.join(projectDir(id), 'project.json')
const chaptersDirOf = (id: string) => path.join(projectDir(id), 'chapters')

export function countWords(text: string): number {
  if (!text) return 0
  const cjk = text.match(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g)?.length ?? 0
  const latin = text.replace(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9]+/g)?.length ?? 0
  return cjk + latin
}

function normalizeMeta(parsed: Partial<ProjectMeta> | null | undefined): ProjectMeta {
  const p = parsed ?? {}
  return {
    ...DEFAULT_META,
    ...p,
    genre: p.genre ?? '',
    template: p.template ?? 'blank',
    pov: p.pov ?? DEFAULT_META.pov,
    tone: p.tone ?? '',
    memory: p.memory ?? [],
    atlas: { places: p.atlas?.places ?? [], characters: p.atlas?.characters ?? [] },
    chapters: p.chapters ?? [],
    skills: p.skills ?? [],
    settings: { ...DEFAULT_META.settings, ...(p.settings ?? {}) },
  }
}

async function readMetaFile(id: string): Promise<ProjectMeta | null> {
  const parsed = await readJson<Partial<ProjectMeta>>(metaFileOf(id))
  return parsed ? normalizeMeta(parsed) : null
}

function summaryFromMeta(id: string, meta: ProjectMeta): ProjectSummary {
  return {
    id,
    title: meta.title,
    subtitle: meta.subtitle,
    genre: meta.genre ?? '',
    template: meta.template ?? 'blank',
    chapters: meta.chapters.length,
    words: meta.chapters.reduce((n, c) => n + (c.words || 0), 0),
    targetWords: meta.settings.targetWords ?? 0,
    createdAt: meta.chapters[0]?.createdAt ?? meta.updatedAt,
    updatedAt: meta.updatedAt,
  }
}

async function readWorkspaceFile(): Promise<Workspace> {
  const ws = await readJson<Workspace>(WORKSPACE_FILE)
  if (!ws || !Array.isArray(ws.projects)) return { activeId: '', projects: [] }
  return { activeId: ws.activeId ?? '', projects: ws.projects }
}

async function writeWorkspaceFile(ws: Workspace) {
  await writeJson(WORKSPACE_FILE, ws)
}

async function syncSummary(id: string, meta: ProjectMeta) {
  const ws = await ensureWorkspace()
  const entry = ws.projects.find((p) => p.id === id)
  if (entry) Object.assign(entry, summaryFromMeta(id, meta))
  else ws.projects.push(summaryFromMeta(id, meta))
  await writeWorkspaceFile(ws)
}

/* ------------------------------------------------------------------ */
/* 工作区：多本书                                                      */
/* ------------------------------------------------------------------ */

async function buildWorkspace(): Promise<Workspace> {
  await fs.mkdir(PROJECTS_DIR, { recursive: true })
  const ws = await readWorkspaceFile()
  let changed = false

  const dirsNow = async () =>
    (await fs.readdir(PROJECTS_DIR, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)

  let dirs = await dirsNow()

  // 1. 旧版单项目 → 搬进 projects/p-main/（旧文件原样保留，方便回退）
  if (ws.projects.length === 0 && dirs.length === 0) {
    const legacy = await readJson<Partial<ProjectMeta>>(LEGACY_META_FILE)
    if (legacy) {
      const id = 'p-main'
      const meta = normalizeMeta(legacy)
      await fs.mkdir(chaptersDirOf(id), { recursive: true })
      await writeJson(metaFileOf(id), meta)
      try {
        const files = await fs.readdir(LEGACY_CHAPTERS_DIR)
        for (const f of files) {
          if (!f.endsWith('.json')) continue
          await fs.copyFile(path.join(LEGACY_CHAPTERS_DIR, f), path.join(chaptersDirOf(id), f))
        }
      } catch {
        /* 旧目录不存在就算了 */
      }
      ws.projects.push(summaryFromMeta(id, meta))
      ws.activeId = id
      changed = true
      dirs = await dirsNow()
    }
  }

  // 2. 目录里有、索引里没有的书，补进书架
  for (const id of dirs) {
    const meta = await readMetaFile(id)
    if (!meta) continue
    const existing = ws.projects.find((p) => p.id === id)
    if (!existing) {
      ws.projects.push(summaryFromMeta(id, meta))
      changed = true
    } else {
      const fresh = summaryFromMeta(id, meta)
      if (
        fresh.words !== existing.words ||
        fresh.chapters !== existing.chapters ||
        fresh.title !== existing.title ||
        fresh.targetWords !== existing.targetWords
      ) {
        Object.assign(existing, fresh)
        changed = true
      }
    }
  }

  // 3. 目录已经不在的条目清掉
  const before = ws.projects.length
  ws.projects = ws.projects.filter((p) => dirs.includes(p.id))
  if (ws.projects.length !== before) changed = true

  // 4. 全新安装：给一本空白骨架书，界面不至于空着
  if (ws.projects.length === 0) {
    const created = await createProjectInternal({ title: '未命名长篇', template: 'blank', volumes: 1, chaptersPerVolume: 3, wordsPerChapter: 3000, targetWords: 9000 })
    ws.projects.push(created.summary)
    ws.activeId = created.id
    changed = true
  }

  if (!ws.projects.some((p) => p.id === ws.activeId)) {
    ws.activeId = ws.projects[0].id
    changed = true
  }

  if (changed) await writeWorkspaceFile(ws)
  activeIdCache = ws.activeId
  wsCache = ws
  return ws
}

export async function ensureWorkspace(): Promise<Workspace> {
  if (wsCache) return wsCache
  if (!workspacePromise) {
    workspacePromise = buildWorkspace().catch((err) => {
      workspacePromise = null
      throw err
    })
  }
  return workspacePromise
}

export async function getActiveId(): Promise<string> {
  if (activeIdCache) return activeIdCache
  const ws = await ensureWorkspace()
  return ws.activeId
}

/** 当前书的目录。所有章节读写都从这里出发。 */
export async function activePaths() {
  const id = await getActiveId()
  const dir = projectDir(id)
  const chaptersDir = chaptersDirOf(id)
  await fs.mkdir(chaptersDir, { recursive: true })
  return { id, dir, metaFile: metaFileOf(id), chaptersDir }
}

export async function listProjects(): Promise<Workspace> {
  return ensureWorkspace()
}

export async function createProject(input: FrameworkInput) {
  const ws = await ensureWorkspace()
  const created = await createProjectInternal(input)
  ws.projects.push(created.summary)
  ws.activeId = created.id
  await writeWorkspaceFile(ws)
  activeIdCache = created.id
  return { id: created.id, meta: created.meta, activeId: created.id, projects: ws.projects }
}

async function createProjectInternal(input: FrameworkInput) {
  const id = uid()
  const fw = buildFramework(input)
  const now = Date.now()
  const chaptersDir = chaptersDirOf(id)
  await fs.mkdir(chaptersDir, { recursive: true })

  const meta: ProjectMeta = {
    ...DEFAULT_META,
    title: fw.title,
    subtitle: fw.subtitle,
    premise: fw.premise,
    genre: fw.genre,
    template: fw.template,
    pov: fw.pov,
    tone: fw.tone,
    nextOutline: '',
    memory: fw.memory.map((slot) => ({ ...slot, id: uid(), updatedAt: now })),
    atlas: { places: [], characters: fw.characters.map((slot) => ({ ...slot, id: uid() })) },
    chapters: [],
    skills: [],
    settings: {
      ...DEFAULT_META.settings,
      targetWords: fw.targetWords,
      wordsPerChapter: fw.wordsPerChapter,
    },
    updatedAt: now,
  }

  for (const chapter of fw.chapters) {
    const cid = uid()
    await writeJson(path.join(chaptersDir, `${cid}.json`), {
      id: cid,
      title: chapter.title,
      volume: chapter.volume,
      content: '',
      updatedAt: now,
    })
    meta.chapters.push({
      id: cid,
      title: chapter.title,
      volume: chapter.volume,
      words: 0,
      createdAt: now,
      updatedAt: now,
    })
  }

  await writeJson(metaFileOf(id), meta)
  return { id, meta, summary: summaryFromMeta(id, meta) }
}

export async function activateProject(id: string) {
  const ws = await ensureWorkspace()
  if (!ws.projects.some((p) => p.id === id)) throw new Error('书架上没有这部小说')
  ws.activeId = id
  await writeWorkspaceFile(ws)
  activeIdCache = id
  const meta = await readMeta()
  return { activeId: id, meta, projects: ws.projects }
}

export async function deleteProject(id: string) {
  const ws = await ensureWorkspace()
  if (ws.projects.length <= 1) throw new Error('至少保留一部小说')
  ws.projects = ws.projects.filter((p) => p.id !== id)
  await fs.rm(projectDir(id), { recursive: true, force: true })
  if (ws.activeId === id) ws.activeId = ws.projects[0].id
  await writeWorkspaceFile(ws)
  activeIdCache = ws.activeId
  return { activeId: ws.activeId, projects: ws.projects, meta: await readMeta() }
}

/* ------------------------------------------------------------------ */
/* 当前书的读写                                                        */
/* ------------------------------------------------------------------ */

export async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true })
  await activePaths()
}

export async function readMeta(): Promise<ProjectMeta> {
  const { id } = await activePaths()
  const meta = await readMetaFile(id)
  return meta ?? { ...DEFAULT_META }
}

export async function writeMeta(meta: ProjectMeta): Promise<ProjectMeta> {
  const { id, metaFile, dir } = await activePaths()
  const next = { ...meta, updatedAt: Date.now() }
  await writeJson(metaFile, next)
  await syncSummary(id, next)
  await syncSkillFiles(dir, next.skills ?? [])
  return next
}

/** 文件名里不能出现的字符换成下划线，并保证不撞车 */
function safeFile(name: string, used: Set<string>): string {
  const base = (name || 'skill')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40) || 'skill'
  let file = `${base}.md`
  let i = 2
  while (used.has(file)) {
    file = `${base}-${i}.md`
    i += 1
  }
  used.add(file)
  return file
}

/**
 * 每个 Skill 落成一份真文件，放在 <项目>/skills/ 里。
 * 这样作者能在资源管理器里直接找到、改、拷走，而不是只存在于某个 json 字段。
 */
async function syncSkillFiles(projectDirPath: string, skills: ProjectMeta['skills']) {
  const dir = path.join(projectDirPath, 'skills')
  try {
    await fs.mkdir(dir, { recursive: true })
    const used = new Set<string>()
    const keep = new Set<string>()
    for (const s of skills) {
      const file = safeFile(s.name, used)
      keep.add(file)
      const body = [
        '---',
        `name: ${s.name}`,
        `description: ${(s.description || '').replace(/\n/g, ' ')}`,
        `source: ${s.source}`,
        `enabled: ${s.enabled ? 'true' : 'false'}`,
        `createdAt: ${new Date(s.createdAt || Date.now()).toISOString()}`,
        `id: ${s.id}`,
        '---',
        '',
        s.content || '',
        '',
      ].join('\n')
      await fs.writeFile(path.join(dir, file), body, 'utf8')
    }
    // 删掉已经不存在的 skill 的旧文件
    for (const f of await fs.readdir(dir)) {
      if (f.endsWith('.md') && !keep.has(f)) await fs.rm(path.join(dir, f), { force: true })
    }
  } catch {
    /* 写不了文件也不影响主流程 */
  }
}

/** 给界面用：skill 目录与每个文件的真实路径（顺手把文件补齐） */
export async function skillPaths() {
  const { id, dir } = await activePaths()
  const meta = await readMeta()
  const skillsDir = path.join(dir, 'skills')
  await syncSkillFiles(dir, meta.skills ?? [])
  const used = new Set<string>()
  const files = (meta.skills ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    path: path.join(skillsDir, safeFile(s.name, used)),
  }))
  return { projectId: id, dir: skillsDir, files }
}

const chapterFile = (chaptersDir: string, id: string) => path.join(chaptersDir, `${id}.json`)

export async function readChapter(id: string): Promise<{ id: string; title: string; content: string }> {
  const { chaptersDir } = await activePaths()
  const parsed = await readJson<{ title?: string; content?: string }>(chapterFile(chaptersDir, id))
  if (parsed) return { id, title: parsed.title ?? '', content: parsed.content ?? '' }
  const meta = await readMeta()
  const found = meta.chapters.find((c) => c.id === id)
  return { id, title: found?.title ?? '未命名', content: '' }
}

export async function writeChapter(id: string, patch: { title?: string; content?: string }) {
  const { chaptersDir } = await activePaths()
  const current = await readChapter(id)
  const meta = await readMeta()
  const existing = meta.chapters.find((c) => c.id === id)
  const next = {
    id,
    title: patch.title ?? current.title,
    volume: existing?.volume,
    content: patch.content ?? current.content,
    updatedAt: Date.now(),
  }
  await writeJson(chapterFile(chaptersDir, id), next)

  const row: ChapterMeta = {
    id,
    title: next.title,
    volume: next.volume,
    words: countWords(next.content),
    createdAt: existing?.createdAt ?? next.updatedAt,
    updatedAt: next.updatedAt,
  }
  const idx = meta.chapters.findIndex((c) => c.id === id)
  if (idx >= 0) meta.chapters[idx] = row
  else meta.chapters.push(row)
  await writeMeta(meta)
  return row
}

export async function createChapter(title: string, afterId?: string, volume?: string) {
  const { chaptersDir } = await activePaths()
  const meta = await readMeta()
  const id = uid()
  const now = Date.now()
  const fallbackVolume = volume ?? meta.chapters[meta.chapters.length - 1]?.volume
  await writeJson(chapterFile(chaptersDir, id), { id, title, volume: fallbackVolume, content: '', updatedAt: now })
  const row: ChapterMeta = { id, title, volume: fallbackVolume, words: 0, createdAt: now, updatedAt: now }
  const at = afterId ? meta.chapters.findIndex((c) => c.id === afterId) : -1
  if (at >= 0) meta.chapters.splice(at + 1, 0, row)
  else meta.chapters.push(row)
  await writeMeta(meta)
  return row
}

export async function deleteChapter(id: string) {
  const { chaptersDir } = await activePaths()
  const meta = await readMeta()
  meta.chapters = meta.chapters.filter((c) => c.id !== id)
  await writeMeta(meta)
  await fs.rm(chapterFile(chaptersDir, id), { force: true })
  return meta.chapters
}

export async function moveChapter(id: string, dir: 'up' | 'down') {
  const meta = await readMeta()
  const i = meta.chapters.findIndex((c) => c.id === id)
  const j = dir === 'up' ? i - 1 : i + 1
  if (i < 0 || j < 0 || j >= meta.chapters.length) return meta.chapters
  const [row] = meta.chapters.splice(i, 1)
  meta.chapters.splice(j, 0, row)
  await writeMeta(meta)
  return meta.chapters
}

/* ------------------------------------------------------------------ */
/* 导出到 正文/                                                        */
/* ------------------------------------------------------------------ */

export function resolveTextDir(textDir?: string) {
  const rel = (textDir || DEFAULT_TEXT_DIR).trim() || DEFAULT_TEXT_DIR
  const abs = path.isAbsolute(rel) ? rel : path.resolve(ROOT, rel)
  return abs
}

export function safeName(input: string, fallback = '未命名') {
  const cleaned = (input || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.slice(0, 60) || fallback
}

/** 把章节正文写成可读的 Markdown 文件，落到 正文/ 目录 */
export async function exportChapter(id: string, textDir?: string) {
  const meta = await readMeta()
  const index = meta.chapters.findIndex((c) => c.id === id)
  const chapter = await readChapter(id)
  const dir = resolveTextDir(textDir || meta.settings.textDir)
  await fs.mkdir(dir, { recursive: true })

  const prefix = String(Math.max(index, 0) + 1).padStart(3, '0')
  const title = safeName(chapter.title, `第${index + 1}章`)
  const fileName = `${prefix}_${title}.md`
  const filePath = path.join(dir, fileName)

  // 清理同序号的历史文件（章节改名后不留孤本），只处理 001_ 这种命名
  try {
    const existing = await fs.readdir(dir)
    for (const f of existing) {
      if (f !== fileName && f.startsWith(`${prefix}_`) && f.endsWith('.md')) {
        await fs.rm(path.join(dir, f), { force: true })
      }
    }
  } catch {
    /* 目录刚创建，忽略 */
  }

  const body = (chapter.content || '')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+$/g, '').trim())
    .filter(Boolean)
    .join('\n\n')

  const doc = `# ${chapter.title || title}\n\n${body}\n`
  await fs.writeFile(filePath, doc, 'utf8')
  return {
    file: fileName,
    path: filePath,
    dir,
    words: countWords(body),
    chars: body.replace(/\s/g, '').length,
  }
}

export async function exportAll(textDir?: string) {
  const meta = await readMeta()
  const results = []
  for (const c of meta.chapters) results.push(await exportChapter(c.id, textDir))
  return results
}
