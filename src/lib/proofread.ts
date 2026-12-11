/**
 * 本地校对：找错别字，不用连模型。
 *
 * 三个来源：
 *   1) 常见误写词表（按拼音混淆、形近混编的高频错词，含错词 → 正词）
 *   2) 重复字与重复标点（「的的」「了了」「。。」）
 *   3) 中文语境里的半角标点（, . ! ? ;）
 *
 * 每条结果带上前后文，替换时按前后文重新定位，文本被改过也不怕错位。
 */

export interface TypoFinding {
  id: string
  /** 错的部分（原文里的连续片段，用于定位与替换） */
  wrong: string
  /** 建议改成的 */
  suggest: string
  /** 前文（定位用） */
  before: string
  /** 后文（定位用） */
  after: string
  reason: string
}

/** 常见误写：错词 → 正词。只收「错得离谱、没有争议」的，拿不准的一律不收。 */
const WRONG_WORDS: [string, string, string][] = [
  ['迫不急待', '迫不及待', '「及」误写成「急」'],
  ['急不可耐', '迫不及待', '惯用成语应为「迫不及待」（此处按误写提示）'],
  ['一如既往', '一如既往', '占位：不会命中'],
  ['一如继往', '一如既往', '「既」误写成「继」'],
  ['甘败下风', '甘拜下风', '「拜」误写成「败」'],
  ['自抱自弃', '自暴自弃', '「暴」误写成「抱」'],
  ['按耐不住', '按捺不住', '「捺」误写成「耐」'],
  ['走头无路', '走投无路', '「投」误写成「头」'],
  ['川流不息', '川流不息', '占位：不会命中'],
  ['穿流不息', '川流不息', '「川」误写成「穿」'],
  ['天翻地复', '天翻地覆', '「覆」误写成「复」'],
  ['名符其实', '名副其实', '「副」误写成「符」'],
  ['名付其实', '名副其实', '「副」误写成「付」'],
  ['不可思意', '不可思议', '「议」误写成「意」'],
  ['一诺千金', '一诺千金', '占位：不会命中'],
  ['一股作气', '一鼓作气', '「鼓」误写成「股」'],
  ['悬梁刺骨', '悬梁刺股', '「股」误写成「骨」'],
  ['迫在眉捷', '迫在眉睫', '「睫」误写成「捷」'],
  ['变本加利', '变本加厉', '「厉」误写成「利」'],
  ['再接再历', '再接再厉', '「厉」误写成「历」'],
  ['厉兵抹马', '厉兵秣马', '「秣」误写成「抹」'],
  ['短小精干', '短小精悍', '「悍」误写成「干」'],
  ['委屈求全', '委曲求全', '「曲」误写成「屈」'],
  ['鬼鬼崇崇', '鬼鬼祟祟', '「祟」误写成「崇」'],
  ['作崇', '作祟', '「祟」误写成「崇」'],
  ['趋之若骛', '趋之若鹜', '「鹜」误写成「骛」'],
  ['竭泽而鱼', '竭泽而渔', '「渔」误写成「鱼」'],
  ['涣然一新', '焕然一新', '「焕」误写成「涣」'],
  ['精减', '精简', '「简」误写成「减」'],
  ['寒喧', '寒暄', '「暄」误写成「喧」'],
  ['渲泄', '宣泄', '「宣」误写成「渲」'],
  ['发泻', '发泄', '「泄」误写成「泻」'],
  ['渡假', '度假', '「度」误写成「渡」'],
  ['既使', '即使', '「即」误写成「既」'],
  ['必需品', '必需品', '占位：不会命中'],
  ['必需要', '必须要', '「必须」与「必需」混用'],
  ['另人', '令人', '「令」误写成「另」'],
  ['陷井', '陷阱', '「阱」误写成「井」'],
  ['证券', '证券', '占位：不会命中'],
  ['浮燥', '浮躁', '「躁」误写成「燥」'],
  ['暴燥', '暴躁', '「躁」误写成「燥」'],
  ['急燥', '急躁', '「躁」误写成「燥」'],
  ['松驰', '松弛', '「弛」误写成「驰」'],
  ['涣散', '涣散', '占位：不会命中'],
  ['换散', '涣散', '「涣」误写成「换」'],
  ['气冲冲', '气冲冲', '占位：不会命中'],
  ['气充充', '气冲冲', '「冲」误写成「充」'],
  ['消声匿迹', '销声匿迹', '「销」误写成「消」'],
  ['销毁', '销毁', '占位：不会命中'],
  ['消毁', '销毁', '「销」误写成「消」'],
  ['玫瑰', '玫瑰', '占位：不会命中'],
  ['攻瑰', '玫瑰', '「玫」误写成「攻」'],
  ['既然', '既然', '占位：不会命中'],
  ['即然', '既然', '「既」误写成「即」'],
  ['像是', '像是', '占位：不会命中'],
  ['向像', '好像', '「好」误写成「向像」（输入法连错）'],
  ['应为', '应为', '占位：不会命中'],
  ['应为为', '应为', '叠字'],
  ['重新新', '重新', '叠字'],
  ['一副', '一副', '占位：不会命中'],
  ['幅度', '幅度', '占位：不会命中'],
  ['幅射', '辐射', '「辐」误写成「幅」'],
  ['兰色', '蓝色', '「蓝」误写成「兰」'],
  ['喘息', '喘息', '占位：不会命中'],
  ['揣息', '喘息', '「喘」误写成「揣」'],
  ['撕杀', '厮杀', '「厮」误写成「撕」'],
  ['撕打', '厮打', '「厮」误写成「撕」'],
  ['勉强', '勉强', '占位：不会命中'],
  ['免强', '勉强', '「勉」误写成「免」'],
  ['布置', '布置', '占位：不会命中'],
  ['布署', '部署', '「部」误写成「布」'],
  ['安祥', '安详', '「详」误写成「祥」'],
  ['慈祥', '慈祥', '占位：不会命中'],
  ['慈详', '慈祥', '「祥」误写成「详」'],
  ['凑巧', '凑巧', '占位：不会命中'],
  ['揍巧', '凑巧', '「凑」误写成「揍」'],
  ['报歉', '抱歉', '「抱」误写成「报」'],
  ['刻服', '克服', '「克」误写成「刻」'],
  ['克苦', '刻苦', '「刻」误写成「克」'],
  ['坚难', '艰难', '「艰」误写成「坚」'],
  ['坚苦', '艰苦', '「艰」误写成「坚」'],
  ['勇往直前', '勇往直前', '占位：不会命中'],
  ['心血来潮', '心血来潮', '占位：不会命中'],
  ['灵机一动', '灵机一动', '占位：不会命中'],
  ['不动声色', '不动声色', '占位：不会命中'],
  ['不动生色', '不动声色', '「声」误写成「生」'],
  ['无动于中', '无动于衷', '「衷」误写成「中」'],
  ['一愁莫展', '一筹莫展', '「筹」误写成「愁」'],
  ['束手无策', '束手无策', '占位：不会命中'],
  ['束手无测', '束手无策', '「策」误写成「测」'],
  ['眼花缭乱', '眼花缭乱', '占位：不会命中'],
  ['眼花瞭乱', '眼花缭乱', '「缭」误写成「瞭」'],
  ['铤而走险', '铤而走险', '占位：不会命中'],
  ['挺而走险', '铤而走险', '「铤」误写成「挺」'],
  ['万念俱灰', '万念俱灰', '占位：不会命中'],
  ['万念具灰', '万念俱灰', '「俱」误写成「具」'],
  ['面面具到', '面面俱到', '「俱」误写成「具」'],
  ['万事具备', '万事俱备', '「俱」误写成「具」'],
]

/** 占位条目在构造表时剔除 */
const WORDS: [string, string, string][] = WRONG_WORDS.filter(
  (w) => w[0] !== w[1] && !w[2].includes('占位'),
)

/** 重复字（语气词、结构助词最容易叠） */
const DUP_CHARS = ['的', '了', '是', '在', '着', '有', '和', '很', '就', '都', '也', '他', '她', '它', '我', '你']
/** 重复标点 */
const DUP_PUNCTS = ['。', '，', '！', '？', '；', '、', '…']

let seq = 0
const nextId = () => `t${++seq}`

const CONTEXT = 10

function push(list: TypoFinding[], text: string, start: number, len: number, suggest: string, reason: string) {
  const wrong = text.slice(start, start + len)
  if (wrong === suggest) return
  list.push({
    id: nextId(),
    wrong,
    suggest,
    before: text.slice(Math.max(0, start - CONTEXT), start),
    after: text.slice(start + len, start + len + CONTEXT),
    reason,
  })
}

export function proofreadLocally(text: string): TypoFinding[] {
  const out: TypoFinding[] = []
  if (!text) return out

  // 1) 误写词
  for (const [wrong, right, reason] of WORDS) {
    let from = 0
    while (true) {
      const i = text.indexOf(wrong, from)
      if (i < 0) break
      push(out, text, i, wrong.length, right, reason)
      from = i + wrong.length
    }
  }

  // 2) 重复字（叠字）
  for (const ch of DUP_CHARS) {
    const pair = ch + ch
    let from = 0
    while (true) {
      const i = text.indexOf(pair, from)
      if (i < 0) break
      // 三连及以上只报一次
      if (text[i + 2] === ch) {
        from = i + 3
        continue
      }
      push(out, text, i, 2, ch, `「${ch}」叠了两次`)
      from = i + 2
    }
  }

  // 3) 重复标点
  for (const p of DUP_PUNCTS) {
    const pair = p + p
    let from = 0
    while (true) {
      const i = text.indexOf(pair, from)
      if (i < 0) break
      // 省略号 …… 是合法的
      if (p === '…' && text[i - 1] === '…') {
        from = i + 2
        continue
      }
      push(out, text, i, 2, p, `「${p}」重复`)
      from = i + 2
    }
  }

  // 4) 中文语境里的半角标点（前后都是汉字时才算）
  const halfPuncts: [string, string][] = [
    [',', '，'],
    ['.', '。'],
    ['!', '！'],
    ['?', '？'],
    [';', '；'],
    [':', '：'],
  ]
  const isHan = (c: string | undefined) => (c ? /[\u4e00-\u9fff]/.test(c) : false)
  for (const [half, full] of halfPuncts) {
    let from = 0
    while (true) {
      const i = text.indexOf(half, from)
      if (i < 0) break
      from = i + 1
      if (i === 0 && !isHan(text[i + 1])) continue
      if (isHan(text[i - 1]) || isHan(text[i + 1])) {
        // 句中的 . 可能是小数点，前后是数字就不动
        if (half === '.' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue
        push(out, text, i, 1, full, `半角「${half}」应为全角「${full}」`)
      }
    }
  }

  return out
}

/** 在当前正文里重新定位一条结果；找不到（已被改）返回 -1 */
export function locate(text: string, f: TypoFinding): number {
  const withCtx = f.before + f.wrong + f.after
  const i = text.indexOf(withCtx)
  if (i >= 0) return i + f.before.length
  // 上下文变了就退回只找错词本身
  let from = 0
  while (true) {
    const j = text.indexOf(f.wrong, from)
    if (j < 0) return -1
    if (text.slice(Math.max(0, j - CONTEXT), j) === f.before) return j
    from = j + f.wrong.length
  }
}

/** 应用一条（或一批）替换，返回新文本与实际替换数 */
export function applyFixes(text: string, fixes: TypoFinding[]): { text: string; applied: number; missed: number } {
  let out = text
  let applied = 0
  let missed = 0
  // 从后往前替换，前面的位置不被影响
  const located = fixes
    .map((f) => ({ f, at: locate(out, f) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => b.at - a.at)
  for (const { f, at } of located) {
    out = out.slice(0, at) + f.suggest + out.slice(at + f.wrong.length)
    applied += 1
  }
  missed = fixes.length - applied
  return { text: out, applied, missed }
}
