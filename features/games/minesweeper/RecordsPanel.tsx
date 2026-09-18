'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Select } from '@/components/ui'
import { cn } from '@/lib/cn'
import { winChromeSunken } from '@/lib/winChrome'
import {
  Difficulty,
  RANKED_DIFFICULTIES,
  PRESETS,
  type BoardConfig,
} from './minesweeper-game'
import { TOP_RECORDS, formatTime, parseCustomKey, type MinesweeperTimeRecord } from './records'
import { useMinesweeperStore } from './store'

type RecordsTableProps = {
  records: MinesweeperTimeRecord[]
  highlightAt?: number
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn(winChromeSunken, 'flex min-w-0 flex-1 flex-col gap-0.5 bg-field px-2 py-1.5')}>
      <span className='text-[10px] leading-none text-muted'>{label}</span>
      <span className='truncate text-[13px] font-bold tabular-nums leading-tight'>{value}</span>
    </div>
  )
}

function RecordsTable({ records, highlightAt }: RecordsTableProps) {
  const t = useTranslations('minesweeper')
  const slots: Array<Nullable<MinesweeperTimeRecord>> = Array.from({ length: TOP_RECORDS }, (_, i) => records[i] ?? null)

  return (
    <div className={cn(winChromeSunken, 'overflow-hidden bg-field')}>
      <table className='w-full table-fixed border-collapse text-[12px]'>
        <colgroup>
          <col className='w-[22%]' />
          <col className='w-[38%]' />
          <col className='w-[40%]' />
        </colgroup>
        <thead>
          <tr className='border-b border-chrome-dark bg-chrome text-muted'>
            <th className='px-2 py-1.5 text-center font-normal'>{t('recordsRank')}</th>
            <th className='px-2 py-1.5 text-right font-normal'>{t('recordsTime')}</th>
            <th className='px-2 py-1.5 text-right font-normal'>{t('recordsBoard')}</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((row, i) => {
            const rank = i + 1
            const active = row != null && highlightAt != null && row.at === highlightAt
            return (
              <tr
                key={row?.at ?? `empty-${rank}`}
                className={cn(
                  'tabular-nums',
                  active && 'bg-[var(--window-title-active)] text-[var(--window-title-text)]',
                )}
              >
                <td className='px-2 py-1.5 text-center'>{rank}</td>
                <td className={cn('px-2 py-1.5 text-right', !row && 'text-muted')}>
                  {row ? formatTime(row.elapsed) : '—'}
                </td>
                <td className={cn('px-2 py-1.5 text-right', !row && 'text-muted')}>
                  {row ? `${row.cols}×${row.rows} · ${row.mines}` : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function WinRecordsBody({
  elapsed,
  rank,
  records,
  highlightAt,
  board,
}: {
  elapsed: number
  rank?: Nullable<number>
  records: MinesweeperTimeRecord[]
  highlightAt?: number
  board: BoardConfig
}) {
  const t = useTranslations('minesweeper')
  return (
    <div className='flex flex-col gap-2.5 whitespace-normal'>
      <div className='flex gap-1.5'>
        <StatCell label={t('recordsTime')} value={formatTime(elapsed)} />
        <StatCell label={t('recordsBoard')} value={`${board.cols}×${board.rows} · ${board.mines}`} />
      </div>
      {rank !== undefined &&
        (rank != null ? (
          <p className='text-[12px] font-bold text-[var(--window-title-active)]'>{t('newRecord', { rank })}</p>
        ) : (
          <p className='text-[12px] text-muted'>{t('recordsMissed')}</p>
        ))}
      <div className='flex flex-col gap-1'>
        <p className='text-[11px] text-muted'>{t('recordsBoardTitle')}</p>
        <RecordsTable records={records} highlightAt={highlightAt} />
      </div>
    </div>
  )
}

export function RecordsModalBody({ initialKey }: { initialKey: string }) {
  const t = useTranslations('minesweeper')
  const recordsMap = useMinesweeperStore((s) => s.records)
  const [view, setView] = useState(initialKey)

  const options = useMemo(() => {
    const customKeys = Object.keys(recordsMap)
      .filter((k) => parseCustomKey(k))
      .sort()
    const keys = [...RANKED_DIFFICULTIES.map(String), ...customKeys]
    if (!keys.includes(initialKey)) keys.push(initialKey)
    return keys.map((key) => {
      if (key === Difficulty.Custom) {
        return { value: key, label: t('custom') }
      }
      const preset = RANKED_DIFFICULTIES.find((d) => d === key)
      if (preset) {
        const p = PRESETS[preset]
        return { value: key, label: `${t(preset)} · ${p.cols}×${p.rows}` }
      }
      const parsed = parseCustomKey(key)
      if (parsed) {
        return { value: key, label: `${t('custom')} · ${parsed.cols}×${parsed.rows} · ${parsed.mines}` }
      }
      return { value: key, label: key }
    })
  }, [recordsMap, initialKey, t])

  const list = recordsMap[view] ?? []

  return (
    <div className='flex flex-col gap-2.5 whitespace-normal'>
      <Select
        size='sm'
        className='w-full'
        aria-label={t('difficulty')}
        value={view}
        options={options}
        onValueChange={setView}
      />
      <RecordsTable records={list} />
    </div>
  )
}
