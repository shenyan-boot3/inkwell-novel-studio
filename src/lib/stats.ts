export interface DailyPoint {
  date: string
  words: number
}

const KEY = 'inkwell-daily'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function loadDaily(): DailyPoint[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as DailyPoint[]) : []
    return Array.isArray(parsed) ? parsed.slice(-60) : []
  } catch {
    return []
  }
}

/** 记录当天的全书字数快照，用来画日更曲线 */
export function recordDaily(total: number) {
  if (!total) return
  const list = loadDaily()
  const day = today()
  const last = list[list.length - 1]
  if (last && last.date === day) last.words = Math.max(last.words, total)
  else list.push({ date: day, words: total })
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-60)))
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 把快照序列换算成「当天新增」 */
export function dailyDeltas(points: DailyPoint[]): DailyPoint[] {
  return points.map((p, i) => ({
    date: p.date,
    words: i === 0 ? 0 : Math.max(0, p.words - points[i - 1].words),
  }))
}
