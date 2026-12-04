/** 从 GitHub（或任意直链）抓取一个 Skill 文档，并解析成 { name, description, content } */

export interface FetchedSkill {
  name: string
  description: string
  content: string
  url: string
}

const MAX_BYTES = 300_000

/** 把 github.com 的 blob 链接转成 raw 直链 */
export function toRawUrl(input: string): string {
  const url = input.trim()
  if (!url) throw new Error('链接是空的')

  if (/^https?:\/\/raw\.githubusercontent\.com\//i.test(url)) return url
  if (/^https?:\/\/gist\.githubusercontent\.com\//i.test(url)) return url

  const blob = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i)
  if (blob) {
    const [, owner, repo, branch, file] = blob
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${file}`
  }

  const repoOnly = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/i)
  if (repoOnly) {
    const [, owner, repo] = repoOnly
    // 仓库根链接：默认猜 SKILL.md，其次 README.md
    return `https://raw.githubusercontent.com/${owner}/${repo}/main/SKILL.md`
  }

  if (/^https?:\/\//i.test(url)) return url
  throw new Error('请贴一个 http(s) 链接，或 github.com 上的文件页链接')
}

function stripFrontmatter(text: string): { meta: Record<string, string>; body: string } {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return { meta: {}, body: normalized }
  const meta: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.+)$/)
    if (kv) meta[kv[1].toLowerCase()] = kv[2].replace(/^["']|["']$/g, '').trim()
  }
  return { meta, body: match[2] }
}

export async function fetchSkill(url: string): Promise<FetchedSkill> {
  const raw = toRawUrl(url)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const res = await fetch(raw, {
      headers: { 'User-Agent': 'inkwell-novel-studio', Accept: 'text/plain, */*' },
      signal: controller.signal,
      redirect: 'follow',
    })
    if (!res.ok) {
      if (res.status === 404 && raw.endsWith('/SKILL.md')) {
        throw new Error('这个仓库根目录没有 SKILL.md，请贴具体文件链接')
      }
      throw new Error(`抓取失败：HTTP ${res.status}`)
    }
    const text = await res.text()
    if (text.length > MAX_BYTES) throw new Error('文件太大（超过 300KB），请贴单个 SKILL.md')

    const { meta, body } = stripFrontmatter(text)
    const firstHeading = body.match(/^#\s+(.+)$/m)?.[1]?.trim()
    const name = (meta.name || firstHeading || '未命名 Skill').slice(0, 40)
    const description = (meta.description || '').slice(0, 120)
    return { name, description, content: body.trim(), url: raw }
  } catch (err) {
    const message = (err as Error).name === 'AbortError' ? '抓取超时（12 秒）' : (err as Error).message
    throw new Error(message)
  } finally {
    clearTimeout(timer)
  }
}
