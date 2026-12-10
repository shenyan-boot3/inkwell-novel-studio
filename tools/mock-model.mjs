import http from 'node:http'

// 8790 常被别的本地服务占着，端口改成可用环境变量覆盖
const PORT = Number(process.env.MOCK_PORT || process.env.PORT || 8790)

const PROSE =
  '雾散了一些。\n\n阿棠把外套的扣子扣到最上面一颗，跟着沈砚往街里走。石板是干的，踩上去没有声音。\n\n门后没有灯，只有一股温热的、刚烧过纸的气味。'

const EXTRACT = {
  summary: '沈砚与阿棠登上白螺礁，被一个陌生男人迎进屋里，对方说饭还没好。',
  entries: [
    { kind: '人物', title: '穿长衫的陌生人', text: '旧式长衫，头发梳得整齐，说“你们来得比上一批早”，对年份的记忆是错的。', tags: ['白螺礁', '居民'] },
    { kind: '地点', title: '白螺礁的街', text: '石板干净无落叶无螺壳，门环擦得发亮，街尽头有脚步声踩在水上。', tags: ['街', '异常'] },
    { kind: '伏笔', title: '“上一批”', text: '陌生人提到“上一批”，暗示此前有人上岛，去向未明。', tags: ['伏笔', '上一批'] },
  ],
}

const MERGE = {
  entries: [
    { id: '', kind: '人物', title: '沈砚', text: '二十六岁，前海关测绘员，为查父亲失踪登上白螺礁。', tags: ['主角'] },
    { id: '', kind: '人物', title: '阿棠', text: '二十二岁，跑单帮出身，胆大心细，与沈砚有未说破的旧事。', tags: ['同伴'] },
    { id: '', kind: '人物', title: '穿长衫的陌生人', text: '旧式长衫，自称等他们很久，把年份说错，提到“上一批”。', tags: ['白螺礁'] },
    { id: '', kind: '地点', title: '白螺礁的街', text: '石板干净无落叶，门环发亮，街尽头有踩水的脚步声。', tags: ['街'] },
    { id: '', kind: '设定', title: '白螺礁的时间', text: '岛上的人记错年份，屋里钟停在同一刻，罗盘进岛会打转。', tags: ['规则'] },
    { id: '', kind: '伏笔', title: '“上一批”', text: '陌生人提到此前有人上岛，去向未明。', tags: ['伏笔'] },
  ],
}

const LEXICON = {
  items: [
    { word: '外强中干', kind: '成语', meaning: '表面强硬，内里虚弱', example: '他把话说得很满，手却一直按着桌沿——外强中干，阿棠一眼就看穿了。' },
    { word: '色厉内荏', kind: '成语', meaning: '神色严厉，内心怯懦', example: '沈砚声色不动，只有阿棠知道他色厉内荏，掌心全是汗。' },
    { word: '硬撑', kind: '词语', meaning: '勉强支撑', example: '他嘴上硬撑，脚下却往门边挪了半步。' },
  ],
}

const CHECK = {
  score: 78,
  summary: '整体连贯，但有两处细节与档案对不上：海水温度与岛上时间规则的写法。',
  issues: [
    {
      level: '严重',
      where: '「水是温的，比空气暖」',
      problem: '记忆大纲里白螺礁的设定是「雾里始终有烧纸味、时间错乱」，没提海水温度；但第二章写的是「这个季节的海水不该这么暖」，两处描述同一现象却给了不同解释。',
      fix: '把第二章的「不该这么暖」改成呼应这里的白灰：「不该这么暖，也不该有灰」——同一处伏笔，两种写法要合并。',
    },
    {
      level: '提醒',
      where: '「走了大约两个钟头」',
      problem: '进岛时罗盘会打转，时间感知本身不可靠，但叙述仍给了精确时长。',
      fix: '改成「雾里没有钟点，他只知道手边的水壶空了一次」，保留不可靠感。',
    },
    {
      level: '建议',
      where: '吴老大点烟那一段',
      problem: '此处没有交代他为什么突然走到船尾，动机略空。',
      fix: '补半句他看水的动作，让「回避问题」这个动作有落点。',
    },
  ],
}

const DISTILL = {
  name: '冷叙事·克制白描',
  description: '短句为主，只给动作与声音，不写心理活动',
  content:
    '- 句子短，多用句号收，少用逗号串长句\n- 不写「他想」「他觉得」，情绪靠动作带出\n- 环境只给声音、温度、光线，不写比喻堆叠\n- 对话独立成段，前后各一句动作，不多写\n- 每段不超过三句，段落之间留白\n- 结尾停在一个具体的动作上，不做总结',
}

const SKILL_MD = `---
name: 海明威式短句
description: 用最少的形容词写最重的事，句子短，留白多
---

# 海明威式短句

- 主句尽量不超过十五个字
- 形容词能删就删，动词要准
- 用「和」连接，少用「因为所以」
- 情绪不直说，让读者从动作里读
- 一个场景只写一件事
`

function sse(res, text) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  })
  const chunks = text.match(/[\s\S]{1,6}/g) ?? []
  let i = 0
  const timer = setInterval(() => {
    if (i >= chunks.length) {
      clearInterval(timer)
      res.write('data: [DONE]\n\n')
      res.end()
      return
    }
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunks[i++] } }] })}\n\n`)
  }, 25)
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/skill.md')) {
    res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' })
    res.end(SKILL_MD)
    return
  }
  if (req.method === 'GET' && req.url.endsWith('/models')) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ data: [{ id: 'mock-writer' }, { id: 'mock-fast' }] }))
    return
  }
  if (req.method !== 'POST' || !req.url.includes('/chat/completions')) {
    res.writeHead(404).end()
    return
  }
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    const parsed = JSON.parse(body || '{}')
    const sys = parsed.messages?.find((m) => m.role === 'system')?.content ?? ''
    if (parsed.stream) {
      sse(res, PROSE)
      return
    }
    let payload = { text: '好的。' }
    if (sys.includes('设定档案管理员')) payload = MERGE
    else if (sys.includes('连续性审校')) payload = CHECK
    else if (sys.includes('责任编辑')) payload = EXTRACT
    else if (sys.includes('用词顾问')) payload = LEXICON
    else if (sys.includes('写作风格分析师')) payload = DISTILL
    else if (sys.includes('说明书')) payload = { description: '用最少的形容词写最重的事，句子短，留白多' }
    else payload = { text: '· 一句话：沈砚一行在白螺礁过夜。\n· 饭桌上的试探。\n· 钟停在同一个时刻。' }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }], usage: {} }))
  })
})

server.listen(PORT, '127.0.0.1', () => console.log('mock model on', PORT))
