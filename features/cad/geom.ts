import { normalizeRect, type CadPoint, type CadPolygon, type CadPolyline, type CadRect, type CadShape } from './types'

export function almostSame(a: CadPoint, b: CadPoint, eps = 1e-4): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < eps
}

export function midPoint(a: CadPoint, b: CadPoint): CadPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function atan2Point(from: CadPoint, to: CadPoint): number {
  return Math.atan2(to.y - from.y, to.x - from.x)
}

export function pointOnCircle(cx: number, cy: number, r: number, angle: number): CadPoint {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) }
}

/** 将角差归一到 (0, 2π] */
export function sweepCCW(start: number, end: number): number {
  let d = end - start
  while (d <= 1e-10) d += Math.PI * 2
  while (d > Math.PI * 2) d -= Math.PI * 2
  return d
}

export function angleOnArc(angle: number, start: number, end: number): boolean {
  const sweep = sweepCCW(start, end)
  let d = angle - start
  while (d < -1e-10) d += Math.PI * 2
  while (d > Math.PI * 2) d -= Math.PI * 2
  return d <= sweep + 1e-6
}

export function polygonVertices(cx: number, cy: number, r: number, sides: number, rotation: number): CadPoint[] {
  const n = Math.max(3, Math.min(12, Math.round(sides)))
  const pts: CadPoint[] = []
  for (let i = 0; i < n; i++) {
    pts.push(pointOnCircle(cx, cy, r, rotation + (i * 2 * Math.PI) / n))
  }
  return pts
}

export function polygonOf(shape: CadPolygon): CadPoint[] {
  return polygonVertices(shape.cx, shape.cy, shape.r, shape.sides, shape.rotation)
}

export function arcPoints(cx: number, cy: number, r: number, start: number, end: number, steps = 48): CadPoint[] {
  const sweep = sweepCCW(start, end)
  const n = Math.max(8, Math.ceil((sweep / (Math.PI * 2)) * steps))
  const pts: CadPoint[] = []
  for (let i = 0; i <= n; i++) {
    pts.push(pointOnCircle(cx, cy, r, start + (sweep * i) / n))
  }
  return pts
}

export function rectCorners(shape: CadRect): CadPoint[] {
  const r = normalizeRect(shape.x, shape.y, shape.w, shape.h)
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ]
}

export function polylineClosed(shape: CadPolyline): boolean {
  if (shape.closed) return true
  const a = shape.points[0]
  const b = shape.points[shape.points.length - 1]
  return Boolean(a && b && shape.points.length >= 3 && almostSame(a, b, 1e-6))
}

export function rotatePoint(p: CadPoint, c: CadPoint, ang: number): CadPoint {
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

/** 点关于直线 ab 的镜像 */
export function mirrorPoint(p: CadPoint, a: CadPoint, b: CadPoint): CadPoint {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-12) return { x: 2 * a.x - p.x, y: 2 * a.y - p.y }
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  const proj = { x: a.x + t * dx, y: a.y + t * dy }
  return { x: 2 * proj.x - p.x, y: 2 * proj.y - p.y }
}

export function distToSegment(p: CadPoint, a: CadPoint, b: CadPoint): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export function pointInPolygon(p: CadPoint, pts: readonly CadPoint[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ai = pts[i]
    const aj = pts[j]
    if (!ai || !aj) continue
    const intersect = ai.y > p.y !== aj.y > p.y && p.x < ((aj.x - ai.x) * (p.y - ai.y)) / (aj.y - ai.y + 1e-12) + ai.x
    if (intersect) inside = !inside
  }
  return inside
}

export function textWidth(text: string, fontSize: number): number {
  return Math.max(fontSize * 0.4, [...text].length * fontSize * 0.62)
}

export function textBounds(x: number, y: number, text: string, fontSize: number): { x: number; y: number; w: number; h: number } {
  return { x, y, w: textWidth(text, fontSize), h: fontSize }
}

export type CadSegment = { a: CadPoint; b: CadPoint }

export function shapeSegments(shape: CadShape): CadSegment[] {
  if (shape.type === 'line') return [{ a: { x: shape.x1, y: shape.y1 }, b: { x: shape.x2, y: shape.y2 } }]
  if (shape.type === 'rect') {
    const c = rectCorners(shape)
    return [
      { a: c[0]!, b: c[1]! },
      { a: c[1]!, b: c[2]! },
      { a: c[2]!, b: c[3]! },
      { a: c[3]!, b: c[0]! },
    ]
  }
  if (shape.type === 'polyline') {
    const segs: CadSegment[] = []
    for (let i = 1; i < shape.points.length; i++) {
      const a = shape.points[i - 1]
      const b = shape.points[i]
      if (a && b) segs.push({ a, b })
    }
    if (shape.closed) {
      const a = shape.points[shape.points.length - 1]
      const b = shape.points[0]
      if (a && b && !almostSame(a, b)) segs.push({ a, b })
    }
    return segs
  }
  if (shape.type === 'polygon') {
    const pts = polygonOf(shape)
    return pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length]! }))
  }
  return []
}

export function shapeCircles(shape: CadShape): { cx: number; cy: number; r: number; start?: number; end?: number }[] {
  if (shape.type === 'circle') return [{ cx: shape.cx, cy: shape.cy, r: shape.r }]
  if (shape.type === 'arc') {
    return [{ cx: shape.cx, cy: shape.cy, r: shape.r, start: shape.startAngle, end: shape.endAngle }]
  }
  return []
}

function onCircleArc(p: CadPoint, c: { cx: number; cy: number; r: number; start?: number; end?: number }): boolean {
  if (c.start == null || c.end == null) return true
  return angleOnArc(Math.atan2(p.y - c.cy, p.x - c.cx), c.start, c.end)
}

export function segIntersect(a1: CadPoint, a2: CadPoint, b1: CadPoint, b2: CadPoint): Nullable<CadPoint> {
  const dax = a2.x - a1.x
  const day = a2.y - a1.y
  const dbx = b2.x - b1.x
  const dby = b2.y - b1.y
  const den = dax * dby - day * dbx
  if (Math.abs(den) < 1e-12) return null
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / den
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / den
  if (t < -1e-8 || t > 1 + 1e-8 || u < -1e-8 || u > 1 + 1e-8) return null
  return { x: a1.x + t * dax, y: a1.y + t * day }
}

export function lineCircleIntersect(a: CadPoint, b: CadPoint, cx: number, cy: number, r: number): CadPoint[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const fx = a.x - cx
  const fy = a.y - cy
  const A = dx * dx + dy * dy
  if (A < 1e-12) return []
  const B = 2 * (fx * dx + fy * dy)
  const C = fx * fx + fy * fy - r * r
  const disc = B * B - 4 * A * C
  if (disc < -1e-10) return []
  const pts: CadPoint[] = []
  const sqrt = Math.sqrt(Math.max(0, disc))
  for (const t of [(-B - sqrt) / (2 * A), (-B + sqrt) / (2 * A)]) {
    if (t < -1e-8 || t > 1 + 1e-8) continue
    pts.push({ x: a.x + t * dx, y: a.y + t * dy })
  }
  return pts
}

export function circleCircleIntersect(
  c1: { cx: number; cy: number; r: number },
  c2: { cx: number; cy: number; r: number },
): CadPoint[] {
  const dx = c2.cx - c1.cx
  const dy = c2.cy - c1.cy
  const d = Math.hypot(dx, dy)
  if (d < 1e-8 || d > c1.r + c2.r + 1e-8 || d < Math.abs(c1.r - c2.r) - 1e-8) return []
  const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d)
  const h2 = c1.r * c1.r - a * a
  if (h2 < -1e-8) return []
  const h = Math.sqrt(Math.max(0, h2))
  const mx = c1.cx + (a * dx) / d
  const my = c1.cy + (a * dy) / d
  if (h < 1e-8) return [{ x: mx, y: my }]
  const rx = (-dy * h) / d
  const ry = (dx * h) / d
  return [
    { x: mx + rx, y: my + ry },
    { x: mx - rx, y: my - ry },
  ]
}

function bboxHits(p: CadPoint, pad: number, a: CadPoint, b: CadPoint): boolean {
  const minX = Math.min(a.x, b.x) - pad
  const maxX = Math.max(a.x, b.x) + pad
  const minY = Math.min(a.y, b.y) - pad
  const maxY = Math.max(a.y, b.y) + pad
  return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
}

export function collectIntersections(shapes: readonly CadShape[], around: CadPoint, pad: number): CadPoint[] {
  const segs: CadSegment[] = []
  const circles: { cx: number; cy: number; r: number; start?: number; end?: number }[] = []
  for (const s of shapes) {
    for (const seg of shapeSegments(s)) {
      if (bboxHits(around, pad, seg.a, seg.b)) segs.push(seg)
    }
    for (const c of shapeCircles(s)) {
      if (Math.hypot(around.x - c.cx, around.y - c.cy) <= c.r + pad) circles.push(c)
    }
  }
  const out: CadPoint[] = []
  const push = (p: CadPoint) => {
    if (!out.some((q) => almostSame(q, p, 1e-4))) out.push(p)
  }
  const maxSeg = Math.min(segs.length, 80)
  for (let i = 0; i < maxSeg; i++) {
    const si = segs[i]!
    for (let j = i + 1; j < maxSeg; j++) {
      const sj = segs[j]!
      const hit = segIntersect(si.a, si.b, sj.a, sj.b)
      if (hit && !almostSame(hit, si.a) && !almostSame(hit, si.b) && !almostSame(hit, sj.a) && !almostSame(hit, sj.b)) {
        push(hit)
      }
    }
    for (const c of circles) {
      for (const p of lineCircleIntersect(si.a, si.b, c.cx, c.cy, c.r)) {
        if (onCircleArc(p, c) && !almostSame(p, si.a) && !almostSame(p, si.b)) push(p)
      }
    }
  }
  const maxC = Math.min(circles.length, 40)
  for (let i = 0; i < maxC; i++) {
    for (let j = i + 1; j < maxC; j++) {
      for (const p of circleCircleIntersect(circles[i]!, circles[j]!)) {
        if (onCircleArc(p, circles[i]!) && onCircleArc(p, circles[j]!)) push(p)
      }
    }
  }
  return out
}

function offsetSeg(a: CadPoint, b: CadPoint, dist: number): CadSegment {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const nx = (-(b.y - a.y) / len) * dist
  const ny = ((b.x - a.x) / len) * dist
  return { a: { x: a.x + nx, y: a.y + ny }, b: { x: b.x + nx, y: b.y + ny } }
}

function lineLineClosest(s1: CadSegment, s2: CadSegment): CadPoint {
  const hit = segIntersect(
    { x: s1.a.x - (s1.b.x - s1.a.x) * 100, y: s1.a.y - (s1.b.y - s1.a.y) * 100 },
    { x: s1.b.x + (s1.b.x - s1.a.x) * 100, y: s1.b.y + (s1.b.y - s1.a.y) * 100 },
    { x: s2.a.x - (s2.b.x - s2.a.x) * 100, y: s2.a.y - (s2.b.y - s2.a.y) * 100 },
    { x: s2.b.x + (s2.b.x - s2.a.x) * 100, y: s2.b.y + (s2.b.y - s2.a.y) * 100 },
  )
  if (hit) return hit
  return s1.b
}

export function offsetPolylinePoints(points: readonly CadPoint[], dist: number, closed: boolean): CadPoint[] {
  if (points.length < 2) return points.map((p) => ({ ...p }))
  const pts = points.map((p) => ({ ...p }))
  if (closed && pts.length >= 3) {
    const first = pts[0]!
    const last = pts[pts.length - 1]!
    if (almostSame(first, last)) pts.pop()
  }
  const n = pts.length
  if (n < 2) return pts
  const segs: CadSegment[] = []
  const count = closed ? n : n - 1
  for (let i = 0; i < count; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % n]!
    segs.push(offsetSeg(a, b, dist))
  }
  if (!closed) {
    const out = [segs[0]!.a]
    for (let i = 0; i < segs.length - 1; i++) out.push(lineLineClosest(segs[i]!, segs[i + 1]!))
    out.push(segs[segs.length - 1]!.b)
    return out
  }
  return segs.map((seg, i) => lineLineClosest(segs[(i - 1 + segs.length) % segs.length]!, seg))
}

export function axisAlignedRect(points: readonly CadPoint[]): Nullable<{ x: number; y: number; w: number; h: number }> {
  if (points.length !== 4) return null
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const uniqX = [...new Set(xs.map((v) => Number(v.toFixed(4))))]
  const uniqY = [...new Set(ys.map((v) => Number(v.toFixed(4))))]
  if (uniqX.length !== 2 || uniqY.length !== 2) return null
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
