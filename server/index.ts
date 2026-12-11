import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import path from 'node:path'
import fs from 'node:fs'
import { ROOT } from './paths.js'
import {
  activateProject,
  createChapter,
  createProject,
  deleteChapter,
  deleteProject,
  ensureWorkspace,
  exportAll,
  exportChapter,
  listProjects,
  moveChapter,
  readChapter,
  readMeta,
  skillPaths,
  writeChapter,
  writeMeta,
} from './store.js'
import { previewFramework } from './framework.js'
import { registerAiRoutes } from './ai.js'
import { systemStats } from './system.js'
import { seedDemo } from './demo.js'
import { buildDocx, buildEpub, searchAll } from './export.js'
import { fetchSkill } from './skills.js'
import { activeProxy, setupProxy } from './net.js'

const app = express()
const PORT = Number(process.env.PORT || process.env.INKWELL_PORT || 8788)

// 国内机器上 GitHub / 部分网关要走本机代理，先接管 fetch 的出网路径
await setupProxy()

// 首次启动：把旧版单项目数据搬进 data/projects/，并确保书架里有书
await ensureWorkspace()

app.use(cors())
app.use(express.json({ limit: '8mb' }))

/* ---------------- 书架：多本小说 ---------------- */
app.get('/api/projects', async (_req, res) => {
  try {
    const ws = await listProjects()
    res.json(ws)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

app.post('/api/projects', async (req, res) => {
  try {
    const result = await createProject(req.body ?? {})
    res.json(result)
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

// 只预览框架，不落盘：向导最后一步用它画目录树
app.post('/api/projects/preview', (req, res) => {
  try {
    res.json(previewFramework(req.body ?? {}))
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

app.post('/api/projects/:id/activate', async (req, res) => {
  try {
    res.json(await activateProject(req.params.id))
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

app.delete('/api/projects/:id', async (req, res) => {
  try {
    res.json(await deleteProject(req.params.id))
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

/* ---------------- 当前书 ---------------- */
app.get('/api/project', async (_req, res) => {
  const meta = await readMeta()
  const ws = await listProjects()
  res.json({ meta, root: ROOT, activeId: ws.activeId, projects: ws.projects })
})

app.put('/api/project', async (req, res) => {
  const current = await readMeta()
  const patch = req.body ?? {}
  const next = await writeMeta({
    ...current,
    ...patch,
    chapters: current.chapters,
    settings: { ...current.settings, ...(patch.settings ?? {}) },
    atlas: { ...current.atlas, ...(patch.atlas ?? {}) },
    memory: patch.memory ?? current.memory,
    skills: patch.skills ?? current.skills,
  })
  res.json(next)
})

/* ---------------- 章节 ---------------- */
app.get('/api/chapters/:id', async (req, res) => {
  res.json(await readChapter(req.params.id))
})

app.put('/api/chapters/:id', async (req, res) => {
  const row = await writeChapter(req.params.id, req.body ?? {})
  res.json(row)
})

app.post('/api/chapters', async (req, res) => {
  const { title = '新章节', afterId, volume } = req.body ?? {}
  res.json(await createChapter(title, afterId, volume))
})

app.delete('/api/chapters/:id', async (req, res) => {
  res.json({ chapters: await deleteChapter(req.params.id) })
})

app.post('/api/chapters/:id/move', async (req, res) => {
  res.json({ chapters: await moveChapter(req.params.id, req.body?.dir === 'up' ? 'up' : 'down') })
})

/* ---------------- 落盘到 正文/ ---------------- */
app.post('/api/chapters/:id/export', async (req, res) => {
  const meta = await readMeta()
  const chapter = await readChapter(req.params.id)
  await writeChapter(req.params.id, { title: chapter.title, content: chapter.content })
  const result = await exportChapter(req.params.id, req.body?.textDir || meta.settings.textDir)
  res.json(result)
})

app.post('/api/export-all', async (req, res) => {
  const meta = await readMeta()
  const results = await exportAll(req.body?.textDir || meta.settings.textDir)
  res.json({ results, count: results.length })
})

/* ---------------- 导出与检索 ---------------- */
app.post('/api/export/docx', async (req, res) => {
  try {
    res.json(await buildDocx(req.body?.onlyId))
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

app.post('/api/export/epub', async (_req, res) => {
  try {
    res.json(await buildEpub())
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

app.get('/api/search', async (req, res) => {
  try {
    res.json({ hits: await searchAll(String(req.query.q ?? '')) })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

/* ---------------- 技能 ---------------- */
app.post('/api/skills/import', async (req, res) => {
  try {
    const url = String(req.body?.url ?? '')
    const skill = await fetchSkill(url)
    res.json(skill)
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

/* ---------------- Skill 文件位置 ---------------- */
app.get('/api/skills/paths', async (_req, res) => {
  try {
    res.json(await skillPaths())
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

/* ---------------- 在文件管理器里定位 ---------------- */
app.post('/api/reveal', async (req, res) => {
  try {
    const target = String(req.body?.path ?? '')
    if (!target) {
      res.status(400).json({ error: '没有给出路径' })
      return
    }
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: `文件不在了：${target}` })
      return
    }
    const { spawn } = await import('node:child_process')
    if (process.platform === 'win32') {
      // explorer 打开成功也返回 1，别当失败
      spawn('explorer.exe', [`/select,${target}`], { detached: true, stdio: 'ignore' }).unref()
    } else if (process.platform === 'darwin') {
      spawn('open', ['-R', target], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn('xdg-open', [path.dirname(target)], { detached: true, stdio: 'ignore' }).unref()
    }
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

/* ---------------- 系统 ---------------- */
app.get('/api/system', async (_req, res) => {
  try {
    res.json(await systemStats())
  } catch {
    res.json({ cpu: { usage: 0, cores: 1, model: 'CPU' }, mem: { usage: 0, used: 0, total: 1 }, gpu: { available: false } })
  }
})

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'inkwell', version: '1.0.0' }))

/** 出网方式：给设置页显示「已走本机代理」用 */
app.get('/api/net', (_req, res) => res.json({ proxy: activeProxy() }))

/** 载入示例项目：让第一次打开的人立刻看到成品长什么样 */
app.post('/api/demo', async (_req, res) => {
  try {
    const meta = await seedDemo()
    res.json({ meta })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

registerAiRoutes(app)

/* ---------------- 生产环境托管前端 ---------------- */
const dist = path.join(ROOT, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  墨隐 Inkwell · 服务已启动  http://127.0.0.1:${PORT}\n`)
})

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  端口 ${PORT} 已被占用。换一个端口再启动：\n    PORT=8899 npm start\n`)
    process.exit(1)
  }
  throw err
})
