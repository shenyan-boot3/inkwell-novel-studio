/**
 * 本地体检：不连模型也能把这一章扫一遍。
 *
 * 只查「机器能确证」的东西，不假装懂情节：
 *   段落重复（本章内 / 与上一章）
 *   人名异写（同一人被写成两种字）
 *   引号混用、超长句、套话
 *   章末断在半句、本章过短
 *
 * 判断依据都摆在 where 里，作者能自己去原文核对。
 */

export interface LocalIssue {
  level: '严重' | '提醒' | '建议'
  where: string
  problem: string
  fix: string
}

export interface LocalCheckResult {
  score: number
  summary: string
  issues: LocalIssue[]
  /** 这次是本地扫的，不是模型读的 */
  local: boolean
}

const CLICHES = ['仿佛', '不禁', '不由得', '心中一凛', '意味深长', '宛如']
const QUOTE_CHARS = ['＂', '“', '「', '『', '"']

const norm = (s: string) => s.replace(/\s/g, '').trim()

/** 编辑距离为 1 且长度相同：只差一个字 */
function oneCharOff(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      diff += 1
      if (diff > 1) return false
    }
  }
  return diff === 1
}

/** 在正文里找某个人名的「差一个字」的写法 */
function findNameVariants(text: string, name: string): string[] {
  const clean = norm(text)
  const len = name.length
  if (len < 2) return []
  const hits = new Map<string, number>()
  for (let i = 0; i + len <= clean.length; i += 1) {
    const win = clean.slice(i, i + len)
    if (oneCharOff(win, name)) hits.set(win, (hits.get(win) ?? 0) + 1)
  }
  return [...hits.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w)
}

export function checkLocally(
  content: string,
  prevContent: string,
  names: string[],
  chapterWords: number,
  avgChapterWords: number,
): LocalCheckResult {
  const issues: LocalIssue[] = []
  const paras = content.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const clean = norm(content)

  if (!clean) {
    return { score: 0, summary: '这一章还是空的，没什么可查。', issues: [], local: true }
  }

  // 1) 本章内段落重复
  const seen = new Map<string, number>()
  for (const p of paras) {
    const k = norm(p)
    if (k.length < 8) continue
    seen.set(k, (seen.get(k) ?? 0) + 1)
  }
  const dupInside = [...seen.entries()].filter(([, n]) => n > 1)
  for (const [p, n] of dupInside.slice(0, 3)) {
    issues.push({
      level: '严重',
      where: `「${p.slice(0, 18)}…」`,
      problem: `这一段在本章里出现了 ${n} 次，原样重复。`,
      fix: '删掉重复的那几次，或者把后一次改写成推进，而不是复述。',
    })
  }

  // 1b) 同一句话在章里重复（短对话最容易撞）
  const sentCount = new Map<string, number>()
  for (const s of content.split(/[。！？…；!?;\n]+/)) {
    const k = norm(s)
    if (k.length < 6) continue
    sentCount.set(k, (sentCount.get(k) ?? 0) + 1)
  }
  const dupSents = [...sentCount.entries()].filter(([, n]) => n > 1)
  for (const [s, n] of dupSents.slice(0, 2)) {
    if (dupInside.some(([p]) => p.includes(s))) continue
    issues.push({
      level: '提醒',
      where: `「${s.slice(0, 16)}」`,
      problem: `这句话在章里出现了 ${n} 次。`,
      fix: '如果是有意的重复（回环、强调），可以留着；否则改掉其中一处。',
    })
  }

  // 2) 与上一章重复（续写最容易犯的错：把上一章结尾又写一遍）
  if (prevContent.trim()) {
    const prevSet = new Set(
      prevContent
        .split(/\n+/)
        .map((p) => norm(p))
        .filter((p) => p.length >= 16),
    )
    const repeated = paras.map(norm).filter((p) => p.length >= 16 && prevSet.has(p))
    if (repeated.length > 0) {
      issues.push({
        level: '严重',
        where: `「${repeated[0].slice(0, 18)}…」`,
        problem: `有 ${repeated.length} 段和上一章一字不差，属于重复上一章的内容。`,
        fix: '续写要从上一章停下的地方往后走，重复的段落直接删掉。',
      })
    }
  }

  // 3) 人名异写
  for (const name of names) {
    const variants = findNameVariants(content, name)
    if (variants.length > 0) {
      issues.push({
        level: '严重',
        where: `${name} / ${variants.join(' / ')}`,
        problem: `同一个人被写成了两种名字：${variants.map((v) => `「${v}」`).join('、')} 与「${name}」。`,
        fix: `统一成「${name}」，用全文替换把另一种写法改掉。`,
      })
    }
  }

  // 4) 引号混用
  const usedQuotes = QUOTE_CHARS.filter((q) => content.includes(q))
  if (usedQuotes.length > 1) {
    issues.push({
      level: '提醒',
      where: usedQuotes.join('  '),
      problem: `这一章里混用了 ${usedQuotes.length} 种引号：${usedQuotes.join('、')}。`,
      fix: `统一成「${usedQuotes[0]}」，排版和导出才不会花。`,
    })
  }

  // 5) 超长句
  const longOnes = content
    .split(/[。！？…；!?;\n]+/)
    .map((s) => s.trim())
    .filter((s) => norm(s).length >= 80)
  if (longOnes.length > 0) {
    issues.push({
      level: '建议',
      where: `「${longOnes[0].slice(0, 16)}…」`,
      problem: `有 ${longOnes.length} 句超过八十字没有断句，读起来会喘不上气。`,
      fix: '在转折处补个句号，或者把长句拆成两句短句。',
    })
  }

  // 6) 套话
  const clicheHits = CLICHES.filter((w) => content.includes(w))
  if (clicheHits.length > 0) {
    issues.push({
      level: '提醒',
      where: clicheHits.join('、'),
      problem: `出现了 ${clicheHits.length} 类套话：${clicheHits.join('、')}。`,
      fix: '换成具体动作或细节，别用这些词直接告诉读者情绪。',
    })
  }

  // 7) 章末断在半句
  const tail = norm(paras[paras.length - 1] ?? '')
  if (tail && !/[。！？…」』”"']$/.test(tail)) {
    issues.push({
      level: '建议',
      where: `「${tail.slice(-16)}」`,
      problem: '最后一段没有收住，停在半句上。',
      fix: '要么补完这一句，要么把它当作钩子，让下一章从这里接。',
    })
  }

  // 8) 本章偏短
  if (avgChapterWords > 0 && chapterWords > 0 && chapterWords < avgChapterWords * 0.5) {
    issues.push({
      level: '建议',
      where: `${chapterWords} 字`,
      problem: `这一章只有 ${chapterWords} 字，全书平均 ${avgChapterWords} 字，偏短。`,
      fix: '要么补一场戏，要么把这一章并进上一章。',
    })
  }

  const score = Math.max(0, 100 - issues.reduce((n, i) => n + (i.level === '严重' ? 18 : i.level === '提醒' ? 9 : 4), 0))
  const summary =
    issues.length === 0
      ? '本地扫了一遍：没有重复段落、没有人名异写、引号统一，可以放心接着写。'
      : `本地扫出 ${issues.length} 处：${issues.filter((i) => i.level === '严重').length} 严重、${
          issues.filter((i) => i.level === '提醒').length
        } 提醒、${issues.filter((i) => i.level === '建议').length} 建议。`

  return { score, summary, issues, local: true }
}
