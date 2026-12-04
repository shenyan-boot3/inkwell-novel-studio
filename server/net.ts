import { execSync } from 'node:child_process'

/**
 * 出网代理自动接管。
 *
 * 国内机器上 GitHub / 部分模型网关基本都要走本机代理（Clash、V2Ray 之类）。
 * Node 的 fetch 默认既不读系统代理，也不读 HTTP_PROXY 环境变量（要 Node 启动时
 * 带 --use-env-proxy 才读），所以这里自己找一遍代理，找到就把全局 dispatcher 换掉。
 * 本机地址（127.0.0.1 / localhost，比如本地 mock 模型、Ollama）一律直连。
 */

let proxyUrl: string | null = null
let ready = false

function clean(raw: string): string {
  let v = raw.trim()
  if (!v) return ''
  if (!/^[a-z0-9+.-]+:\/\//i.test(v)) v = `http://${v}`
  return v.replace(/\/+$/, '')
}

function fromEnv(): string {
  return (
    clean(process.env.HTTPS_PROXY || '') ||
    clean(process.env.https_proxy || '') ||
    clean(process.env.HTTP_PROXY || '') ||
    clean(process.env.http_proxy || '') ||
    clean(process.env.ALL_PROXY || '') ||
    clean(process.env.all_proxy || '')
  )
}

function fromWindows(): string {
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
    const enabled = execSync(`reg query "${key}" /v ProxyEnable`, { encoding: 'utf8', windowsHide: true })
    if (!/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabled)) return ''
    const server = execSync(`reg query "${key}" /v ProxyServer`, { encoding: 'utf8', windowsHide: true })
    const m = server.match(/ProxyServer\s+REG_SZ\s+(\S+)/i)
    if (!m) return ''
    // 形如 "http=127.0.0.1:7890;https=127.0.0.1:7890" 时取 https 那一段
    const raw = m[1].trim()
    if (raw.includes('=')) {
      const map = Object.fromEntries(
        raw
          .split(';')
          .map((p) => p.split('='))
          .filter((p) => p.length === 2),
      )
      return clean(map.https || map.http || Object.values(map)[0] || '')
    }
    return clean(raw)
  } catch {
    return ''
  }
}

function fromMac(): string {
  try {
    const out = execSync('scutil --proxy', { encoding: 'utf8' })
    const host = out.match(/HTTPSProxy\s*:\s*(\S+)/)?.[1]
    const port = out.match(/HTTPSPort\s*:\s*(\d+)/)?.[1]
    if (host && port) return clean(`${host}:${port}`)
    const h2 = out.match(/HTTPProxy\s*:\s*(\S+)/)?.[1]
    const p2 = out.match(/HTTPPort\s*:\s*(\d+)/)?.[1]
    if (h2 && p2) return clean(`${h2}:${p2}`)
  } catch {
    /* 没有就算了 */
  }
  return ''
}

function bypassList(): string[] {
  const raw = process.env.NO_PROXY || process.env.no_proxy || ''
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/^\*?\./, ''))
    .filter(Boolean)
}

function isLocalHost(host: string): boolean {
  return (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.localhost') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  )
}

export function detectProxy(): string {
  return fromEnv() || (process.platform === 'win32' ? fromWindows() : process.platform === 'darwin' ? fromMac() : '')
}

/** 在注册路由之前调用一次；失败就安静地直连 */
export async function setupProxy(): Promise<string | null> {
  if (ready) return proxyUrl
  ready = true
  const found = detectProxy()
  if (!found) return null
  try {
    const { Agent, ProxyAgent, Dispatcher, setGlobalDispatcher } = await import('undici')
    const direct = new Agent({ connect: { timeout: 15_000 } })
    const proxy = new ProxyAgent({ uri: found, requestTls: { timeout: 20_000 } })
    const bypass = bypassList()

    class Router extends (Dispatcher as any) {
      dispatch(opts: any, handler: any) {
        let host = ''
        try {
          host = new URL(String(opts.origin)).hostname.toLowerCase()
        } catch {
          /* 解析不了就当直连 */
        }
        const useProxy = !isLocalHost(host) && !bypass.some((s) => host === s || host.endsWith(`.${s}`))
        return (useProxy ? proxy : direct).dispatch(opts, handler)
      }
      close(...args: any[]) {
        const cb = typeof args[0] === 'function' ? args[0] : null
        const p = Promise.all([direct.close(), proxy.close()]).then(() => undefined)
        if (cb) p.then(() => cb(), () => cb())
        return p
      }
      destroy(...args: any[]) {
        const cb = typeof args[args.length - 1] === 'function' ? args[args.length - 1] : null
        const p = Promise.all([direct.destroy(), proxy.destroy()]).then(() => undefined)
        if (cb) p.then(() => cb(), (e: Error) => cb(e))
        return p
      }
    }

    setGlobalDispatcher(new Router() as any)
    proxyUrl = found
    console.log(`[net] 走本机代理出网：${found}`)
    return proxyUrl
  } catch (err) {
    console.warn(`[net] 代理启用失败，改为直连：${(err as Error).message}`)
    return null
  }
}

export function activeProxy(): string | null {
  return proxyUrl
}
