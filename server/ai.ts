import type { Express, Request, Response } from 'express'
import { activeProxy } from './net.js'

const envKey = () => process.env.INKWELL_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || ''

/**
 * 连接层失败的原因翻译成人话。
 * 国内最常见的坑是「系统里配了代理但 Clash 没开」——
 * Node 的 fetch 走全局 dispatcher，代理一死，所有模型请求都连不上，
 * 界面上如果只说「failed to fetch」就等于什么都没说。
 */
function connectErrorText(err: Error, host: string): string {
  const msg = (err as any)?.cause?.message || err.message || ''
  const code = (err as any)?.cause?.code || (err as any).code || ''
  const proxy = activeProxy()
  const deadProxy = proxy && /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|UND_ERR_CONNECT|socket hang up/i.test(`${code} ${msg}`)
  if (deadProxy) {
    return `连不上 ${host}：本机代理 ${proxy} 没有响应（多半是 Clash / V2Ray 没开）。开起代理，或把代理关掉改用直连，再重启墨隐。`
  }
  if (/ENOTFOUND/i.test(code) || /getaddrinfo/i.test(msg)) {
    return `连不上 ${host}：域名解析失败，检查网络或代理。`
  }
  if (/ECONNREFUSED/i.test(code)) {
    return `连不上 ${host}：目标地址拒绝连接，检查 Base URL 与端口。`
  }
  return `连不上 ${host}：${msg || '网络请求失败'}`
}

export function normalizeBase(raw?: string): string {
  let base = (raw || '').trim().replace(/\/+$/, '')
  if (!base) base = 'https://api.deepseek.com/v1'
  if (base.endsWith('/chat/completions')) base = base.slice(0, -'/chat/completions'.length)
  if (!/^https?:\/\//i.test(base)) base = `http://${base}`
  return base
}

interface ChatBody {
  baseUrl?: string
  apiKey?: string
  model?: string
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[]
  temperature?: number
  maxTokens?: number
  stream?: boolean
  json?: boolean
}

function upstreamError(status: number, text: string) {
  let detail = text
  try {
    const parsed = JSON.parse(text)
    detail = parsed?.error?.message || parsed?.message || text
  } catch {
    /* 原文即详情 */
  }
  return { status, message: String(detail).slice(0, 600) }
}

export function registerAiRoutes(app: Express) {
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const body = req.body as ChatBody
    const base = normalizeBase(body.baseUrl)
    const key = (body.apiKey || '').trim() || envKey()
    const model = (body.model || 'deepseek-chat').trim()

    if (!key) {
      res.status(400).json({ error: '缺少 API Key：请在右上角「设置」里填入，或配置环境变量 INKWELL_API_KEY。' })
      return
    }

    const payload: Record<string, unknown> = {
      model,
      messages: body.messages,
      temperature: typeof body.temperature === 'number' ? body.temperature : 0.85,
      stream: !!body.stream,
    }
    if (body.maxTokens) payload.max_tokens = body.maxTokens
    if (body.json) payload.response_format = { type: 'json_object' }

    const controller = new AbortController()
    // 注意：要用 res 的 close（客户端断开），req 的 close 在请求体读完就会触发
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    let upstream: globalThis.Response
    try {
      upstream = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
    } catch (err) {
      const host = new URL(`${base}/chat/completions`).host
      const text = connectErrorText(err as Error, host)
      console.warn(`[ai] ${text}`)
      res.status(502).json({ error: text })
      return
    }

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '')
      const { status, message } = upstreamError(upstream.status, text)
      // 中转站最常见的坑：模型名不在它的清单里，直接 404
      const hint =
        status === 429
          ? '（限流或额度用完了：等一会儿，或换一个模型／换一把 Key）'
          : status === 402 || /insufficient|balance|quota|额度/i.test(message)
            ? '（账户余额或额度不够了）'
            : status === 404 || /model[^\n]{0,40}(not found|not exist|invalid|不存在)/i.test(message)
              ? '（多半是模型名不对：设置 → 模型接入 点「拉取」，从列表里选一个）'
              : ''
      res.status(status === 401 ? 401 : 502).json({ error: `模型服务返回 ${status}：${message}${hint}` })
      return
    }

    // ---- 非流式：一次性返回全文 ----
    if (!body.stream) {
      try {
        const data = (await upstream.json()) as any
        const text = data?.choices?.[0]?.message?.content ?? ''
        res.json({ text, usage: data?.usage ?? null, model: data?.model ?? model })
      } catch (err) {
        res.status(502).json({ error: `解析模型响应失败：${(err as Error).message}` })
      }
      return
    }

    // ---- 流式：把上游 SSE 拆成 delta 事件转发 ----
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.write(': open\n\n')

    /**
     * 有些中转站无视 stream:true，直接回一整段 JSON。
     * 以前这里会一直等 SSE，等到 0 个 delta，界面就「点了没反应」。
     * 先看类型，不是事件流就整段读回来，当成一次 delta 发出去。
     */
    const ctype = (upstream.headers.get('content-type') || '').toLowerCase()
    if (!ctype.includes('text/event-stream')) {
      let full = ''
      try {
        const text = await upstream.text()
        const data = JSON.parse(text)
        full = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? ''
      } catch {
        full = ''
      }
      if (full) {
        res.write(`data: ${JSON.stringify({ delta: full })}\n\n`)
        res.write(`data: ${JSON.stringify({ done: true, text: full, mode: 'non-stream' })}\n\n`)
        res.end()
        return
      }
      res.write(`data: ${JSON.stringify({ error: '这个网关不支持流式，也没有返回正文内容' })}\n\n`)
      res.end()
      return
    }

    const reader = upstream.body?.getReader()
    if (!reader) {
      res.write(`data: ${JSON.stringify({ error: '模型服务没有返回流式内容' })}\n\n`)
      res.end()
      return
    }

    const decoder = new TextDecoder()
    let buffer = ''
    let full = ''
    let reasoning = ''
    let events = 0

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data:')) continue
          const data = trimmed.slice(5).trim()
          if (!data || data === '[DONE]') continue
          try {
            const json = JSON.parse(data)
            const choice = json?.choices?.[0]
            const delta = choice?.delta?.content ?? choice?.message?.content
            const think = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning
            if (typeof think === 'string') reasoning += think
            if (typeof delta === 'string' && delta.length > 0) {
              full += delta
              events += 1
              res.write(`data: ${JSON.stringify({ delta })}\n\n`)
            }
          } catch {
            /* 忽略心跳与半包 */
          }
        }
      }

      if (!full) {
        // 思维链模型：正文空、只有推理过程；直接把推理塞进正文等于写一堆废话
        const msg = reasoning
          ? '这个模型只返回了「思维链」（reasoning_content），正文是空的。换一个非思考型模型（不带 reasoner / thinking 后缀的那种）。'
          : '模型连上了，但没有返回任何正文（空回复：额度用完、内容被拒、或 max_tokens 太小都可能）。'
        console.warn(`[ai] ${msg} model=${model} deltas=${events} reasoning=${reasoning.length}`)
        res.write(`data: ${JSON.stringify({ error: msg })}\n\n`)
        res.end()
        return
      }

      res.write(`data: ${JSON.stringify({ done: true, text: full, deltas: events })}\n\n`)
      res.end()
    } catch (err) {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: `流式读取中断：${(err as Error).message}` })}\n\n`)
        res.end()
      }
    }
  })

  app.post('/api/ai/ping', async (req: Request, res: Response) => {
    const { baseUrl, apiKey, model } = req.body as ChatBody
    const base = normalizeBase(baseUrl)
    const key = (apiKey || '').trim() || envKey()
    if (!key) {
      res.status(400).json({ ok: false, error: '缺少 API Key' })
      return
    }
    const started = Date.now()
    try {
      const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } })
      if (r.ok) {
        const data = (await r.json()) as any
        const models = Array.isArray(data?.data) ? data.data.map((m: any) => m.id) : []
        res.json({ ok: true, latency: Date.now() - started, models, model })
        return
      }
    } catch {
      /* 有些网关不支持 /models，退化为一次极小的对话 */
    }
    try {
      const r = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: model || 'deepseek-chat', messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 }),
      })
      const text = await r.text()
      if (!r.ok) {
        res.status(200).json({ ok: false, error: `HTTP ${r.status}: ${text.slice(0, 200)}` })
        return
      }
      res.json({ ok: true, latency: Date.now() - started, models: [], model })
    } catch (err) {
      res.json({ ok: false, error: (err as Error).message })
    }
  })
}
