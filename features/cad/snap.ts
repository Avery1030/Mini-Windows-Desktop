import { gridStep, worldToScreen } from './coords'
import { collectIntersections, midPoint, polygonOf, rectCorners } from './geom'
import {
  SNAP_PX,
  type CadCamera,
  type CadPoint,
  type CadShape,
  type CadSnapKind,
  type CadViewSize,
} from './types'

export type SnapHit = { point: CadPoint; kind: CadSnapKind }

const PRIORITY: Record<CadSnapKind, number> = {
  end: 0,
  mid: 1,
  center: 2,
  int: 3,
  grid: 4,
}

function add(list: { point: CadPoint; kind: CadSnapKind }[], point: CadPoint, kind: CadSnapKind): void {
  list.push({ point, kind })
}

function osnapCandidates(shapes: readonly CadShape[]): { point: CadPoint; kind: CadSnapKind }[] {
  const list: { point: CadPoint; kind: CadSnapKind }[] = []
  for (const s of shapes) {
    if (s.type === 'line') {
      const a = { x: s.x1, y: s.y1 }
      const b = { x: s.x2, y: s.y2 }
      add(list, a, 'end')
      add(list, b, 'end')
      add(list, midPoint(a, b), 'mid')
    } else if (s.type === 'rect') {
      const c = rectCorners(s)
      for (let i = 0; i < 4; i++) {
        add(list, c[i]!, 'end')
        add(list, midPoint(c[i]!, c[(i + 1) % 4]!), 'mid')
      }
      add(list, { x: s.x + s.w / 2, y: s.y + s.h / 2 }, 'center')
    } else if (s.type === 'circle') {
      add(list, { x: s.cx, y: s.cy }, 'center')
    } else if (s.type === 'arc') {
      add(list, { x: s.cx, y: s.cy }, 'center')
      add(list, { x: s.cx + s.r * Math.cos(s.startAngle), y: s.cy + s.r * Math.sin(s.startAngle) }, 'end')
      add(list, { x: s.cx + s.r * Math.cos(s.endAngle), y: s.cy + s.r * Math.sin(s.endAngle) }, 'end')
      const mid = s.startAngle + (s.endAngle - s.startAngle <= 0 ? s.endAngle - s.startAngle + Math.PI * 2 : s.endAngle - s.startAngle) / 2
      add(list, { x: s.cx + s.r * Math.cos(mid), y: s.cy + s.r * Math.sin(mid) }, 'mid')
    } else if (s.type === 'polygon') {
      add(list, { x: s.cx, y: s.cy }, 'center')
      const pts = polygonOf(s)
      for (let i = 0; i < pts.length; i++) {
        add(list, pts[i]!, 'end')
        add(list, midPoint(pts[i]!, pts[(i + 1) % pts.length]!), 'mid')
      }
    } else if (s.type === 'polyline') {
      for (let i = 0; i < s.points.length; i++) {
        add(list, s.points[i]!, 'end')
        if (i > 0) add(list, midPoint(s.points[i - 1]!, s.points[i]!), 'mid')
      }
      if (s.closed && s.points.length >= 2) {
        add(list, midPoint(s.points[s.points.length - 1]!, s.points[0]!), 'mid')
      }
    } else {
      add(list, { x: s.x, y: s.y }, 'end')
    }
  }
  return list
}

function nearestScreen(
  raw: CadPoint,
  candidates: { point: CadPoint; kind: CadSnapKind }[],
  camera: CadCamera,
  view: CadViewSize,
): Nullable<SnapHit> {
  const origin = worldToScreen(raw.x, raw.y, camera, view)
  let best: Nullable<SnapHit> = null
  let bestRank = Infinity
  for (const c of candidates) {
    const s = worldToScreen(c.point.x, c.point.y, camera, view)
    const d = Math.hypot(s.x - origin.x, s.y - origin.y)
    if (d > SNAP_PX) continue
    const rank = PRIORITY[c.kind] * 1000 + d
    if (rank < bestRank) {
      bestRank = rank
      best = { point: c.point, kind: c.kind }
    }
  }
  return best
}

export function snapWorld(
  raw: CadPoint,
  shapes: readonly CadShape[],
  camera: CadCamera,
  view: CadViewSize,
  opts: { osnap: boolean; gridSnap: boolean },
): { point: CadPoint; hit: Nullable<SnapHit> } {
  if (opts.osnap) {
    const cands = osnapCandidates(shapes)
    const pad = (SNAP_PX * 2) / Math.max(camera.scale, 1e-6)
    for (const p of collectIntersections(shapes, raw, pad)) cands.push({ point: p, kind: 'int' })
    const hit = nearestScreen(raw, cands, camera, view)
    if (hit) return { point: hit.point, hit }
  }
  if (opts.gridSnap) {
    const step = gridStep(camera.scale)
    const point = { x: Math.round(raw.x / step) * step, y: Math.round(raw.y / step) * step }
    const s0 = worldToScreen(raw.x, raw.y, camera, view)
    const s1 = worldToScreen(point.x, point.y, camera, view)
    if (Math.hypot(s0.x - s1.x, s0.y - s1.y) <= SNAP_PX * 1.5) {
      return { point, hit: { point, kind: 'grid' } }
    }
  }
  return { point: raw, hit: null }
}
