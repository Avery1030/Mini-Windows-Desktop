import {
  almostSame,
  axisAlignedRect,
  atan2Point,
  mirrorPoint,
  offsetPolylinePoints,
  polylineClosed,
  rectCorners,
  rotatePoint,
} from './geom'
import { createShapeId, normalizeRect, type CadPoint, type CadShape } from './types'

function closedPolyFrom(
  points: CadPoint[],
  src: Extract<CadShape, { color: string; lineWidth: number }>,
  fill: boolean,
): CadShape {
  const box = axisAlignedRect(points)
  if (box) {
    return {
      type: 'rect',
      id: src.id,
      ...box,
      color: src.color,
      lineWidth: src.lineWidth,
      lineType: src.lineType,
      fill,
    }
  }
  return {
    type: 'polyline',
    id: src.id,
    points,
    color: src.color,
    lineWidth: src.lineWidth,
    lineType: src.lineType,
    closed: true,
    fill,
  }
}

export function rotateShape(shape: CadShape, center: CadPoint, angle: number): CadShape {
  if (Math.abs(angle) < 1e-12) return shape
  if (shape.type === 'line') {
    const a = rotatePoint({ x: shape.x1, y: shape.y1 }, center, angle)
    const b = rotatePoint({ x: shape.x2, y: shape.y2 }, center, angle)
    return { ...shape, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }
  if (shape.type === 'rect') {
    const pts = rectCorners(shape).map((p) => rotatePoint(p, center, angle))
    return closedPolyFrom(pts, shape, shape.fill)
  }
  if (shape.type === 'circle') {
    const c = rotatePoint({ x: shape.cx, y: shape.cy }, center, angle)
    return { ...shape, cx: c.x, cy: c.y }
  }
  if (shape.type === 'arc') {
    const c = rotatePoint({ x: shape.cx, y: shape.cy }, center, angle)
    return { ...shape, cx: c.x, cy: c.y, startAngle: shape.startAngle + angle, endAngle: shape.endAngle + angle }
  }
  if (shape.type === 'polygon') {
    const c = rotatePoint({ x: shape.cx, y: shape.cy }, center, angle)
    return { ...shape, cx: c.x, cy: c.y, rotation: shape.rotation + angle }
  }
  if (shape.type === 'text') {
    const p = rotatePoint({ x: shape.x, y: shape.y }, center, angle)
    return { ...shape, x: p.x, y: p.y }
  }
  return { ...shape, points: shape.points.map((p) => rotatePoint(p, center, angle)) }
}

export function mirrorShape(shape: CadShape, a: CadPoint, b: CadPoint): CadShape {
  if (almostSame(a, b, 1e-8)) return shape
  const lineAng = atan2Point(a, b)
  if (shape.type === 'line') {
    const p1 = mirrorPoint({ x: shape.x1, y: shape.y1 }, a, b)
    const p2 = mirrorPoint({ x: shape.x2, y: shape.y2 }, a, b)
    return { ...shape, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }
  }
  if (shape.type === 'rect') {
    const pts = rectCorners(shape).map((p) => mirrorPoint(p, a, b))
    return closedPolyFrom(pts, shape, shape.fill)
  }
  if (shape.type === 'circle') {
    const c = mirrorPoint({ x: shape.cx, y: shape.cy }, a, b)
    return { ...shape, cx: c.x, cy: c.y }
  }
  if (shape.type === 'arc') {
    const c = mirrorPoint({ x: shape.cx, y: shape.cy }, a, b)
    const start = 2 * lineAng - shape.startAngle
    const end = 2 * lineAng - shape.endAngle
    return { ...shape, cx: c.x, cy: c.y, startAngle: end, endAngle: start }
  }
  if (shape.type === 'polygon') {
    const c = mirrorPoint({ x: shape.cx, y: shape.cy }, a, b)
    return { ...shape, cx: c.x, cy: c.y, rotation: 2 * lineAng - shape.rotation }
  }
  if (shape.type === 'text') {
    const p = mirrorPoint({ x: shape.x, y: shape.y }, a, b)
    return { ...shape, x: p.x, y: p.y }
  }
  return { ...shape, points: shape.points.map((p) => mirrorPoint(p, a, b)) }
}

export function offsetShape(shape: CadShape, dist: number): Nullable<CadShape> {
  if (Math.abs(dist) < 1e-8 || shape.type === 'text') return null
  const id = createShapeId()
  if (shape.type === 'line') {
    const pts = offsetPolylinePoints(
      [
        { x: shape.x1, y: shape.y1 },
        { x: shape.x2, y: shape.y2 },
      ],
      dist,
      false,
    )
    const a = pts[0]
    const b = pts[1]
    if (!a || !b) return null
    return { ...shape, id, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }
  if (shape.type === 'rect') {
    const r = normalizeRect(shape.x, shape.y, shape.w, shape.h)
    const x = r.x - dist
    const y = r.y - dist
    const w = r.w + dist * 2
    const h = r.h + dist * 2
    if (w < 1e-4 || h < 1e-4) return null
    return { ...shape, id, x, y, w, h }
  }
  if (shape.type === 'circle') {
    const r = shape.r + dist
    if (r < 1e-4) return null
    return { ...shape, id, r }
  }
  if (shape.type === 'arc') {
    const r = shape.r + dist
    if (r < 1e-4) return null
    return { ...shape, id, r }
  }
  if (shape.type === 'polygon') {
    const r = shape.r + dist
    if (r < 1e-4) return null
    return { ...shape, id, r }
  }
  const closed = polylineClosed(shape)
  const pts = offsetPolylinePoints(shape.points, dist, closed)
  if (pts.length < 2) return null
  return { ...shape, id, points: pts }
}

export function rotateShapes(shapes: readonly CadShape[], ids: ReadonlySet<string>, center: CadPoint, angle: number): CadShape[] {
  return shapes.map((s) => (ids.has(s.id) ? rotateShape(s, center, angle) : s))
}

export function mirrorShapes(shapes: readonly CadShape[], ids: ReadonlySet<string>, a: CadPoint, b: CadPoint): CadShape[] {
  return shapes.map((s) => (ids.has(s.id) ? mirrorShape(s, a, b) : s))
}
