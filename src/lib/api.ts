import type {
  ChapterMeta,
  FrameworkInput,
  FrameworkPreview,
  ModelConfig,
  ProjectMeta,
  ProjectSummary,
} from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { error: text }
  }
  if (!res.ok) throw new Error(data?.error || `请求失败（${res.status}）`)
  return data as T
}

export const api = {
  project: () =>
    request<{ meta: ProjectMeta; root: string; activeId: string; projects: ProjectSummary[] }>('/api/project'),
  saveProject: (patch: Partial<ProjectMeta>) =>
    request<ProjectMeta>('/api/project', { method: 'PUT', body: JSON.stringify(patch) }),

  /* 书架：多本小说 */
  projects: () => request<{ activeId: string; projects: ProjectSummary[] }>('/api/projects'),
  createProject: (input: FrameworkInput) =>
    request<{ id: string; meta: ProjectMeta; activeId: string; projects: ProjectSummary[] }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  previewProject: (input: FrameworkInput) =>
    request<FrameworkPreview>('/api/projects/preview', { method: 'POST', body: JSON.stringify(input) }),
  activateProject: (id: string) =>
    request<{ activeId: string; meta: ProjectMeta; projects: ProjectSummary[] }>(`/api/projects/${id}/activate`, {
      method: 'POST',
      body: '{}',
    }),
  deleteProject: (id: string) =>
    request<{ activeId: string; meta: ProjectMeta; projects: ProjectSummary[] }>(`/api/projects/${id}`, {
      method: 'DELETE',
    }),

  chapter: (id: string) => request<{ id: string; title: string; content: string }>(`/api/chapters/${id}`),
  saveChapter: (id: string, patch: { title?: string; content?: string }) =>
    request<ChapterMeta>(`/api/chapters/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
  createChapter: (title: string, afterId?: string, volume?: string) =>
    request<ChapterMeta>('/api/chapters', { method: 'POST', body: JSON.stringify({ title, afterId, volume }) }),
  deleteChapter: (id: string) =>
    request<{ chapters: ChapterMeta[] }>(`/api/chapters/${id}`, { method: 'DELETE' }),
  moveChapter: (id: string, dir: 'up' | 'down') =>
    request<{ chapters: ChapterMeta[] }>(`/api/chapters/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ dir }),
    }),

  exportChapter: (id: string, textDir: string) =>
    request<{ file: string; path: string; dir: string; words: number; chars: number }>(
      `/api/chapters/${id}/export`,
      { method: 'POST', body: JSON.stringify({ textDir }) },
    ),
  exportAll: (textDir: string) =>
    request<{ count: number; results: { file: string }[] }>('/api/export-all', {
      method: 'POST',
      body: JSON.stringify({ textDir }),
    }),

  system: () =>
    request<{
      cpu: { usage: number; cores: number; model: string }
      mem: { usage: number; used: number; total: number }
      gpu: { available: boolean; name?: string; util?: number; memUsed?: number; memTotal?: number; temp?: number }
      uptime: number
    }>('/api/system'),

  ping: (cfg: ModelConfig) =>
    request<{
      ok: boolean
      latency?: number
      models?: string[]
      error?: string
      listOk?: boolean
      listError?: string
      chatOk?: boolean
      sample?: string
    }>('/api/ai/ping', {
      method: 'POST',
      body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model }),
    }),

  demo: () => request<{ meta: ProjectMeta }>('/api/demo', { method: 'POST', body: '{}' }),

  exportDocx: (onlyId?: string) =>
    request<{ file: string; path: string; chapters: number; words: number }>('/api/export/docx', {
      method: 'POST',
      body: JSON.stringify({ onlyId }),
    }),
  exportEpub: () =>
    request<{ file: string; path: string; chapters: number; words: number }>('/api/export/epub', {
      method: 'POST',
      body: '{}',
    }),
  search: (q: string) =>
    request<{ hits: { chapterId: string; title: string; index: number; snippet: string }[] }>(
      `/api/search?q=${encodeURIComponent(q)}`,
    ),

  importSkill: (url: string) =>
    request<{ name: string; description: string; content: string; url: string }>('/api/skills/import', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  net: () => request<{ proxy: string | null }>('/api/net'),

  /** 在系统文件管理器里定位到某个文件 */
  reveal: (path: string) =>
    request<{ ok: boolean }>('/api/reveal', { method: 'POST', body: JSON.stringify({ path }) }),

  /** Skill 落在磁盘上的真实位置 */
  skillPaths: () =>
    request<{ projectId: string; dir: string; files: { id: string; name: string; path: string }[] }>(
      '/api/skills/paths',
    ),

  /** 智能选模型：并发快速测一遍，按延迟+质量打分，自动推荐最优 */
  benchmark: (cfg: ModelConfig, models: string[]) =>
    request<{
      ok: boolean
      error?: string
      recommended: string | null
      results: {
        model: string
        ok: boolean
        ms: number
        score: number
        quality: number
        sample: string
        error?: string
      }[]
    }>('/api/ai/benchmark', {
      method: 'POST',
      body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, models }),
    }),

  /** 把续写/体检/提炼各自真正用到的请求形态各打一遍 */
  selfcheck: (cfg: ModelConfig) =>
    request<{
      ok: boolean
      error?: string
      model?: string
      checks: { key: string; label: string; ok: boolean; detail: string; ms: number }[]
    }>('/api/ai/selfcheck', {
      method: 'POST',
      body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model }),
    }),
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** 一次性取回完整文本（结构化任务用） */
export async function chatOnce(
  cfg: ModelConfig,
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  const data = await request<{ text: string; error?: string }>('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      messages,
      temperature: opts.temperature ?? cfg.temperature,
      maxTokens: opts.maxTokens ?? 2048,
      json: opts.json ?? false,
      stream: false,
    }),
  })
  const text = data.text ?? ''
  // 空回复常常意味着额度用完 / 模型拒答 / maxTokens 太小，
  // 静默返回空串会让人以为「点了没反应」，所以这里直接报出来
  if (!text.trim()) throw new Error('模型返回了空内容（额度、拒答或 maxTokens 太小都可能是原因）')
  return text
}

/** 流式续写：逐字回调 */
export async function chatStream(
  cfg: ModelConfig,
  messages: ChatMessage[],
  handlers: { onDelta: (chunk: string, full: string) => void; signal?: AbortSignal },
): Promise<string> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      messages,
      temperature: cfg.temperature,
      maxTokens: cfg.maxTokens,
      stream: true,
    }),
    signal: handlers.signal,
  })

  if (!res.ok) {
    const text = await res.text()
    let msg = text
    try {
      msg = JSON.parse(text)?.error ?? text
    } catch {
      /* 原文 */
    }
    throw new Error(msg)
  }

  const reader = res.body?.getReader()
  if (!reader) throw new Error('浏览器不支持流式读取')
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const t = line.trim()
      if (!t.startsWith('data:')) continue
      const payload = t.slice(5).trim()
      if (!payload) continue
      let evt: any
      try {
        evt = JSON.parse(payload)
      } catch {
        continue // 半包或心跳，跳过
      }
      if (evt.error) throw new Error(String(evt.error))
      if (typeof evt.delta === 'string') {
        full += evt.delta
        handlers.onDelta(evt.delta, full)
      }
      // 网关可能只在最后一条事件里给全文（不支持流式的中转站）
      if (evt.done && typeof evt.text === 'string' && evt.text && !full) {
        full = evt.text
        handlers.onDelta(evt.text, full)
      }
    }
  }

  // 流里一个字都没拿到，但确实结束了：交给上层判断，别静默成功
  if (!full.trim()) {
    throw new Error('模型没有返回正文内容（可能是空回复、额度用完，或换了个只出思维链的模型）')
  }
  return full
}

/** 从模型返回里抠出 JSON（容忍 ```json 围栏与前后废话） */
export function parseLooseJson<T>(raw: string): T | null {
  if (!raw) return null
  const cleaned = raw
    .replace(/^\uFEFF/, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim()
  const tryParse = (s: string) => {
    try {
      return JSON.parse(s) as T
    } catch {
      return null
    }
  }
  const direct = tryParse(cleaned)
  if (direct) return direct
  const first = cleaned.search(/[[{]/)
  if (first < 0) return null
  const lastCurly = cleaned.lastIndexOf('}')
  const lastSquare = cleaned.lastIndexOf(']')
  const last = Math.max(lastCurly, lastSquare)
  if (last > first) {
    const sliced = cleaned.slice(first, last + 1)
    const parsed = tryParse(sliced)
    if (parsed) return parsed
  }
  return null
}
