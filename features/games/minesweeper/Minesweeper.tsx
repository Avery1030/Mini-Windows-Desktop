'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button, Input, closeModal, openModal } from '@/components/ui'
import { cn } from '@/lib/cn'
import { embeddedAppShell } from '@/lib/embeddedAppShell'
import { winChrome, winChromePressed, winChromeSunken } from '@/lib/winChrome'
import {
  ALL_DIFFICULTIES,
  Difficulty,
  clampCustom,
  configFor,
  getInitialGameState,
  MinesweeperGame,
  type GameState,
  type Position,
} from './minesweeper-game'
import { RecordsModalBody, WinRecordsBody } from './RecordsPanel'
import { boardKey, formatTime } from './records'
import { CELL_SIZE, paintBoard } from './render'
import { useMinesweeperStore } from './store'

const WIN_MODAL_ID = 'minesweeper-win'
const LOSE_MODAL_ID = 'minesweeper-lose'
const RECORDS_MODAL_ID = 'minesweeper-records'

function LedReadout({ value, label }: { value: number; label: string }) {
  const shown = Math.max(-99, Math.min(999, value))
  const text = shown < 0 ? `-${String(Math.abs(shown)).padStart(2, '0')}` : String(shown).padStart(3, '0')
  return (
    <div
      className='inline-flex h-8 min-w-[3.25rem] items-center justify-end px-1.5 tabular-nums text-[1.35rem] leading-none'
      style={{
        fontFamily: "'Seven Segmentiments', sans-serif",
        color: '#ff2020',
        backgroundColor: '#220000',
        boxShadow: 'inset 1px 1px 0 #000, inset -1px -1px 0 #804040',
      }}
      aria-label={`${label} ${value}`}
    >
      {text}
    </div>
  )
}

export function Minesweeper() {
  const t = useTranslations('minesweeper')
  const difficulty = useMinesweeperStore((s) => s.difficulty)
  const storedCustom = useMinesweeperStore((s) => s.custom)
  const recordsMap = useMinesweeperStore((s) => s.records)

  const [customInputs, setCustomInputs] = useState(storedCustom)
  const [state, setState] = useState<GameState>(() =>
    getInitialGameState(configFor(difficulty, storedCustom)),
  )
  const [hoveredCell, setHoveredCell] = useState<Nullable<Position>>(null)
  const [pressedCell, setPressedCell] = useState<Nullable<Position>>(null)

  const gameRef = useRef<Nullable<MinesweeperGame>>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const winShownRef = useRef(false)

  useEffect(() => {
    setCustomInputs(storedCustom)
  }, [storedCustom])

  useEffect(() => {
    const cfg = configFor(difficulty, storedCustom)
    if (!gameRef.current) {
      const game = new MinesweeperGame(cfg, setState)
      gameRef.current = game
      setState(game.getState())
      return
    }
    const cur = gameRef.current.getState()
    if (cur.rows === cfg.rows && cur.cols === cfg.cols && cur.mines === cfg.mines) return
    winShownRef.current = false
    gameRef.current.setDimensions(cfg.rows, cfg.cols, cfg.mines)
  }, [difficulty, storedCustom])

  useEffect(() => {
    return () => {
      gameRef.current?.destroy()
      gameRef.current = null
    }
  }, [])

  useEffect(() => {
    if (state.highlightCells.length === 0) return
    const id = window.setTimeout(() => gameRef.current?.clearHighlight(), 100)
    return () => window.clearTimeout(id)
  }, [state.highlightCells])

  const boardRows = state.board.length
  const boardCols = state.board[0]?.length ?? 0
  const highlightSet = useMemo(
    () => new Set(state.highlightCells.map((p) => `${p.row},${p.col}`)),
    [state.highlightCells],
  )
  const currentKey = boardKey(difficulty, { rows: state.rows, cols: state.cols, mines: state.mines })
  const best = recordsMap[currentKey]?.[0]?.elapsed ?? null

  const applyPreset = useCallback((d: Difficulty) => {
    winShownRef.current = false
    closeModal(WIN_MODAL_ID)
    closeModal(LOSE_MODAL_ID)
    useMinesweeperStore.getState().setDifficulty(d)
  }, [])

  const applyCustom = useCallback(() => {
    const next = clampCustom(customInputs.rows, customInputs.cols, customInputs.mines)
    setCustomInputs(next)
    winShownRef.current = false
    closeModal(WIN_MODAL_ID)
    closeModal(LOSE_MODAL_ID)
    const store = useMinesweeperStore.getState()
    store.setCustom(next)
    store.setDifficulty(Difficulty.Custom)
  }, [customInputs])

  const resetGame = useCallback(() => {
    winShownRef.current = false
    closeModal(WIN_MODAL_ID)
    closeModal(LOSE_MODAL_ID)
    gameRef.current?.reset()
    setHoveredCell(null)
    setPressedCell(null)
  }, [])

  const openRecords = useCallback(() => {
    closeModal(RECORDS_MODAL_ID)
    openModal({
      id: RECORDS_MODAL_ID,
      title: t('recordsTitle'),
      widthClassName: 'w-[min(380px,calc(100vw-2rem))]',
      content: <RecordsModalBody initialKey={currentKey} />,
      dismissible: true,
      showClose: true,
    })
  }, [currentKey, t])

  const getCellFromEvent = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return null
      const rect = canvas.getBoundingClientRect()
      const col = Math.floor((e.clientX - rect.left) / CELL_SIZE)
      const row = Math.floor((e.clientY - rect.top) / CELL_SIZE)
      if (row >= 0 && row < boardRows && col >= 0 && col < boardCols) return { row, col }
      return null
    },
    [boardRows, boardCols],
  )

  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return
      const pos = getCellFromEvent(e)
      if (pos) setPressedCell(pos)
    },
    [getCellFromEvent],
  )

  const handleCanvasMouseUp = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) {
        setPressedCell(null)
        return
      }
      const pos = getCellFromEvent(e)
      if (pos && pressedCell?.row === pos.row && pressedCell?.col === pos.col) {
        gameRef.current?.handleCellClick(pos.row, pos.col)
      }
      setPressedCell(null)
    },
    [getCellFromEvent, pressedCell],
  )

  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      const pos = getCellFromEvent(e)
      if (pos) gameRef.current?.handleRightClick(pos.row, pos.col)
    },
    [getCellFromEvent],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    paintBoard(canvas, state, {
      hovered: hoveredCell,
      pressed: pressedCell,
      highlight: highlightSet,
    })
  }, [state, hoveredCell, pressedCell, highlightSet])

  useEffect(() => {
    if (state.status !== 'won' && state.status !== 'lost') {
      if (state.status === 'idle' || state.status === 'playing') winShownRef.current = false
      return
    }
    if (winShownRef.current) return
    winShownRef.current = true

    if (state.status === 'won') {
      const result = useMinesweeperStore.getState().recordWin({
        difficulty,
        elapsed: state.elapsed,
        rows: state.rows,
        cols: state.cols,
        mines: state.mines,
      })
      openModal({
        id: WIN_MODAL_ID,
        title: t('wonTitle'),
        widthClassName: 'w-[min(380px,calc(100vw-2rem))]',
        content: (
          <WinRecordsBody
            elapsed={state.elapsed}
            rank={result.rank}
            records={result.records}
            highlightAt={result.current.at}
            board={{ rows: state.rows, cols: state.cols, mines: state.mines }}
          />
        ),
        dismissible: true,
        showClose: true,
        actions: [{ id: 'again', label: t('playAgain'), primary: true }],
        onClose: ({ actionId }) => {
          if (actionId === 'again') resetGame()
        },
      })
      return
    }

    openModal({
      id: LOSE_MODAL_ID,
      title: t('lostTitle'),
      content: t('lostHint', { time: formatTime(state.elapsed) }),
      dismissible: true,
      showClose: true,
      actions: [{ id: 'again', label: t('playAgain'), primary: true }],
      onClose: ({ actionId }) => {
        if (actionId === 'again') resetGame()
      },
    })
  }, [state.status, state.elapsed, state.rows, state.cols, state.mines, difficulty, t, resetGame])

  useEffect(() => {
    return () => {
      closeModal(WIN_MODAL_ID)
      closeModal(LOSE_MODAL_ID)
      closeModal(RECORDS_MODAL_ID)
    }
  }, [])

  const smiley = state.status === 'won' ? '😎' : state.status === 'lost' ? '😵' : pressedCell ? '😮' : '🙂'
  const boardPixelW = boardCols * CELL_SIZE
  const statusWidth = Math.max(boardPixelW + 8, 248)

  return (
    <div className={embeddedAppShell('flex min-h-0 flex-col bg-window text-on-chrome')}>
      <div className='flex w-full shrink-0 flex-wrap items-center justify-center gap-1.5 border-b border-chrome-dark px-2 py-1.5'>
        {ALL_DIFFICULTIES.map((d) => (
          <Button key={d} size='sm' active={difficulty === d} onClick={() => applyPreset(d)}>
            {t(d)}
          </Button>
        ))}
        <Button size='sm' onClick={openRecords}>
          {t('records')}
        </Button>
      </div>

      {difficulty === Difficulty.Custom && (
        <div className='flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-chrome-dark px-2 py-1.5'>
          <label className='flex items-center gap-1 text-[11px]'>
            {t('cols')}
            <Input
              size='sm'
              type='number'
              className='w-14 text-center'
              value={customInputs.cols}
              onChange={(e) => setCustomInputs((p) => ({ ...p, cols: Number(e.target.value) }))}
            />
          </label>
          <label className='flex items-center gap-1 text-[11px]'>
            {t('rows')}
            <Input
              size='sm'
              type='number'
              className='w-14 text-center'
              value={customInputs.rows}
              onChange={(e) => setCustomInputs((p) => ({ ...p, rows: Number(e.target.value) }))}
            />
          </label>
          <label className='flex items-center gap-1 text-[11px]'>
            {t('mines')}
            <Input
              size='sm'
              type='number'
              className='w-16 text-center'
              value={customInputs.mines}
              onChange={(e) => setCustomInputs((p) => ({ ...p, mines: Number(e.target.value) }))}
            />
          </label>
          <Button size='sm' onClick={applyCustom}>
            {t('apply')}
          </Button>
        </div>
      )}

      <div className='flex w-full shrink-0 flex-col items-center px-3 pt-2 pb-1'>
        <div
          className={cn(winChrome, 'flex items-center justify-between bg-chrome px-2 py-1.5')}
          style={{ width: statusWidth, maxWidth: '100%' }}
        >
          <LedReadout value={state.remainingMines} label={t('minesLeft')} />
          <button
            type='button'
            onClick={resetGame}
            className={cn(
              winChrome,
              'flex h-9 w-9 items-center justify-center bg-chrome text-2xl leading-none active:brightness-95',
              pressedCell && winChromePressed,
            )}
            title={t('restart')}
          >
            {smiley}
          </button>
          <LedReadout value={state.elapsed} label={t('time')} />
        </div>
      </div>

      <div className='flex min-h-0 min-w-0 flex-1 justify-center overflow-auto px-3 py-1'>
        <div className={cn(winChromeSunken, 'inline-block h-fit bg-chrome p-1')}>
          <canvas
            ref={canvasRef}
            width={boardPixelW}
            height={boardRows * CELL_SIZE}
            className='block cursor-default'
            role='img'
            aria-label={t('boardLabel')}
            onMouseDown={handleCanvasMouseDown}
            onMouseUp={handleCanvasMouseUp}
            onMouseMove={(e) => setHoveredCell(getCellFromEvent(e))}
            onMouseLeave={() => {
              setHoveredCell(null)
              setPressedCell(null)
            }}
            onContextMenu={handleCanvasContextMenu}
          />
        </div>
      </div>

      <p className='shrink-0 px-3 pt-1 pb-2 text-center text-[11px] text-muted'>
        {t(state.messageKey)}
        {best != null ? ` · ${t('bestTime')}: ${formatTime(best)}` : ''}
      </p>
    </div>
  )
}
