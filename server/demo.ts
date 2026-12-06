import fs from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_META, type ProjectMeta } from './types.js'
import { activePaths, countWords, uid, writeMeta } from './store.js'

const CH1 = `入夜以后，雾从海面上推上来，先吞掉灯塔，再吞掉码头的桅杆，最后贴到窗玻璃上，把整条街按成一片灰白。

沈砚把煤油灯芯拧到最低，桌上那张潮得发软的航海图还是没有干。图上用铅笔圈出的地方叫白螺礁，圈了三次，一次比一次用力，纸都快被划破。

“你确定是那儿？”阿棠站在门口，没进来。她身上那件男式外套沾了盐霜，袖口结着细小的白粒。

“不确定。”沈砚把图折起来，“但雾港只有一个地方，船进去三天不出来，出来的人又说自己只走了一夜。”

阿棠沉默了一会儿，抬手把门带上。门轴响了一声，很轻，像有人在屋外也替他们关了一次。

“那就去看看。”她说，“反正这镇上也没有别的路可走了。”

窗外，雾里传来一声汽笛，长得不像船该有的声音。`;

const CH2 = `天没亮他们就上了船。

船是老的，木头发黑，船帮上补过七八块铁皮。船老大姓吴，缺半只耳朵，说话时总把脸偏过来，让人看他那只完整的耳朵。

“白螺礁不兴白天去。”吴老大说，“白天看得见，看得见就回不来。”

阿棠问为什么。他没答，只把一捆湿麻绳甩到甲板上，绳头散开，像一摊没收拾干净的头发。

沈砚蹲在船头，把手伸进水里试了试。水是温的，比空气暖。这个季节的海水不该这么暖。他把手抽出来，指尖浮着一层极细的白灰，搓两下就没了。

“你摸到什么了？”阿棠问。

“不知道。”他把手在裤子上擦了擦，“像纸烧完的那种灰。”

雾越来越厚。船走了大约两个钟头，罗盘针开始原地打转，转得很慢，像一个犹豫的人。

吴老大把舵交给伙计，自己走到船尾，点了一锅烟。火光只亮了一下，就被雾吃掉了。`;

const CH3 = `白螺礁不是礁。

船靠上去的时候，沈砚才看清那是一整片屋脊，从水里长出来，密密地挤着，瓦是青的，墙是白的，没有一扇窗亮着灯。

“这地方有人住过。”阿棠的声音很低。

“住过。”吴老大在他们身后说，“现在也住。”

他把船拴在一根石桩上。石桩上有绳痕，很深，一道压着一道，看得出很多年里，有很多条船在这里拴过。

三人踩着湿滑的石阶往上走。台阶尽头是一条街，街面干净得反常，没有落叶，没有积水，连一只死掉的螺壳都没有。两边的门都关着，门环擦得发亮。

沈砚伸手去推最近的一扇门。门没锁，开了一条缝，里面黑着，有一股很淡的、烧过纸的味道。

“别进去。”阿棠抓住他的手腕。

就在这时，街的另一头传来脚步声。不快，一下一下，踩在水上，声音很稳。

雾里走出一个人影，穿的是几十年前的式样，头发梳得整整齐齐。他走到离他们十步远的地方停下，抬起脸，笑了一下。

“你们来得比上一批早。”他说，“饭还没好。”`;

export async function seedDemo(): Promise<ProjectMeta> {
  const { chaptersDir } = await activePaths()
  const now = Date.now()
  // 清掉当前书里的旧草稿，避免示例与真实项目混在一起（其它书不受影响）
  try {
    const old = await fs.readdir(chaptersDir)
    for (const f of old) if (f.endsWith('.json')) await fs.rm(path.join(chaptersDir, f), { force: true })
  } catch {
    /* 目录为空 */
  }
  const meta: ProjectMeta = {
    ...DEFAULT_META,
    title: '雾港手记',
    subtitle: '白螺礁上没有活人，也没有死人',
    genre: '悬疑',
    template: 'mystery',
    pov: '第三人称限知',
    tone: '冷峻、潮湿、克制',
    premise:
      '民国年间，靠海吃饭的沈砚为查清父亲失踪的真相，带着同伴阿棠登上传说中进得去出不来的白螺礁。他要的答案藏在岛上那群"还在过日子"的人身上，而每问一次，他就更接近成为他们中的一个。',
    nextOutline: `沈砚一行在雾中登上白螺礁，被一个自称"等他们很久"的人迎进屋里吃饭。
· 饭桌上三人试探对方的来历，对方答得滴水不漏，却总把年份说错。
· 阿棠发现屋里所有钟都停在同一个时刻。
· 夜里沈砚独自出门，看见街上每一扇门后都亮着一盏灯，只有他们住的那间黑着。
· 钩子：他回头时，来时的石阶不见了。`,
    memory: [
      {
        id: uid(),
        kind: '人物',
        title: '沈砚',
        text: '二十六岁，前海关测绘员，父亲三年前在白螺礁失踪。话少，遇事先量再动，习惯把手伸进水里试温度。',
        tags: ['主角', '测绘', '父亲'],
        pinned: true,
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '人物',
        title: '阿棠',
        text: '二十二岁，跑单帮出身，穿男式外套。胆子比沈砚大，判断比他快，两人之间有过一次没说破的旧事。',
        tags: ['同伴', '阿棠'],
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '人物',
        title: '吴老大',
        text: '船老大，缺半只耳朵，说话时把脸偏过来。知道白螺礁的规矩，但只肯说一半。',
        tags: ['船老大', '雾港'],
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '地点',
        title: '白螺礁',
        text: '不是礁，是一整片从水里长出来的屋脊。街面干净得反常，门环擦得发亮，雾里始终有烧纸味。',
        tags: ['核心场景', '岛'],
        pinned: true,
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '地点',
        title: '雾港',
        text: '沈砚与阿棠出发的渔镇，入夜起雾，汽笛声长而低。镇上人说：船进去三天不出，出来的人只记得走了一夜。',
        tags: ['起点'],
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '设定',
        title: '白螺礁的时间',
        text: '岛上的人对年份的记忆是错的；屋里所有钟停在同一个时刻。进岛的船罗盘会原地打转。',
        tags: ['规则', '时间'],
        pinned: true,
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '物品',
        title: '父亲的航海图',
        text: '潮得发软，白螺礁被铅笔圈了三次。沈砚父亲留下的唯一线索。',
        tags: ['线索', '图'],
        updatedAt: now,
      },
      {
        id: uid(),
        kind: '伏笔',
        title: '水里的白灰',
        text: '白螺礁附近海水是温的，手抽出来会沾一层极细白灰，像纸烧完的灰。尚未解释。',
        tags: ['伏笔', '白灰'],
        updatedAt: now,
      },
    ],
    atlas: {
      places: [
        { id: uid(), name: '雾港码头', region: '镇东', note: '木栈桥，夜里起雾，汽笛从这里传来。', x: 22, y: 68 },
        { id: uid(), name: '白螺礁', region: '外海', note: '一整片屋脊，街面干净，门环发亮。', x: 62, y: 34 },
        { id: uid(), name: '沈砚的屋子', region: '雾港老街', note: '煤油灯、潮掉的航海图，门轴会响一声。', x: 34, y: 46 },
      ],
      characters: [
        { id: uid(), name: '沈砚', role: '主角', traits: '话少，先量再动；对父亲的失踪既想查清又怕查清。', color: '#bf5f3c' },
        { id: uid(), name: '阿棠', role: '同伴', traits: '胆大心细，嘴上不饶人，护着沈砚的方式是替他做决定。', color: '#2f6b62' },
        { id: uid(), name: '吴老大', role: '船老大', traits: '把脸偏过来跟人说话，知道规矩但只说一半，收钱时手很稳。', color: '#a67c2e' },
      ],
    },
    chapters: [],
    settings: {
      ...DEFAULT_META.settings,
      fontFamily: 'serif',
      fontSize: 19,
      lineHeight: 2.05,
      theme: 'light',
      targetWords: 120000,
      wordsPerChapter: 2500,
    },
    updatedAt: now,
  }

  const rows = [
    { title: '第一章 雾从海上来', content: CH1 },
    { title: '第二章 白螺礁不兴白天去', content: CH2 },
    { title: '第三章 饭还没好', content: CH3 },
  ]

  for (const row of rows) {
    const id = uid()
    await fs.writeFile(path.join(chaptersDir, `${id}.json`), JSON.stringify({ id, ...row, updatedAt: now }, null, 2), 'utf8')
    meta.chapters.push({ id, title: row.title, words: countWords(row.content), createdAt: now, updatedAt: now })
  }

  return writeMeta(meta)
}
