import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { CHAPTERS_DIR, DATA_DIR, DEFAULT_TEXT_DIR, META_FILE, ROOT } from './paths.js'
import { DEFAULT_META, type ChapterMeta, type ProjectMeta } from './types.js'

export const uid = () => crypto.randomBytes(6).toString('hex')

export async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true })
  await fs.mkdir(CHAPTERS_DIR, { recursive: true })
}

export function countWords(text: string): number {
  if (!text) return 0
  const cjk = text.match(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g)?.length ?? 0
  const latin = text.replace(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9]+/g)?.length ?? 0
  return cjk + latin
}

export async function readMeta(): Promise<ProjectMeta> {
  await ensureDirs()
  try {
    // 允许手改过的 project.json 带 UTF-8 BOM（记事本 / PowerShell 常见）
    const raw = (await fs.readFile(META_FILE, 'utf8')).replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw) as Partial<ProjectMeta>
    return {
      ...DEFAULT_META,
      ...parsed,
      memory: parsed.memory ?? [],
      atlas: { places: parsed.atlas?.places ?? [], characters: parsed.atlas?.characters ?? [] },
      chapters: parsed.chapters ?? [],
      skills: parsed.skills ?? [],
      settings: { ...DEFAULT_META.settings, ...(parsed.settings ?? {}) },
    }
  } catch {
    return { ...DEFAULT_META }
  }
}

export async function writeMeta(meta: ProjectMeta): Promise<ProjectMeta> {
  await ensureDirs()
  const next = { ...meta, updatedAt: Date.now() }
  await fs.writeFile(META_FILE, JSON.stringify(next, null, 2), 'utf8')
  return next
}

const chapterFile = (id: string) => path.join(CHAPTERS_DIR, `${id}.json`)

export async function readChapter(id: string): Promise<{ id: string; title: string; content: string }> {
  try {
    const raw = (await fs.readFile(chapterFile(id), 'utf8')).replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw)
    return { id, title: parsed.title ?? '', content: parsed.content ?? '' }
  } catch {
    const meta = await readMeta()
    const found = meta.chapters.find((c) => c.id === id)
    return { id, title: found?.title ?? '未命名', content: '' }
  }
}

export async function writeChapter(id: string, patch: { title?: string; content?: string }) {
  const current = await readChapter(id)
  const next = {
    id,
    title: patch.title ?? current.title,
    content: patch.content ?? current.content,
    updatedAt: Date.now(),
  }
  await ensureDirs()
  await fs.writeFile(chapterFile(id), JSON.stringify(next, null, 2), 'utf8')

  const meta = await readMeta()
  const idx = meta.chapters.findIndex((c) => c.id === id)
  const row: ChapterMeta = {
    id,
    title: next.title,
    words: countWords(next.content),
    createdAt: idx >= 0 ? meta.chapters[idx].createdAt : next.updatedAt,
    updatedAt: next.updatedAt,
  }
  if (idx >= 0) meta.chapters[idx] = row
  else meta.chapters.push(row)
  await writeMeta(meta)
  return row
}

export async function createChapter(title: string, afterId?: string) {
  const meta = await readMeta()
  const id = uid()
  const now = Date.now()
  await ensureDirs()
  await fs.writeFile(chapterFile(id), JSON.stringify({ id, title, content: '', updatedAt: now }, null, 2), 'utf8')
  const row: ChapterMeta = { id, title, words: 0, createdAt: now, updatedAt: now }
  const at = afterId ? meta.chapters.findIndex((c) => c.id === afterId) : -1
  if (at >= 0) meta.chapters.splice(at + 1, 0, row)
  else meta.chapters.push(row)
  await writeMeta(meta)
  return row
}

export async function deleteChapter(id: string) {
  const meta = await readMeta()
  meta.chapters = meta.chapters.filter((c) => c.id !== id)
  await writeMeta(meta)
  await fs.rm(chapterFile(id), { force: true })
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
