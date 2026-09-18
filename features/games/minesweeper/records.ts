import {
  Difficulty,
  RANKED_DIFFICULTIES,
  type BoardConfig,
} from './minesweeper-game'

export const TOP_RECORDS = 5

export type MinesweeperTimeRecord = {
  elapsed: number
  at: number
  rows: number
  cols: number
  mines: number
}

export type MinesweeperRecordsMap = Record<string, MinesweeperTimeRecord[]>

export type RecordWinResult = {
  rank: Nullable<number>
  records: MinesweeperTimeRecord[]
  current: MinesweeperTimeRecord
}

export function emptyRecords(): MinesweeperRecordsMap {
  const out: MinesweeperRecordsMap = {}
  for (const d of RANKED_DIFFICULTIES) out[d] = []
  return out
}

export function boardKey(difficulty: Difficulty, config: BoardConfig): string {
  if (difficulty !== Difficulty.Custom) return difficulty
  return `custom:${config.rows}x${config.cols}x${config.mines}`
}

export function parseCustomKey(key: string): Nullable<BoardConfig> {
  const m = /^custom:(\d+)x(\d+)x(\d+)$/.exec(key)
  if (!m) return null
  return { rows: Number(m[1]), cols: Number(m[2]), mines: Number(m[3]) }
}

function isTimeRecord(v: unknown): v is MinesweeperTimeRecord {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    typeof o.elapsed === 'number' &&
    Number.isFinite(o.elapsed) &&
    o.elapsed >= 0 &&
    typeof o.at === 'number' &&
    Number.isFinite(o.at) &&
    typeof o.rows === 'number' &&
    typeof o.cols === 'number' &&
    typeof o.mines === 'number'
  )
}

export function compareRecords(a: MinesweeperTimeRecord, b: MinesweeperTimeRecord): number {
  if (a.elapsed !== b.elapsed) return a.elapsed - b.elapsed
  return a.at - b.at
}

export function normalizeRecords(raw: unknown): MinesweeperRecordsMap {
  const out = emptyRecords()
  if (!raw || typeof raw !== 'object') return out
  const rec = raw as Record<string, unknown>
  for (const [key, list] of Object.entries(rec)) {
    if (!Array.isArray(list)) continue
    if (key !== Difficulty.Custom && !RANKED_DIFFICULTIES.includes(key as (typeof RANKED_DIFFICULTIES)[number]) && !parseCustomKey(key)) {
      continue
    }
    if (key === Difficulty.Custom) continue
    out[key] = list.filter(isTimeRecord).sort(compareRecords).slice(0, TOP_RECORDS)
  }
  return out
}

export function insertRecord(list: MinesweeperTimeRecord[], next: MinesweeperTimeRecord): RecordWinResult {
  const merged = [...list, next].sort(compareRecords).slice(0, TOP_RECORDS)
  const rankIndex = merged.findIndex((r) => r.at === next.at)
  return {
    rank: rankIndex >= 0 ? rankIndex + 1 : null,
    records: merged,
    current: next,
  }
}

export function formatTime(sec: number): string {
  const n = Math.max(0, Math.floor(sec))
  const m = Math.floor(n / 60)
  const s = n % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
