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
      console.warn(`[ai] 连接失败 base=${base} model=${model} :: ${text}`)
      res.status(502).json({ error: text })
      return
    }

    // 有些模型的上限比 4096 小，被 400 一次就自动降档重试，别让作者去猜
    if (!upstream.ok && upstream.status === 400 && payload.max_tokens) {
      const peek = await upstream.clone().text().catch(() => '')
      if (/max_tokens|max_completion|too large|exceed/i.test(peek)) {
        const tried = [Math.max(256, Math.floor(Number(payload.max_tokens) / 4)), 1024, 512, 256]
        for (const size of [...new Set(tried)]) {
          console.warn(`[ai] max_tokens=${payload.max_tokens} 被拒，降到 ${size} 重试`)
          payload.max_tokens = size
          try {
            upstream = await fetch(`${base}/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
              body: JSON.stringify(payload),
              signal: controller.signal,
            })
          } catch (err) {
            res.status(502).json({ error: connectErrorText(err as Error, new URL(`${base}/chat/completions`).host) })
            return
          }
          if (upstream.ok) break
          const again = await upstream.clone().text().catch(() => '')
          if (!/max_tokens|max_completion|too large|exceed/i.test(again)) break
        }
      }
    }

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '')
      const { status, message } = upstreamError(upstream.status, text)
      console.warn(`[ai] 上游 ${status} base=${base} model=${model} :: ${message.slice(0, 300)}`)
      // 中转站最常见的坑：模型名不在它的清单里，直接 404
      const hint =
        status === 401 || status === 403
          ? '（Key 不对，或这把 Key 没有这个模型的权限）'
          : status === 429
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

  /**
   * 全面自检：把「续写」「体检」「提炼」各自真正用到的请求形态各打一遍。
   * 有的网关普通对话通、但流式不通，或者不支持 response_format(json)，
   * 那样就会出现「测试连接说能用，一续写就挂」。这里一次说清。
   */
  app.post('/api/ai/selfcheck', async (req: Request, res: Response) => {
    const { baseUrl, apiKey, model } = req.body as ChatBody
    const base = normalizeBase(baseUrl)
    const key = (apiKey || '').trim() || envKey()
    const useModel = (model || 'deepseek-chat').trim()
    if (!key) {
      res.json({ ok: false, error: '缺少 API Key', checks: [] })
      return
    }

    type Check = { key: string; label: string; ok: boolean; detail: string; ms: number }
    const checks: Check[] = []

    const call = async (label: string, key: string, body: Record<string, unknown>, readStream = false) => {
      const started = Date.now()
      try {
        const r = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model: useModel, messages: [{ role: 'user', content: '回一个字：好' }], max_tokens: 16, ...body }),
          signal: AbortSignal.timeout(40_000),
        })
        const text = await r.text()
        if (!r.ok) {
          const { status, message } = upstreamError(r.status, text)
          checks.push({ key, label, ok: false, detail: `${status}：${message.slice(0, 200)}`, ms: Date.now() - started })
          return
        }
        let got = ''
        if (readStream) {
          got = /content":"([^"]*)"/.exec(text)?.[1] ?? (text.includes('data:') ? '收到流' : '')
        } else {
          try {
            const j = JSON.parse(text)
            got = j?.choices?.[0]?.message?.content ?? ''
          } catch {
            got = ''
          }
        }
        checks.push({
          key,
          label,
          ok: !!got.trim(),
          detail: got.trim() ? `返回：${got.trim().slice(0, 30)}` : '接口 200，但正文为空',
          ms: Date.now() - started,
        })
      } catch (err) {
        checks.push({
          key,
          label,
          ok: false,
          detail: connectErrorText(err as Error, new URL(`${base}/chat/completions`).host),
          ms: Date.now() - started,
        })
      }
    }

    await call('普通对话（体检 · 提炼 · 词句）', 'chat', { stream: false })
    await call('流式续写', 'stream', { stream: true }, true)
    await call('JSON 结构化（体检结果 / 提炼规则）', 'json', {
      stream: false,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: '只输出 JSON：{"ok":true}' }],
    })

    const ok = checks.every((c) => c.ok)
    console.log(
      `[ai] selfcheck base=${base} model=${useModel} :: ${checks.map((c) => `${c.key}=${c.ok ? 'ok' : 'FAIL'}`).join(' ')}`,
    )
    res.json({ ok, checks, model: useModel })
  })

  app.post('/api/ai/ping', async (req: Request, res: Response) => {
    const { baseUrl, apiKey, model } = req.body as ChatBody
    const base = normalizeBase(baseUrl)
    const key = (apiKey || '').trim() || envKey()
    const useModel = (model || 'deepseek-chat').trim()
    if (!key) {
      res.status(400).json({ ok: false, error: '缺少 API Key' })
      return
    }

    const started = Date.now()
    let models: string[] = []
    let listOk = false
    let listError = ''

    // 第一步：能不能拿到模型清单。
    // 注意：很多中转站即使 Key 不对也照样返回 /models，
    // 所以「列表能拉」绝不能当成「能用」，只当参考。
    try {
      const r = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(15_000),
      })
      if (r.ok) {
        const data = (await r.json()) as any
        models = Array.isArray(data?.data) ? data.data.map((m: any) => m.id) : []
        listOk = true
      } else {
        listError = `HTTP ${r.status}`
      }
    } catch (err) {
      listError = (err as Error).message
    }

    // 第二步：真的发一次对话。这才是「能不能用」的唯一证据。
    let chatOk = false
    let chatError = ''
    let sample = ''
    try {
      const r = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: useModel,
          messages: [{ role: 'user', content: '回一个字：好' }],
          max_tokens: 16,
          temperature: 0.2,
          stream: false,
        }),
        signal: AbortSignal.timeout(30_000),
      })
      const text = await r.text()
      if (r.ok) {
        let content = ''
        try {
          const j = JSON.parse(text)
          content = j?.choices?.[0]?.message?.content ?? ''
        } catch {
          /* 非 JSON */
        }
        if (content.trim()) {
          chatOk = true
          sample = content.trim().slice(0, 40)
        } else {
          chatError = '接口返回 200，但正文是空的（额度、内容过滤或 max_tokens 太小）'
        }
      } else {
        const { status, message } = upstreamError(r.status, text)
        const hint =
          status === 401 || status === 403
            ? '（Key 不对或没有这个模型的权限）'
            : status === 404
              ? '（模型名不对，从「拉取」的清单里选一个）'
              : status === 429
                ? '（限流或额度用完）'
                : status === 400 && /max_tokens|max_completion/i.test(message)
                  ? '（max_tokens 超过这个模型的上限）'
                  : ''
        chatError = `${status}：${message}${hint}`
      }
    } catch (err) {
      chatError = connectErrorText(err as Error, new URL(`${base}/chat/completions`).host)
    }

    console.log(
      `[ai] ping base=${base} model=${useModel} list=${listOk ? models.length : listError} chat=${chatOk ? 'ok' : chatError}`,
    )

    res.json({
      ok: chatOk,
      latency: Date.now() - started,
      models,
      model: useModel,
      listOk,
      listError,
      chatOk,
      sample,
      error: chatOk ? undefined : chatError || (listOk ? '模型列表能拉到，但对话调不通' : '连不上'),
    })
  })
}
