import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { STORAGE_KEYS, appStorage } from '@/lib/storage'
import {
  Difficulty,
  PRESETS,
  clampCustom,
  isDifficulty,
  type BoardConfig,
} from './minesweeper-game'
import {
  boardKey,
  emptyRecords,
  insertRecord,
  normalizeRecords,
  type MinesweeperRecordsMap,
  type RecordWinResult,
} from './records'

export type MinesweeperPersistState = {
  difficulty: Difficulty
  custom: BoardConfig
  records: MinesweeperRecordsMap
}

interface MinesweeperActions {
  setDifficulty: (d: Difficulty) => void
  setCustom: (custom: BoardConfig) => void
  recordWin: (entry: { difficulty: Difficulty; elapsed: number; rows: number; cols: number; mines: number }) => RecordWinResult
}

export type MinesweeperStore = MinesweeperPersistState & MinesweeperActions

export const useMinesweeperStore = create<MinesweeperStore>()(
  persist(
    (set, get) => ({
      difficulty: Difficulty.Basic,
      custom: { rows: 32, cols: 32, mines: 250 },
      records: emptyRecords(),

      setDifficulty: (difficulty) => set({ difficulty }),

      setCustom: (custom) => set({ custom: clampCustom(custom.rows, custom.cols, custom.mines) }),

      recordWin: (entry) => {
        const cfg = { rows: entry.rows, cols: entry.cols, mines: entry.mines }
        const key = boardKey(entry.difficulty, cfg)
        const next = {
          elapsed: Math.max(0, Math.floor(entry.elapsed)),
          at: Date.now(),
          rows: cfg.rows,
          cols: cfg.cols,
          mines: cfg.mines,
        }
        const result = insertRecord(get().records[key] ?? [], next)
        set((s) => ({ records: { ...s.records, [key]: result.records } }))
        return result
      },
    }),
    {
      name: STORAGE_KEYS.minesweeper,
      version: 1,
      storage: createJSONStorage(() => appStorage.createStateStorage()),
      partialize: (s) => ({
        difficulty: s.difficulty,
        custom: s.custom,
        records: s.records,
      }),
      migrate: (persisted) => {
        const raw = (persisted ?? {}) as Partial<MinesweeperPersistState>
        const custom = raw.custom
          ? clampCustom(raw.custom.rows, raw.custom.cols, raw.custom.mines)
          : { ...PRESETS[Difficulty.Fullscreen] }
        return {
          difficulty: isDifficulty(raw.difficulty) ? raw.difficulty : Difficulty.Basic,
          custom,
          records: normalizeRecords(raw.records),
        }
      },
    },
  ),
)
