import { distToSegment, polygonOf, polylineClosed, pointInPolygon, textBounds } from './geom'
import { normalizeRect, type CadPoint, type CadShape } from './types'

export type CadBounds = { x: number; y: number; w: number; h: number }

function rectsIntersect(a: CadBounds, b: CadBounds): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function nearRectEdge(p: CadPoint, r: CadBounds, pad: number): boolean {
  const inX = p.x >= r.x - pad && p.x <= r.x + r.w + pad
  const inY = p.y >= r.y - pad && p.y <= r.y + r.h + pad
  if (!inX || !inY) return false
  return (
    Math.abs(p.x - r.x) <= pad ||
    Math.abs(p.x - (r.x + r.w)) <= pad ||
    Math.abs(p.y - r.y) <= pad ||
    Math.abs(p.y - (r.y + r.h)) <= pad
  )
}

function pointsBounds(pts: readonly CadPoint[]): CadBounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of pts) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

function nearPolyEdges(p: CadPoint, pts: readonly CadPoint[], pad: number, closed: boolean): boolean {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (a && b && distToSegment(p, a, b) <= pad) return true
  }
  if (closed && pts.length >= 2) {
    const a = pts[pts.length - 1]
    const b = pts[0]
    if (a && b && distToSegment(p, a, b) <= pad) return true
  }
  return false
}

export function shapeBounds(shape: CadShape): CadBounds {
  if (shape.type === 'line') {
    const x = Math.min(shape.x1, shape.x2)
    const y = Math.min(shape.y1, shape.y2)
    return { x, y, w: Math.abs(shape.x2 - shape.x1), h: Math.abs(shape.y2 - shape.y1) }
  }
  if (shape.type === 'rect') {
    return normalizeRect(shape.x, shape.y, shape.w, shape.h)
  }
  if (shape.type === 'circle') {
    return { x: shape.cx - shape.r, y: shape.cy - shape.r, w: shape.r * 2, h: shape.r * 2 }
  }
  if (shape.type === 'arc') {
    const pts = [
      { x: shape.cx + shape.r * Math.cos(shape.startAngle), y: shape.cy + shape.r * Math.sin(shape.startAngle) },
      { x: shape.cx + shape.r * Math.cos(shape.endAngle), y: shape.cy + shape.r * Math.sin(shape.endAngle) },
    ]
    const sweep = shape.endAngle - shape.startAngle <= 0 ? shape.endAngle - shape.startAngle + Math.PI * 2 : shape.endAngle - shape.startAngle
    const n = Math.max(4, Math.ceil((sweep / (Math.PI * 2)) * 16))
    for (let i = 1; i < n; i++) {
      const a = shape.startAngle + (sweep * i) / n
      pts.push({ x: shape.cx + shape.r * Math.cos(a), y: shape.cy + shape.r * Math.sin(a) })
    }
    return pointsBounds(pts)
  }
  if (shape.type === 'polygon') {
    return pointsBounds(polygonOf(shape))
  }
  if (shape.type === 'text') {
    return textBounds(shape.x, shape.y, shape.text, shape.fontSize)
  }
  return pointsBounds(shape.points)
}

export function unionBounds(shapes: readonly CadShape[]): Nullable<CadBounds> {
  if (shapes.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of shapes) {
    const b = shapeBounds(s)
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.w)
    maxY = Math.max(maxY, b.y + b.h)
  }
  if (!Number.isFinite(minX)) return null
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function boundsCenter(b: CadBounds): CadPoint {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}

/** 拾取缓冲（世界单位）：细线至少约 8px，并随线宽加宽 */
export function hitPadWorld(shape: CadShape, scale: number): number {
  const lw = shape.type === 'text' ? 1 : shape.lineWidth
  const px = Math.max(8, lw * 0.5 + 5)
  return px / Math.max(scale, 1e-6)
}

export function hitTestShape(shape: CadShape, p: CadPoint, hitPad: number): boolean {
  if (shape.type === 'line') {
    return distToSegment(p, { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }) <= hitPad
  }
  if (shape.type === 'rect') {
    const r = normalizeRect(shape.x, shape.y, shape.w, shape.h)
    if (shape.fill) {
      return p.x >= r.x - hitPad && p.x <= r.x + r.w + hitPad && p.y >= r.y - hitPad && p.y <= r.y + r.h + hitPad
    }
    return nearRectEdge(p, r, hitPad)
  }
  if (shape.type === 'circle') {
    const d = Math.hypot(p.x - shape.cx, p.y - shape.cy)
    if (shape.fill) return d <= shape.r + hitPad
    return Math.abs(d - shape.r) <= hitPad
  }
  if (shape.type === 'arc') {
    const d = Math.hypot(p.x - shape.cx, p.y - shape.cy)
    if (Math.abs(d - shape.r) > hitPad) return false
    const ang = Math.atan2(p.y - shape.cy, p.x - shape.cx)
    let sweep = shape.endAngle - shape.startAngle
    while (sweep <= 0) sweep += Math.PI * 2
    while (sweep > Math.PI * 2) sweep -= Math.PI * 2
    let da = ang - shape.startAngle
    while (da < -1e-10) da += Math.PI * 2
    while (da > Math.PI * 2) da -= Math.PI * 2
    return da <= sweep + 1e-6
  }
  if (shape.type === 'polygon') {
    const pts = polygonOf(shape)
    if (shape.fill && pointInPolygon(p, pts)) return true
    return nearPolyEdges(p, pts, hitPad, true)
  }
  if (shape.type === 'text') {
    const b = textBounds(shape.x, shape.y, shape.text, shape.fontSize)
    return p.x >= b.x - hitPad && p.x <= b.x + b.w + hitPad && p.y >= b.y - hitPad && p.y <= b.y + b.h + hitPad
  }
  if (shape.fill && polylineClosed(shape) && pointInPolygon(p, shape.points)) return true
  return nearPolyEdges(p, shape.points, hitPad, Boolean(shape.closed))
}

/** 从上往下（后绘制优先）点选 */
export function pickShape(shapes: readonly CadShape[], p: CadPoint, scale: number): Nullable<CadShape> {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]
    if (s && hitTestShape(s, p, hitPadWorld(s, scale))) return s
  }
  return null
}

export function shapesInMarquee(shapes: readonly CadShape[], marquee: CadBounds): string[] {
  const box = normalizeRect(marquee.x, marquee.y, marquee.w, marquee.h)
  if (box.w < 1e-6 && box.h < 1e-6) return []
  return shapes.filter((s) => rectsIntersect(shapeBounds(s), box)).map((s) => s.id)
}
