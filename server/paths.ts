import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** 仓库根目录 */
export const ROOT = path.resolve(here, '..')

/** 数据目录：项目元信息 + 章节草稿 */
export const DATA_DIR = process.env.INKWELL_DATA
  ? path.resolve(process.env.INKWELL_DATA)
  : path.join(ROOT, 'data')

export const CHAPTERS_DIR = path.join(DATA_DIR, 'chapters')
export const META_FILE = path.join(DATA_DIR, 'project.json')

/** 默认导出目录（可在界面里改） */
export const DEFAULT_TEXT_DIR = process.env.INKWELL_TEXT_DIR || '正文'
