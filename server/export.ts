import fs from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'
import { ROOT } from './paths.js'
import { countWords, readChapter, readMeta, safeName } from './store.js'
import type { ProjectMeta } from './types.js'

export interface ExportableChapter {
  title: string
  content: string
}

export const EXPORT_DIR = path.join(ROOT, '导出')

async function collect(): Promise<{ meta: ProjectMeta; chapters: ExportableChapter[] }> {
  const meta = await readMeta()
  const chapters: ExportableChapter[] = []
  for (const row of meta.chapters) {
    const ch = await readChapter(row.id)
    chapters.push({ title: ch.title || row.title, content: ch.content })
  }
  return { meta, chapters }
}

const paragraphsOf = (text: string) =>
  (text || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)

/** 生成 .docx：中文小说排版（首行缩进两字、1.5 倍行距、宋体小四） */
export async function buildDocx(onlyId?: string) {
  const { meta, chapters } = await collect()
  const list = onlyId
    ? chapters.filter((_, i) => meta.chapters[i].id === onlyId)
    : chapters
  const title = meta.title || '未命名长篇'

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 120 },
      children: [new TextRun({ text: title, bold: true, size: 44, font: '宋体' })],
    }),
  ]

  if (meta.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 360 },
        children: [new TextRun({ text: meta.subtitle, italics: true, size: 22, color: '777777', font: '宋体' })],
      }),
    )
  }

  list.forEach((ch, index) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        pageBreakBefore: index > 0,
        spacing: { before: 240, after: 240 },
        children: [new TextRun({ text: ch.title || `第${index + 1}章`, bold: true, size: 32, font: '宋体' })],
      }),
    )
    for (const p of paragraphsOf(ch.content)) {
      children.push(
        new Paragraph({
          spacing: { line: 360, after: 120 },
          indent: { firstLine: 480 },
          children: [new TextRun({ text: p, size: 24, font: '宋体' })],
        }),
      )
    }
  })

  const doc = new Document({
    creator: '墨隐 Inkwell',
    title,
    description: meta.premise,
    styles: {
      default: {
        document: { run: { font: '宋体', size: 24 } },
      },
    },
    sections: [{ properties: {}, children }],
  })

  const buffer = await Packer.toBuffer(doc)
  await fs.mkdir(EXPORT_DIR, { recursive: true })
  const file = `${safeName(title)}.docx`
  const target = path.join(EXPORT_DIR, file)
  await fs.writeFile(target, buffer)
  return { file, path: target, chapters: list.length, words: list.reduce((n, c) => n + countWords(c.content), 0) }
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN" lang="zh-CN">
<head><meta charset="utf-8"/><title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>`

/** 生成 EPUB3：可直接丢进阅读器 / 微信读书 */
export async function buildEpub() {
  const { meta, chapters } = await collect()
  const title = meta.title || '未命名长篇'
  const bookId = `urn:uuid:inkwell-${Date.now().toString(16)}`
  const zip = new JSZip()

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,
  )

  zip.file(
    'OEBPS/style.css',
    `body{font-family:"Songti SC","SimSun",serif;line-height:1.9;margin:0 1.2em;color:#1f1b16;}
h1{font-size:1.35em;text-align:center;margin:2em 0 1.2em;font-weight:600;}
p{text-indent:2em;margin:0 0 0.9em;text-align:justify;}
.cover{text-align:center;margin-top:30%;}
.cover h1{font-size:2em;}
.cover p{text-indent:0;color:#777;font-style:italic;}`,
  )

  const items: string[] = []
  const spine: string[] = []

  zip.file(
    'OEBPS/cover.xhtml',
    xhtml(
      title,
      `<div class="cover"><h1>${esc(title)}</h1><p>${esc(meta.subtitle || '')}</p></div>`,
    ),
  )
  items.push('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>')
  spine.push('<itemref idref="cover"/>')

  chapters.forEach((ch, i) => {
    const id = `chap${i + 1}`
    const name = `${id}.xhtml`
    const body = `<h1>${esc(ch.title || `第${i + 1}章`)}</h1>\n${paragraphsOf(ch.content)
      .map((p) => `<p>${esc(p)}</p>`)
      .join('\n')}`
    zip.file(`OEBPS/${name}`, xhtml(ch.title || `第${i + 1}章`, body))
    items.push(`<item id="${id}" href="${name}" media-type="application/xhtml+xml"/>`)
    spine.push(`<itemref idref="${id}"/>`)
  })

  const nav = `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc" id="toc">
<h1>目录</h1><ol>
${chapters.map((ch, i) => `<li><a href="chap${i + 1}.xhtml">${esc(ch.title || `第${i + 1}章`)}</a></li>`).join('\n')}
</ol></nav>`

  zip.file(
    'OEBPS/nav.xhtml',
    xhtml('目录', nav),
  )

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="zh-CN">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${bookId}</dc:identifier>
    <dc:title>${esc(title)}</dc:title>
    <dc:creator>墨隐 Inkwell</dc:creator>
    <dc:language>zh-CN</dc:language>
    <dc:description>${esc(meta.premise || '')}</dc:description>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
    ${items.join('\n    ')}
  </manifest>
  <spine>
    ${spine.join('\n    ')}
  </spine>
</package>`,
  )

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  await fs.mkdir(EXPORT_DIR, { recursive: true })
  const file = `${safeName(title)}.epub`
  const target = path.join(EXPORT_DIR, file)
  await fs.writeFile(target, buffer)
  return { file, path: target, chapters: chapters.length, words: chapters.reduce((n, c) => n + countWords(c.content), 0) }
}

/** 全文检索：跨章找词，返回命中上下文 */
export async function searchAll(query: string) {
  const q = query.trim()
  if (!q) return []
  const { meta, chapters } = await collect()
  const hits: { chapterId: string; title: string; index: number; snippet: string }[] = []
  chapters.forEach((ch, i) => {
    const text = ch.content
    let from = 0
    let count = 0
    while (count < 5) {
      const at = text.indexOf(q, from)
      if (at < 0) break
      const start = Math.max(0, at - 30)
      const end = Math.min(text.length, at + q.length + 40)
      hits.push({
        chapterId: meta.chapters[i].id,
        title: ch.title || meta.chapters[i].title,
        index: i,
        snippet: `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\n+/g, ' ')}${end < text.length ? '…' : ''}`,
      })
      from = at + q.length
      count++
    }
  })
  return hits.slice(0, 60)
}
