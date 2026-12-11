/**
 * 本地提炼：不连模型也能把一段文字读成写作规则。
 *
 * 做法是量出来的，不是猜的：
 *   句子长度分布 → 句子怎么走
 *   段落长度     → 段落怎么切
 *   对话占比     → 对话怎么处理
 *   心理词密度   → 心理描写放多少
 *   套话词密度   → 哪些词要避开
 *   感官词密度   → 环境怎么写
 *
 * 输出格式跟 AI 提炼的完全一致，直接能当 Skill 用。
 */

export interface Distilled {
  name: string
  description: string
  content: string
  /** 量出来的指标，给作者看一眼「凭什么是这几条」 */
  metrics: { label: string; value: string }[]
}

const SENT_END = /[。！？…；!?;]+/
const DIALOG_START = /^[\s"'“”＂「『]/
const QUOTES = ['＂', '“', '「', '"', '『']

/** 心理活动词：出现越多，说明叙述越往人物脑子里钻 */
const MIND_WORDS = ['心想', '心里', '觉得', '想到', '想着', '感觉', '意识到', '暗想', '默念', '寻思']
/** 常见套话：出现越多，越该在规则里点名避开 */
const CLICHE_WORDS = ['仿佛', '不禁', '不由得', '心中一凛', '意味深长', '宛如', '如同', '似乎', '竟然', '顿时']
/** 感官与实物词：环境是不是靠细节撑起来的 */
const SENSE_WORDS = ['声音', '气味', '味道', '冷', '热', '凉', '烫', '光', '影', '风', '灰', '烟', '血', '湿', '干', '响']

function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((p) => p.split(SENT_END))
    .map((s) => s.replace(/^[\s"'“”＂「『]+/, '').trim())
    .filter((s) => s.length > 0)
}

function countHits(text: string, words: string[]): number {
  let n = 0
  for (const w of words) {
    let from = 0
    while (true) {
      const i = text.indexOf(w, from)
      if (i < 0) break
      n += 1
      from = i + w.length
    }
  }
  return n
}

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0)

export function distillLocally(sample: string): Distilled {
  const text = sample.trim()
  const paras = text.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const sents = sentencesOf(text)
  const totalChars = text.replace(/\s/g, '').length

  const avgSent = sents.length ? Math.round(sents.reduce((n, s) => n + s.length, 0) / sents.length) : 0
  const avgPara = paras.length ? Math.round(totalChars / paras.length) : 0
  const shortSents = sents.filter((s) => s.length <= 12).length
  const longSents = sents.filter((s) => s.length >= 45).length
  const dialogueParas = paras.filter((p) => DIALOG_START.test(p)).length
  const dialogueRatio = pct(dialogueParas, paras.length)

  const mind = countHits(text, MIND_WORDS)
  const cliche = countHits(text, CLICHE_WORDS)
  const sense = countHits(text, SENSE_WORDS)
  const per1000 = (n: number) => (totalChars > 0 ? Math.round((n / totalChars) * 1000) : 0)

  // 引号混用：同一段里出现两种以上引号
  const usedQuotes = QUOTES.filter((q) => text.includes(q))
  const quoteMixed = usedQuotes.length > 1

  const shortRatio = pct(shortSents, sents.length)
  const longRatio = pct(longSents, sents.length)

  const rules: string[] = []

  // 句子节奏
  if (avgSent > 0 && avgSent <= 14) {
    rules.push(`- 句子要短：平均 ${avgSent} 字一句，多用句号收，一段里至少有一句不足十字。`)
  } else if (avgSent <= 24) {
    rules.push(`- 句子长短交错：平均 ${avgSent} 字一句，别连写三个长句，中间用短句断一下。`)
  } else {
    rules.push(`- 句子偏长：平均 ${avgSent} 字一句，靠逗号与顿号推进，但每个长句后面要跟一个短句落地。`)
  }
  if (longRatio >= 25) {
    rules.push(`- 允许长句铺陈：约 ${longRatio}% 的句子超过四十五字，写景物和心绪时可以一路写下去。`)
  }
  if (shortRatio >= 45) {
    rules.push(`- 短句是主力：约 ${shortRatio}% 的句子在十二字以内，节奏靠断行推，不靠连接词。`)
  }

  // 段落
  if (avgPara > 0) {
    rules.push(
      avgPara <= 60
        ? `- 段落切得碎：平均 ${avgPara} 字一段，一个动作、一句对话就单独成段。`
        : avgPara <= 140
          ? `- 段落中等：平均 ${avgPara} 字一段，叙述段二到五句，对话独立成段。`
          : `- 段落偏长：平均 ${avgPara} 字一段，一段写完整件事再换段，不要一句一断。`,
    )
  }

  // 对话
  if (dialogueRatio >= 35) {
    rules.push(`- 对话推进为主：约 ${dialogueRatio}% 的段落是对话，情节靠人说，不靠旁白交代。`)
  } else if (dialogueRatio >= 12) {
    rules.push(`- 对话与叙述交替：约 ${dialogueRatio}% 的段落是对话，对话前后各一句动作，点到即止。`)
  } else {
    rules.push('- 少用对话：以叙述为主，人物的话尽量压进叙述里，只在关键处让人开口。')
  }
  rules.push(
    quoteMixed
      ? `- 引号统一用${usedQuotes[0]}…${usedQuotes[0]}这一套，不要在同一章里混用 ${usedQuotes.join('、')}。`
      : `- 对话引号统一用${usedQuotes[0] ?? '“'}…${usedQuotes[0] ?? '”'}，全章一致。`,
  )

  // 心理
  const mindRate = per1000(mind)
  if (mindRate >= 6) {
    rules.push(`- 心理写得密：每千字约 ${mindRate} 处内心活动，可以直接写「他想」「心里」这类句子。`)
  } else if (mindRate >= 2) {
    rules.push(`- 心理点到为止：每千字约 ${mindRate} 处，人物想法用一句带过，不铺开。`)
  } else {
    rules.push('- 几乎不写心理：情绪只靠动作、停顿和物件体现，不写「他想」「他觉得」。')
  }

  // 套话
  if (cliche > 0) {
    rules.push(`- 避开套话：这段里出现了 ${cliche} 处「${CLICHE_WORDS.filter((w) => text.includes(w)).slice(0, 4).join('」「')}」，续写时不要再用。`)
  } else {
    rules.push('- 不用套话：不写「仿佛」「不禁」「心中一凛」「意味深长」，情绪靠细节撑。')
  }

  // 环境
  const senseRate = per1000(sense)
  rules.push(
    senseRate >= 10
      ? `- 环境靠感官词堆出来：每千字约 ${senseRate} 处声音、温度、光影，写景就写能听见能碰到的东西。`
      : `- 环境写得克制：每千字约 ${senseRate} 处感官词，只在转场和情绪转折处给一两笔。`,
  )

  // 收尾
  rules.push('- 章末不收束：停在一个动作、一句反问或一条新信息上，不写「欲罢不能」「未完待续」。')

  // 名字
  const name =
    avgSent <= 14 && dialogueRatio < 25
      ? '短句·冷白描'
      : avgSent <= 14
        ? '短句·对话流'
        : dialogueRatio >= 35
          ? '对话推进·长段'
          : avgSent >= 30
            ? '长句·绵密叙述'
            : '均衡·叙述体'

  const description = `平均 ${avgSent} 字一句、${avgPara} 字一段、对话占 ${dialogueRatio}%`

  return {
    name,
    description,
    content: rules.join('\n'),
    metrics: [
      { label: '句子', value: `平均 ${avgSent} 字` },
      { label: '段落', value: `平均 ${avgPara} 字` },
      { label: '对话', value: `占 ${dialogueRatio}%` },
      { label: '心理', value: `每千字 ${mindRate} 处` },
      { label: '套话', value: `${cliche} 处` },
      { label: '感官', value: `每千字 ${senseRate} 处` },
    ],
  }
}
