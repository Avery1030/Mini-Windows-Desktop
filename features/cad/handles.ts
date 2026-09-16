import { worldToScreen } from './coords'
import { polygonOf } from './geom'
import { normalizeRect, type CadCamera, type CadPoint, type CadShape, type CadViewSize } from './types'

export type CadHandle =
  | { shapeId: string; kind: 'rect-corner'; corner: 0 | 1 | 2 | 3 }
  | { shapeId: string; kind: 'circle-radius' }
  | { shapeId: string; kind: 'poly-vertex'; index: number }
  | { shapeId: string; kind: 'polygon-radius' }
  | { shapeId: string; kind: 'arc-start' }
  | { shapeId: string; kind: 'arc-end' }
  | { shapeId: string; kind: 'arc-radius' }
  | { shapeId: string; kind: 'text-origin' }

export type CadHandleHit = {
  handle: CadHandle
  world: CadPoint
  /** 矩形对角锚点（拖拽时保持对角不动） */
  anchor?: CadPoint
}

export const HANDLE_SIZE_PX = 6
const HANDLE_HIT_PX = 8

function rectCorners(shape: Extract<CadShape, { type: 'rect' }>): CadPoint[] {
  const r = normalizeRect(shape.x, shape.y, shape.w, shape.h)
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ]
}

export function handlesForShape(shape: CadShape): CadHandleHit[] {
  if (shape.type === 'rect') {
    const corners = rectCorners(shape)
    return corners.map((world, i) => {
      const corner = i as 0 | 1 | 2 | 3
      const opp = corners[(i + 2) % 4]!
      return {
        handle: { shapeId: shape.id, kind: 'rect-corner', corner },
        world,
        anchor: opp,
      }
    })
  }
  if (shape.type === 'circle') {
    return [
      {
        handle: { shapeId: shape.id, kind: 'circle-radius' },
        world: { x: shape.cx + shape.r, y: shape.cy },
      },
    ]
  }
  if (shape.type === 'polyline') {
    return shape.points.map((world, index) => ({
      handle: { shapeId: shape.id, kind: 'poly-vertex', index },
      world,
    }))
  }
  if (shape.type === 'polygon') {
    const pts = polygonOf(shape)
    const p = pts[0]
    if (!p) return []
    return [{ handle: { shapeId: shape.id, kind: 'polygon-radius' }, world: p }]
  }
  if (shape.type === 'arc') {
    return [
      {
        handle: { shapeId: shape.id, kind: 'arc-start' },
        world: { x: shape.cx + shape.r * Math.cos(shape.startAngle), y: shape.cy + shape.r * Math.sin(shape.startAngle) },
      },
      {
        handle: { shapeId: shape.id, kind: 'arc-end' },
        world: { x: shape.cx + shape.r * Math.cos(shape.endAngle), y: shape.cy + shape.r * Math.sin(shape.endAngle) },
      },
      {
        handle: { shapeId: shape.id, kind: 'arc-radius' },
        world: { x: shape.cx + shape.r, y: shape.cy },
      },
    ]
  }
  if (shape.type === 'text') {
    return [{ handle: { shapeId: shape.id, kind: 'text-origin' }, world: { x: shape.x, y: shape.y } }]
  }
  return []
}

/** 仅在单选时显示/拾取控制点 */
export function pickHandle(
  shapes: readonly CadShape[],
  selectedIds: readonly string[],
  sx: number,
  sy: number,
  camera: CadCamera,
  view: CadViewSize,
): Nullable<CadHandleHit> {
  if (selectedIds.length !== 1) return null
  const id = selectedIds[0]
  const shape = shapes.find((s) => s.id === id)
  if (!shape) return null
  for (const hit of handlesForShape(shape)) {
    const s = worldToScreen(hit.world.x, hit.world.y, camera, view)
    if (Math.hypot(s.x - sx, s.y - sy) <= HANDLE_HIT_PX) return hit
  }
  return null
}

export function applyHandleDrag(shape: CadShape, hit: CadHandleHit, p: CadPoint): CadShape {
  if (hit.handle.kind === 'rect-corner' && shape.type === 'rect' && hit.anchor) {
    const box = normalizeRect(hit.anchor.x, hit.anchor.y, p.x - hit.anchor.x, p.y - hit.anchor.y)
    if (box.w < 1e-4) box.w = 1e-4
    if (box.h < 1e-4) box.h = 1e-4
    return { ...shape, ...box }
  }
  if (hit.handle.kind === 'circle-radius' && shape.type === 'circle') {
    return { ...shape, r: Math.max(1e-4, Math.hypot(p.x - shape.cx, p.y - shape.cy)) }
  }
  if (hit.handle.kind === 'poly-vertex' && shape.type === 'polyline') {
    const index = hit.handle.index
    return {
      ...shape,
      points: shape.points.map((pt, i) => (i === index ? { x: p.x, y: p.y } : pt)),
    }
  }
  if (hit.handle.kind === 'polygon-radius' && shape.type === 'polygon') {
    return {
      ...shape,
      r: Math.max(1e-4, Math.hypot(p.x - shape.cx, p.y - shape.cy)),
      rotation: Math.atan2(p.y - shape.cy, p.x - shape.cx),
    }
  }
  if (shape.type === 'arc' && hit.handle.kind === 'arc-start') {
    return { ...shape, startAngle: Math.atan2(p.y - shape.cy, p.x - shape.cx) }
  }
  if (shape.type === 'arc' && hit.handle.kind === 'arc-end') {
    return { ...shape, endAngle: Math.atan2(p.y - shape.cy, p.x - shape.cx) }
  }
  if (shape.type === 'arc' && hit.handle.kind === 'arc-radius') {
    return { ...shape, r: Math.max(1e-4, Math.hypot(p.x - shape.cx, p.y - shape.cy)) }
  }
  if (hit.handle.kind === 'text-origin' && shape.type === 'text') {
    return { ...shape, x: p.x, y: p.y }
  }
  return shape
}
