import type { ChatMessage } from './api'
import { splitParagraphs, type MemoryEntry, type ProjectMeta, type Skill } from './types'

const clip = (text: string, max: number) => {
  const t = (text || '').trim()
  return t.length > max ? `…${t.slice(-max)}` : t
}

/** 启用的技能：拼进系统提示，作为写作风格约束 */
function skillsBlock(skills: Skill[] | undefined): string {
  const active = (skills ?? []).filter((s) => s.enabled && (s.content || s.description)).slice(0, 5)
  if (!active.length) return ''
  return active
    .map((s) => {
      const body = clip(s.content, 700)
      return `〔${s.name}〕${s.description ? ` ${s.description}` : ''}\n${body}`
    })
    .join('\n\n')
}

function memoryBlock(memory: MemoryEntry[]): string {
  if (!memory.length) return '（记忆大纲还是空的。写作时以正文为准，不要凭空发明设定。）'
  const groups = new Map<string, MemoryEntry[]>()
  for (const m of memory) {
    const list = groups.get(m.kind) ?? []
    list.push(m)
    groups.set(m.kind, list)
  }
  const order = ['设定', '人物', '关系', '地点', '物品', '事件', '伏笔', '其他']
  const lines: string[] = []
  for (const kind of order) {
    const list = groups.get(kind)
    if (!list?.length) continue
    lines.push(`〔${kind}〕`)
    for (const m of list) lines.push(`- ${m.title}：${m.text}`)
  }
  return lines.join('\n')
}

function atlasBlock(meta: ProjectMeta): string {
  const { places, characters } = meta.atlas
  const lines: string[] = []
  if (characters.length) {
    lines.push('人物：')
    for (const c of characters) lines.push(`- ${c.name}（${c.role || '配角'}）：${c.traits || '性格未定'}`)
  }
  if (places.length) {
    lines.push('地点：')
    for (const p of places) lines.push(`- ${p.name}${p.region ? `（${p.region}）` : ''}：${p.note || '—'}`)
  }
  return lines.length ? lines.join('\n') : '（尚未建立人物与地点档案。）'
}

/** 续写系统的核心人格与铁律 */
const WRITER_SYSTEM = `你是一位与作者长期合作的中文小说写手，笔力沉稳，擅长长篇连载。

最重要的一条：你是在「接着作者已经写好的正往下敲」，不是从头写这一章。
作者贴给你的正文是既成事实，你只能写在它最后一句的后面，一个字都不能重写、不能改写、不能另起炉灶。

写作铁律：
1. 只输出小说正文，不写章节标题、不写序号、不写任何解释、不写 markdown 标记、不写「未完待续」。
2. 第一句必须紧接【正文最后一段】的最后一个字往下走；不复述已有段落，不总结前情，不重写已经发生的事。
3. 「大纲要点」只是方向参考。凡是正文里已经写过的情节，一律跳过，绝不重来一遍。
4. 人称、时态、视角保持与上文完全一致，不跳视角，不写视角人物不可能知道的信息。
5. 段落自然分节：叙述段 2–5 句，对话独立成段，对话前后动作点到即止。
6. 环境与情绪用细节呈现，不用「仿佛」「不禁」「心中一凛」这类套话，不堆排比，不写总结式抒情。
7. 遵守记忆大纲里的设定，不擅自改人物名字、外貌、关系、地理方位。需要新设定时，写得克制、可延续。
8. 语言干净，句子有长短变化，读起来像人写的。`

export interface WriteContext {
  meta: ProjectMeta
  chapterTitle: string
  currentText: string
  prevText: string
  instruction: string
  /** 这一次想往下写多少字（是「至少」，不是「到了就停」的开关） */
  targetWords: number
  styleHint?: string
}

export function buildWriteMessages(ctx: WriteContext): ChatMessage[] {
  const { meta, chapterTitle, currentText, prevText, instruction, targetWords } = ctx
  // 正文尾巴给足：接不上是因为看得太少。6000 字足够覆盖一整场戏的上下文。
  const existingTail = clip(currentText, 6000)
  const prevTail = clip(prevText, 600)

  const system = `${WRITER_SYSTEM}

【作品】${meta.title || '未命名长篇'}${meta.subtitle ? ` · ${meta.subtitle}` : ''}
【主旨】${meta.premise || '（作者未填写，请从正文中自行体会，不要写偏离调性的内容。）'}

【记忆大纲 · 必须遵守】
${memoryBlock(meta.memory)}

【人物与地点】
${atlasBlock(meta)}
${skillsBlock(meta.skills) ? `\n【写作技能 · 按这些规则写】\n${skillsBlock(meta.skills)}` : ''}
${ctx.styleHint ? `\n【文风要求】${ctx.styleHint}` : ''}`

  const parts: string[] = []

  // 顺序很重要：正文事实先给，大纲后给。以前反着来，模型就照着大纲重写一遍。
  if (existingTail) {
    parts.push(`【正文最后一段 · 你只能从这里之后往下写，一个字都不要重复】
${existingTail}`)
  }
  if (prevTail) {
    parts.push(`【上一章结尾 · 仅供衔接语气，不要复述】\n${prevTail}`)
  }
  if (meta.nextOutline.trim()) {
    parts.push(
      `【后续方向 · 只是参考，不是要你重写一遍】
${meta.nextOutline.trim()}

注意：上面这些情节如果正文里已经发生过，就跳过，接着往后写新的。`,
    )
  }
  parts.push(
    `【本次任务】${
      instruction || '接着正文最后一句往下写，把眼下这场戏推进到下一个自然的停顿处。'
    }

只写这一次的一段，约 ${targetWords} 字（写到 500 字左右就可以停，不必凑够，更不要为了字数收尾）。
不要重写本章开头，不要交代前情，不要写「这一章到此结束」之类的话。直接给正文。`,
  )

  return [
    { role: 'system', content: system },
    { role: 'user', content: parts.join('\n\n') },
  ]
}

/** 提取记忆：从正文里抽取需要长期记住的事实 */
export function buildExtractMessages(meta: ProjectMeta, chapterTitle: string, text: string): ChatMessage[] {
  const system = `你是长篇小说的责任编辑，负责维护「记忆大纲」——一份让作者和 AI 都不会写崩的设定档案。

从给定正文中提取**后续写作会用到**的事实。要求：
- 只提取正文里真实出现过的新信息，不推测、不补充、不评价文笔。
- 人物条目写清身份、外貌特征、性格、当前处境或状态变化。
- 关系条目写清两人之间此刻的关系与张力。
- 伏笔条目写清埋了什么、指向什么。
- 每条 40 字以内，具体、可核对。

只输出 JSON，不要任何解释，不要代码块围栏。格式：
{"summary":"本章发生了什么，80字以内","entries":[{"kind":"人物|地点|物品|设定|伏笔|事件|关系|其他","title":"不超过12字的标题","text":"事实","tags":["关键词","关键词"]}]}

最多 12 条。没有值得记的内容就返回 {"summary":"…","entries":[]}。`

  const existing = meta.memory.length
    ? `【已有记忆（不要重复提取，只补充新信息）】\n${meta.memory
        .map((m) => `- ${m.title}：${m.text}`)
        .join('\n')}`
    : '【已有记忆】无'

  const user = `【作品】${meta.title}
【章节】${chapterTitle}
${existing}

【正文】
${clip(text, 9000)}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 植入记忆：把人工批改过的候选条目与旧记忆合并 */
export function buildMergeMessages(existing: MemoryEntry[], candidates: MemoryEntry[]): ChatMessage[] {
  const system = `你是设定档案管理员。把「新条目」合并进「旧档案」，输出合并后的完整档案。

规则：
1. 同一对象（同一人物／地点／物品／同一条设定线）只保留一条，把新信息并入旧条目，不要产生近义重复。
2. 新信息与旧信息冲突时，以新信息为准，并在文字里用「（原：…）」保留一句旧说法。
3. 保留旧条目的 id（有就原样带回）；新条目 id 留空，由系统生成。
4. 每条 60 字以内，去掉修辞，只留事实。kind 只能是：人物、地点、物品、设定、伏笔、事件、关系、其他。
5. 总数不超过 60 条；合并后仍然独立的条目全部保留，不要丢。

只输出 JSON，不要解释，不要代码块围栏：
{"entries":[{"id":"旧id或空","kind":"人物","title":"标题","text":"事实","tags":["关键词"]}]}`

  const user = `【旧档案】
${JSON.stringify(
  existing.map((m) => ({ id: m.id, kind: m.kind, title: m.title, text: m.text, tags: m.tags })),
  null,
  1,
)}

【新条目】
${JSON.stringify(
  candidates.map((m) => ({ kind: m.kind, title: m.title, text: m.text, tags: m.tags })),
  null,
  1,
)}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 词句助手 */
export function buildLexiconMessages(idea: string, context: string, meta: ProjectMeta): ChatMessage[] {
  const system = `你是中文小说家的用词顾问。作者词穷时，你给出可以直接用的词。

给 6 条候选，混合成语、书面词、口语化说法。要求：
- 每条都贴合作者想表达的意思，不要凑数。
- example 是能直接放进小说的例句，贴合提供的语境与人物，20–40 字。
- 释义 20 字以内，说人话。

只输出 JSON，不要解释，不要代码块围栏：
{"items":[{"word":"词","kind":"成语|词语|俗语","meaning":"释义","example":"例句"}]}`

  const user = `【作品】${meta.title}
【作者想表达】${idea}
${context ? `【当前语境】\n${clip(context, 1200)}` : ''}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 让 AI 补全下章要领 */
export function buildOutlineMessages(meta: ProjectMeta, chapterTitle: string, tail: string): ChatMessage[] {
  const system = `你是长篇小说的结构编辑。根据已有信息，为「下一章」写出可直接执行的要领。

输出格式（纯文本，不要 markdown 标题，不要解释）：
- 第一行：一句话概括这一章要发生什么
- 之后 3–5 条，每条以「· 」开头，写清：谁、在哪、遇到什么阻力、做出什么选择、留下什么钩子

要求：必须与记忆大纲和上文衔接；不要写空话；不要剧透太远；每条不超过 40 字。`

  const user = `【作品】${meta.title}
【主旨】${meta.premise || '—'}
【记忆大纲】
${memoryBlock(meta.memory)}
【人物地点】
${atlasBlock(meta)}
【当前章节】${chapterTitle}
【最近正文结尾】
${clip(tail, 1800)}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 润色选中的片段 */export function buildPolishMessages(selection: string, styleHint: string): ChatMessage[] {
  const system = `你是中文小说润色师。在不改变情节、人物、信息量的前提下，把给定段落改得更耐读：
- 去掉套话与堆砌，句子长短错落
- 保留原有的叙述视角与语气
- 字数与原文相当（±15%）
只输出改写后的正文，不要解释，不要引号包裹。${styleHint ? `\n文风要求：${styleHint}` : ''}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: selection },
  ]
}

/** 衔接检查：这一章有没有跟设定打架 */
export function buildContinuityMessages(
  meta: ProjectMeta,
  chapterTitle: string,
  text: string,
  prevText: string,
): ChatMessage[] {
  const system = `你是长篇小说的连续性审校编辑。逐段核对正文与设定档案，找出真正的矛盾。

检查这几类问题：
1. 人物：姓名、身份、外貌、性格、说话方式与档案或前文不符；此人此刻不该知道的事他却知道。
2. 地点：方位、距离、空间结构前后不一。
3. 时间：顺序错乱、日夜季节跳变、时长对不上。
4. 物品：已丢失/损毁的东西又出现；物品归属错。
5. 设定：违反世界观规则（规则写在记忆大纲的「设定」里）。
6. 逻辑：因果断裂、人物动机不成立。

要求：
- 只报真问题，宁少勿多；没把握的不要报。
- 每条指出具体位置（引原文短语），说清矛盾点，给一句可执行的改法。
- 不要评价文笔，不要提写作建议以外的东西。

只输出 JSON，不要解释，不要代码块围栏：
{"score":85,"summary":"一句话总评","issues":[{"level":"严重|提醒|建议","where":"引原文的短语或段落位置","problem":"矛盾点","fix":"怎么改"}]}

没有问题时返回 {"score":100,"summary":"…","issues":[]}。score 是 0–100 的连贯度评分。`

  const user = `【作品】${meta.title}
【记忆大纲】
${memoryBlock(meta.memory)}

【人物与地点】
${atlasBlock(meta)}

【上一章结尾】
${clip(prevText, 1200) || '（无）'}

【本章《${chapterTitle}》正文】
${clip(text, 9000)}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 贴一段文字 → 蒸馏成可复用的写作 Skill */
export function buildDistillMessages(sample: string, meta: ProjectMeta): ChatMessage[] {
  const system = `你是写作风格分析师。作者贴了一段文字，可能是一篇自己的稿子，也可能只是「我想要什么效果」的描述。

你要把它蒸馏成一个可复用的「写作 Skill」——以后续写时按这套规则落笔。

要求：
- name：不超过 8 个字，像个技法名，例如「冷叙事·克制白描」
- description：一句话说清这个 skill 管什么、什么时候用，30 字以内
- content：6–10 条可执行规则，每条一行，以「- 」开头。写具体的动作，不写形容词堆砌：
  · 句子长度怎么走、段落怎么切
  · 用哪些词、避开哪些词
  · 视角与心理描写放在哪、放多少
  · 对话怎么处理（引号、停顿、动作）
  · 环境与细节怎么给
  · 结尾怎么收
- 规则要能直接指导写作，不要出现「要生动」「要有感染力」这种空话。

只输出 JSON，不要解释，不要代码块围栏：
{"name":"技法名","description":"一句话","content":"- 规则一\\n- 规则二\\n- …"}`

  const user = `【作品】${meta.title}${meta.premise ? `\n【主旨】${meta.premise}` : ''}

【作者贴的内容】
${clip(sample, 12000)}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 给导入的 skill 生成一句话说明（内容里没写 description 时用） */
export function buildSkillSummaryMessages(name: string, content: string): ChatMessage[] {
  const system = `你在整理一份写作 Skill 的说明书。读内容，用一句话说清它管什么、什么时候该用它。

只输出 JSON，不要解释，不要代码块围栏：
{"description":"30字以内的一句话","triggers":["触发词1","触发词2","触发词3"]}`

  return [
    { role: 'system', content: system },
    { role: 'user', content: `【Skill 名】${name}\n\n【内容】\n${clip(content, 6000)}` },
  ]
}

export function paragraphPreview(text: string, max = 120) {
  const joined = splitParagraphs(text).join(' ')
  return joined.length > max ? `${joined.slice(0, max)}…` : joined
}
