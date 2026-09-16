/**
 * CAD 图元与文档模型。
 * 新图元 / 线型均为可选字段，旧版 cadjson 缺省即可打开。
 */

export const CAD_EXT = 'cadjson'
export const CAD_DIR = '/Documents'
export const CAD_MIME = 'application/json'
export const CAD_VERSION = 1 as const
export const MAX_HISTORY = 50
export const MAX_SHAPES = 4000
export const MIN_SCALE = 0.08
export const MAX_SCALE = 64
/** 标尺厚度（CSS 像素） */
export const RULER_SIZE = 22
/** 对象捕捉屏幕半径 */
export const SNAP_PX = 10

export type CadTool =
  | 'select'
  | 'line'
  | 'rect'
  | 'circle'
  | 'polyline'
  | 'arc'
  | 'polygon'
  | 'text'
  | 'rotate'
  | 'mirror'

export type CadLineType = 'solid' | 'dash' | 'dashdot'

export type CadSnapKind = 'end' | 'mid' | 'center' | 'int' | 'grid'

export interface CadPoint {
  x: number
  y: number
}

interface CadStroke {
  color: string
  lineWidth: number
  lineType?: CadLineType
}

export interface CadLine extends CadStroke {
  type: 'line'
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface CadRect extends CadStroke {
  type: 'rect'
  id: string
  x: number
  y: number
  w: number
  h: number
  fill: boolean
}

export interface CadCircle extends CadStroke {
  type: 'circle'
  id: string
  cx: number
  cy: number
  r: number
  fill: boolean
}

export interface CadPolyline extends CadStroke {
  type: 'polyline'
  id: string
  points: CadPoint[]
  closed?: boolean
  fill?: boolean
}

export interface CadArc extends CadStroke {
  type: 'arc'
  id: string
  cx: number
  cy: number
  r: number
  startAngle: number
  endAngle: number
}

export interface CadPolygon extends CadStroke {
  type: 'polygon'
  id: string
  cx: number
  cy: number
  r: number
  sides: number
  rotation: number
  fill: boolean
}

export interface CadText {
  type: 'text'
  id: string
  x: number
  y: number
  text: string
  fontSize: number
  color: string
}

export type CadShape = CadLine | CadRect | CadCircle | CadPolyline | CadArc | CadPolygon | CadText

export type CadDocument = {
  version: typeof CAD_VERSION
  shapes: CadShape[]
}

/** 相机：世界坐标中绘图区左下角，scale 为「屏幕像素 / 世界单位」 */
export type CadCamera = {
  x: number
  y: number
  scale: number
}

export type CadViewSize = {
  width: number
  height: number
}

export type CadStyleState = {
  color: string
  lineWidth: number
  fill: boolean
  lineType: CadLineType
  polygonSides: number
  fontSize: number
}

export type CadCursor = {
  x: number
  y: number
  snap?: CadSnapKind
}

/** 绘制预览（世界坐标） */
export type CadDraft =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'polyline'; points: CadPoint[]; hover: Nullable<CadPoint> }
  | { kind: 'arc'; cx: number; cy: number; r: number; startAngle: number; endAngle: number; stage: 1 | 2 }
  | { kind: 'polygon'; cx: number; cy: number; r: number; sides: number; rotation: number }
  | { kind: 'mirror'; a: CadPoint; b: CadPoint }
  | { kind: 'rotate'; cx: number; cy: number; x2: number; y2: number }
  | { kind: 'marquee'; x: number; y: number; w: number; h: number }

export const DEFAULT_STYLE: CadStyleState = {
  color: '#000000',
  lineWidth: 2,
  fill: false,
  lineType: 'solid',
  polygonSides: 6,
  fontSize: 16,
}

export const DEFAULT_CAMERA: CadCamera = {
  x: -40,
  y: -40,
  scale: 2,
}

export const CAD_PALETTE = [
  '#000000',
  '#808080',
  '#800000',
  '#ff0000',
  '#808000',
  '#ffff00',
  '#008000',
  '#00ff00',
  '#008080',
  '#00ffff',
  '#000080',
  '#0000ff',
  '#800080',
  '#ff00ff',
  '#c0c0c0',
  '#ffffff',
] as const

export const CAD_LINE_WIDTHS = [1, 2, 3, 4, 6, 8] as const
export const CAD_LINE_TYPES: CadLineType[] = ['solid', 'dash', 'dashdot']
export const CAD_POLYGON_SIDES = [3, 4, 5, 6, 8, 12] as const
export const CAD_FONT_SIZES = [10, 12, 14, 16, 20, 24, 32, 48] as const

export const CAD_TOOL_LABEL = {
  select: 'toolSelect',
  line: 'toolLine',
  rect: 'toolRect',
  circle: 'toolCircle',
  polyline: 'toolPolyline',
  arc: 'toolArc',
  polygon: 'toolPolygon',
  text: 'toolText',
  rotate: 'toolRotate',
  mirror: 'toolMirror',
} as const

export function createShapeId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export function cloneShapes(shapes: readonly CadShape[]): CadShape[] {
  return shapes.map((s) => {
    if (s.type === 'polyline') return { ...s, points: s.points.map((p) => ({ ...p })) }
    return { ...s }
  })
}

export function normalizeRect(x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  let nx = x
  let ny = y
  let nw = w
  let nh = h
  if (nw < 0) {
    nx += nw
    nw = -nw
  }
  if (nh < 0) {
    ny += nh
    nh = -nh
  }
  return { x: nx, y: ny, w: nw, h: nh }
}

export function resolveLineType(v: unknown): CadLineType {
  return v === 'dash' || v === 'dashdot' ? v : 'solid'
}

/** 屏幕像素虚线；随线宽略放大 */
export function dashPattern(lineType: CadLineType | undefined, lineWidth: number): number[] {
  const t = resolveLineType(lineType)
  const s = Math.max(1, lineWidth)
  if (t === 'dash') return [6 * s, 4 * s]
  if (t === 'dashdot') return [8 * s, 3 * s, 1.5 * s, 3 * s]
  return []
}

export function strokeStyleOf(shape: CadShape): { color: string; lineWidth: number; lineType?: CadLineType } {
  if (shape.type === 'text') return { color: shape.color, lineWidth: 1 }
  return { color: shape.color, lineWidth: shape.lineWidth, lineType: shape.lineType }
}

export function translateShape(shape: CadShape, dx: number, dy: number): CadShape {
  if (shape.type === 'line') {
    return { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy }
  }
  if (shape.type === 'rect') {
    return { ...shape, x: shape.x + dx, y: shape.y + dy }
  }
  if (shape.type === 'circle' || shape.type === 'arc' || shape.type === 'polygon') {
    return { ...shape, cx: shape.cx + dx, cy: shape.cy + dy }
  }
  if (shape.type === 'text') {
    return { ...shape, x: shape.x + dx, y: shape.y + dy }
  }
  return { ...shape, points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
}
