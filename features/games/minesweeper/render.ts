import type { Cell, GameState, Position } from './minesweeper-game'

export const CELL_SIZE = 24

const NUMBER_COLORS: Record<number, string> = {
  1: '#0000ff',
  2: '#008200',
  3: '#ff0000',
  4: '#000084',
  5: '#840000',
  6: '#008284',
  7: '#000000',
  8: '#848484',
}

export type PaintOpts = {
  hovered: Nullable<Position>
  pressed: Nullable<Position>
  highlight: Set<string>
}

function bevelRaised(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x + 1, y + s - 1)
  ctx.lineTo(x + 1, y + 1)
  ctx.lineTo(x + s - 1, y + 1)
  ctx.stroke()
  ctx.strokeStyle = '#808080'
  ctx.beginPath()
  ctx.moveTo(x + s - 1, y + 1)
  ctx.lineTo(x + s - 1, y + s - 1)
  ctx.lineTo(x + 1, y + s - 1)
  ctx.stroke()
}

function bevelSunken(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.strokeStyle = '#808080'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x + 1, y + s)
  ctx.lineTo(x + 1, y + 1)
  ctx.lineTo(x + s, y + 1)
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.beginPath()
  ctx.moveTo(x + s - 1, y + 1)
  ctx.lineTo(x + s - 1, y + s - 1)
  ctx.lineTo(x + 1, y + s - 1)
  ctx.stroke()
}

function drawMine(ctx: CanvasRenderingContext2D, x: number, y: number, exploded: boolean): void {
  const s = CELL_SIZE
  const cx = x + s / 2
  const cy = y + s / 2
  const radius = s * 0.26
  const spikeLen = s * 0.13

  if (exploded) {
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(x, y, s, s)
    ctx.strokeStyle = '#808080'
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
  }

  ctx.fillStyle = '#000'
  ctx.strokeStyle = '#000'
  ctx.lineWidth = 1.4
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + (radius + spikeLen) * Math.cos(a), cy + (radius + spikeLen) * Math.sin(a))
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(cx - radius * 0.32, cy - radius * 0.32, radius * 0.28, 0, Math.PI * 2)
  ctx.fill()
}

function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const s = CELL_SIZE
  const poleX = x + s * 0.62
  ctx.strokeStyle = '#000'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(poleX, y + s * 0.22)
  ctx.lineTo(poleX, y + s * 0.72)
  ctx.stroke()
  ctx.fillStyle = '#000'
  ctx.fillRect(x + s * 0.32, y + s * 0.72, s * 0.42, 2)
  ctx.fillStyle = '#e00'
  ctx.beginPath()
  ctx.moveTo(poleX, y + s * 0.22)
  ctx.lineTo(x + s * 0.22, y + s * 0.38)
  ctx.lineTo(poleX, y + s * 0.52)
  ctx.closePath()
  ctx.fill()
}

function drawWrongFlag(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawFlag(ctx, x, y)
  ctx.strokeStyle = '#000'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x + 5, y + 5)
  ctx.lineTo(x + CELL_SIZE - 5, y + CELL_SIZE - 5)
  ctx.moveTo(x + CELL_SIZE - 5, y + 5)
  ctx.lineTo(x + 5, y + CELL_SIZE - 5)
  ctx.stroke()
}

function paintCell(
  ctx: CanvasRenderingContext2D,
  cell: Cell,
  state: GameState,
  x: number,
  y: number,
  opts: PaintOpts,
): void {
  const s = CELL_SIZE
  const key = `${cell.row},${cell.col}`
  const highlighted = opts.highlight.has(key)
  const hovered = opts.hovered?.row === cell.row && opts.hovered?.col === cell.col
  const pressed = opts.pressed?.row === cell.row && opts.pressed?.col === cell.col
  const wrongFlag = state.status === 'lost' && cell.isFlagged && !cell.isMine
  const revealed = cell.isRevealed

  if (revealed) {
    ctx.fillStyle = '#bdbdbd'
    ctx.fillRect(x, y, s, s)
    ctx.strokeStyle = '#808080'
    ctx.lineWidth = 1
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
  } else if (highlighted || pressed) {
    ctx.fillStyle = '#b0b0b0'
    ctx.fillRect(x, y, s, s)
    bevelSunken(ctx, x, y, s)
  } else {
    ctx.fillStyle = hovered ? '#d4d4d4' : '#c0c0c0'
    ctx.fillRect(x, y, s, s)
    bevelRaised(ctx, x, y, s)
  }

  if (revealed) {
    if (cell.isMine) {
      const exploded = state.explodedCell?.row === cell.row && state.explodedCell?.col === cell.col
      drawMine(ctx, x, y, exploded)
    } else if (cell.adjacentMines > 0) {
      const color = NUMBER_COLORS[cell.adjacentMines] ?? '#000'
      ctx.font = 'bold 15px Tahoma, "MS Sans Serif", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = color
      ctx.fillText(String(cell.adjacentMines), x + s / 2, y + s / 2 + 0.5)
    }
    return
  }

  if (wrongFlag) {
    drawWrongFlag(ctx, x, y)
    return
  }
  if (cell.isFlagged) drawFlag(ctx, x, y)
}

export function paintBoard(canvas: HTMLCanvasElement, state: GameState, opts: PaintOpts): void {
  const rows = state.board.length
  const cols = state.board[0]?.length ?? 0
  if (rows === 0 || cols === 0) return

  const dpr = window.devicePixelRatio ?? 1
  const w = cols * CELL_SIZE
  const h = rows * CELL_SIZE
  canvas.width = w * dpr
  canvas.height = h * dpr
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  for (let r = 0; r < rows; r++) {
    const row = state.board[r]
    if (!row) continue
    for (let c = 0; c < cols; c++) {
      const cell = row[c]
      if (!cell) continue
      paintCell(ctx, cell, state, c * CELL_SIZE, r * CELL_SIZE, opts)
    }
  }
}
