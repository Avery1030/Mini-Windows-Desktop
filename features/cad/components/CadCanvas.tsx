'use client'

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { winChromeSunken } from '@/lib/winChrome'
import { canvasToWorld, panBy, zoomAt } from '../coords'
import { drawCadFrame } from '../draw'
import { almostSame, atan2Point } from '../geom'
import { applyHandleDrag, pickHandle, type CadHandleHit } from '../handles'
import { boundsCenter, pickShape, shapesInMarquee, unionBounds } from '../hitTest'
import { snapWorld, type SnapHit } from '../snap'
import { rotateShapes } from '../transform'
import {
  RULER_SIZE,
  cloneShapes,
  createShapeId,
  normalizeRect,
  type CadCamera,
  type CadCursor,
  type CadDraft,
  type CadPoint,
  type CadShape,
  type CadStyleState,
  type CadTool,
  type CadViewSize,
} from '../types'

type Props = {
  shapes: readonly CadShape[]
  selectedIds: readonly string[]
  tool: CadTool
  style: CadStyleState
  camera: CadCamera
  osnap: boolean
  gridSnap: boolean
  defaultText: string
  onCameraChange: (camera: CadCamera) => void
  onCursor: (pt: Nullable<CadCursor>) => void
  onSelect: (ids: string[]) => void
  onAddShape: (shape: CadShape) => void
  onBeginMove: () => void
  onMoveSelected: (dx: number, dy: number) => void
  onPatchShape: (id: string, next: CadShape) => void
  onPatchAll: (next: CadShape[]) => void
  onMirror: (a: CadPoint, b: CadPoint) => void
  onNeedSelection: () => void
  onCancelDraw: () => void
}

type DragMode =
  | { kind: 'pan'; lastX: number; lastY: number; originX: number; originY: number; moved: boolean }
  | { kind: 'move'; last: CadPoint; started: boolean }
  | { kind: 'handle'; hit: CadHandleHit; started: boolean }
  | { kind: 'rect'; start: CadPoint }
  | { kind: 'circle'; start: CadPoint }
  | { kind: 'polygon'; start: CadPoint }
  | { kind: 'rotate'; center: CadPoint; startAngle: number; originals: CadShape[]; started: boolean }
  | { kind: 'marquee'; start: CadPoint; additive: boolean }

type ArcBuild = { cx: number; cy: number; r?: number; startAngle?: number }

const PAN_CLICK_PX = 5
const DRAW_TOOLS: CadTool[] = ['line', 'rect', 'circle', 'polyline', 'arc', 'polygon', 'text', 'rotate', 'mirror']

function viewFromCss(cssW: number, cssH: number): CadViewSize {
  return {
    width: Math.max(1, cssW - RULER_SIZE),
    height: Math.max(1, cssH - RULER_SIZE),
  }
}

function strokeOf(style: CadStyleState) {
  return {
    color: style.color,
    lineWidth: style.lineWidth,
    ...(style.lineType !== 'solid' ? { lineType: style.lineType } : {}),
  }
}

export function CadCanvas({
  shapes,
  selectedIds,
  tool,
  style,
  camera,
  osnap,
  gridSnap,
  defaultText,
  onCameraChange,
  onCursor,
  onSelect,
  onAddShape,
  onBeginMove,
  onMoveSelected,
  onPatchShape,
  onPatchAll,
  onMirror,
  onNeedSelection,
  onCancelDraw,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef(0)
  const dragRef = useRef<Nullable<DragMode>>(null)
  const lineStartRef = useRef<Nullable<CadPoint>>(null)
  const polyRef = useRef<CadPoint[]>([])
  const arcRef = useRef<Nullable<ArcBuild>>(null)
  const mirrorARef = useRef<Nullable<CadPoint>>(null)
  const draftRef = useRef<Nullable<CadDraft>>(null)
  const snapRef = useRef<Nullable<SnapHit>>(null)
  const skipPolyClickRef = useRef(false)

  const shapesRef = useRef(shapes)
  const selectedRef = useRef(selectedIds)
  const toolRef = useRef(tool)
  const styleRef = useRef(style)
  const cameraRef = useRef(camera)
  const osnapRef = useRef(osnap)
  const gridSnapRef = useRef(gridSnap)
  const defaultTextRef = useRef(defaultText)
  const viewRef = useRef<CadViewSize>({ width: 1, height: 1 })
  const cssRef = useRef({ w: 1, h: 1 })
  const onCancelDrawRef = useRef(onCancelDraw)
  onCancelDrawRef.current = onCancelDraw

  shapesRef.current = shapes
  selectedRef.current = selectedIds
  toolRef.current = tool
  styleRef.current = style
  cameraRef.current = camera
  osnapRef.current = osnap
  gridSnapRef.current = gridSnap
  defaultTextRef.current = defaultText

  const setDraft = (d: Nullable<CadDraft>) => {
    draftRef.current = d
    schedule()
  }

  const paint = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = wrap.getBoundingClientRect()
    const w = Math.max(1, rect.width)
    const h = Math.max(1, rect.height)
    cssRef.current = { w, h }
    viewRef.current = viewFromCss(w, h)
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    const bw = Math.max(1, Math.floor(w * dpr))
    const bh = Math.max(1, Math.floor(h * dpr))
    if (canvas.width !== bw) canvas.width = bw
    if (canvas.height !== bh) canvas.height = bh
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawCadFrame(ctx, {
      cssW: w,
      cssH: h,
      view: viewRef.current,
      camera: cameraRef.current,
      shapes: shapesRef.current,
      selectedIds: new Set(selectedRef.current),
      draft: draftRef.current,
      snap: snapRef.current,
      styleColor: styleRef.current.color,
      styleWidth: styleRef.current.lineWidth,
      styleFill: styleRef.current.fill,
      styleLineType: styleRef.current.lineType,
    })
  }, [])

  const schedule = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      paint()
    })
  }, [paint])

  useEffect(() => {
    schedule()
  }, [shapes, selectedIds, tool, style, camera, osnap, gridSnap, schedule])

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const onResize = () => schedule()
    const ro = new ResizeObserver(onResize)
    ro.observe(wrap)
    onResize()
    return () => {
      ro.disconnect()
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
    }
  }, [schedule])

  useEffect(() => {
    lineStartRef.current = null
    polyRef.current = []
    arcRef.current = null
    mirrorARef.current = null
    dragRef.current = null
    snapRef.current = null
    setDraft(null)
  }, [tool])

  const eventPos = (e: { clientX: number; clientY: number }, snap: boolean) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const cssX = e.clientX - rect.left
    const cssY = e.clientY - rect.top
    const sx = cssX - RULER_SIZE
    const sy = cssY - RULER_SIZE
    const view = viewRef.current
    const raw = canvasToWorld(cssX, cssY, cameraRef.current, view)
    let world = raw
    let hit: Nullable<SnapHit> = null
    if (snap && (osnapRef.current || gridSnapRef.current)) {
      const snapped = snapWorld(raw, shapesRef.current, cameraRef.current, view, {
        osnap: osnapRef.current,
        gridSnap: gridSnapRef.current,
      })
      world = snapped.point
      hit = snapped.hit
    }
    snapRef.current = hit
    schedule()
    return { cssX, cssY, sx, sy, world, raw, view, hit }
  }

  const shouldSnapTool = (t: CadTool) => DRAW_TOOLS.includes(t)

  const hoverCursor = (sx: number, sy: number, world: CadPoint) => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (toolRef.current !== 'select') {
      canvas.style.cursor = 'crosshair'
      return
    }
    const handle = pickHandle(shapesRef.current, selectedRef.current, sx, sy, cameraRef.current, viewRef.current)
    if (handle) {
      canvas.style.cursor = handle.handle.kind === 'circle-radius' || handle.handle.kind === 'polygon-radius' || handle.handle.kind === 'arc-radius' ? 'ew-resize' : 'nwse-resize'
      return
    }
    const hit = pickShape(shapesRef.current, world, cameraRef.current.scale)
    canvas.style.cursor = hit ? 'move' : 'default'
  }

  const finishLine = (end: CadPoint) => {
    const start = lineStartRef.current
    lineStartRef.current = null
    setDraft(null)
    if (!start || almostSame(start, end)) return
    onAddShape({
      type: 'line',
      id: createShapeId(),
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
      ...strokeOf(styleRef.current),
    })
  }

  const finishPolyline = () => {
    skipPolyClickRef.current = true
    const pts = polyRef.current.filter((p, i, arr) => i === 0 || !almostSame(p, arr[i - 1]!))
    polyRef.current = []
    setDraft(null)
    if (pts.length < 2) return
    onAddShape({
      type: 'polyline',
      id: createShapeId(),
      points: pts,
      ...strokeOf(styleRef.current),
    })
  }

  const finishStrokeAt = (end: CadPoint) => {
    if (lineStartRef.current) {
      finishLine(end)
      return
    }
    if (polyRef.current.length === 0) {
      if (arcRef.current || mirrorARef.current) {
        arcRef.current = null
        mirrorARef.current = null
        setDraft(null)
      }
      return
    }
    const last = polyRef.current[polyRef.current.length - 1]
    if (!last || !almostSame(last, end, 0.2)) polyRef.current.push(end)
    finishPolyline()
  }

  const cancelDraw = () => {
    const drawing = Boolean(lineStartRef.current || polyRef.current.length || draftRef.current || arcRef.current || mirrorARef.current)
    lineStartRef.current = null
    polyRef.current = []
    arcRef.current = null
    mirrorARef.current = null
    dragRef.current = null
    snapRef.current = null
    setDraft(null)
    if (drawing || toolRef.current !== 'select') onCancelDrawRef.current()
    else onSelect([])
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2 || e.button === 1) {
      const pos = eventPos(e, false)
      if (!pos) return
      try {
        canvasRef.current?.setPointerCapture(e.pointerId)
      } catch {
        /* untrusted synthetic events cannot capture */
      }
      dragRef.current = {
        kind: 'pan',
        lastX: e.clientX,
        lastY: e.clientY,
        originX: e.clientX,
        originY: e.clientY,
        moved: false,
      }
      return
    }
    if (e.button !== 0) return

    const currentTool = toolRef.current
    const pos = eventPos(e, currentTool === 'select' ? false : shouldSnapTool(currentTool))
    if (!pos) return
    try {
      canvasRef.current?.setPointerCapture(e.pointerId)
    } catch {
      /* untrusted synthetic events cannot capture */
    }

    if (currentTool === 'select') {
      const handle = pickHandle(
        shapesRef.current,
        selectedRef.current,
        pos.sx,
        pos.sy,
        cameraRef.current,
        pos.view,
      )
      if (handle) {
        dragRef.current = { kind: 'handle', hit: handle, started: false }
        return
      }
      const hit = pickShape(shapesRef.current, pos.raw, cameraRef.current.scale)
      if (hit) {
        const already = selectedRef.current.includes(hit.id)
        if (e.shiftKey) {
          onSelect(already ? selectedRef.current.filter((id) => id !== hit.id) : [...selectedRef.current, hit.id])
          return
        }
        if (!already) onSelect([hit.id])
        dragRef.current = { kind: 'move', last: pos.raw, started: false }
      } else {
        if (!e.shiftKey) onSelect([])
        dragRef.current = { kind: 'marquee', start: pos.raw, additive: e.shiftKey }
        setDraft({ kind: 'marquee', x: pos.raw.x, y: pos.raw.y, w: 0, h: 0 })
      }
      return
    }

    if (currentTool === 'line') {
      if (!lineStartRef.current) {
        lineStartRef.current = pos.world
        setDraft({ kind: 'line', x1: pos.world.x, y1: pos.world.y, x2: pos.world.x, y2: pos.world.y })
      } else {
        finishLine(pos.world)
      }
      return
    }

    if (currentTool === 'rect') {
      dragRef.current = { kind: 'rect', start: pos.world }
      setDraft({ kind: 'rect', x: pos.world.x, y: pos.world.y, w: 0, h: 0 })
      return
    }

    if (currentTool === 'circle') {
      dragRef.current = { kind: 'circle', start: pos.world }
      setDraft({ kind: 'circle', cx: pos.world.x, cy: pos.world.y, r: 0 })
      return
    }

    if (currentTool === 'polygon') {
      dragRef.current = { kind: 'polygon', start: pos.world }
      setDraft({
        kind: 'polygon',
        cx: pos.world.x,
        cy: pos.world.y,
        r: 0,
        sides: styleRef.current.polygonSides,
        rotation: 0,
      })
      return
    }

    if (currentTool === 'polyline') {
      if (skipPolyClickRef.current) {
        skipPolyClickRef.current = false
        return
      }
      const pts = polyRef.current
      const last = pts[pts.length - 1]
      if (!last || !almostSame(last, pos.world, 0.2)) pts.push(pos.world)
      setDraft({ kind: 'polyline', points: [...pts], hover: pos.world })
      return
    }

    if (currentTool === 'arc') {
      if (!arcRef.current) {
        arcRef.current = { cx: pos.world.x, cy: pos.world.y }
        setDraft({ kind: 'arc', cx: pos.world.x, cy: pos.world.y, r: 0, startAngle: 0, endAngle: 0, stage: 1 })
        return
      }
      const a = arcRef.current
      if (a.startAngle == null) {
        const r = Math.hypot(pos.world.x - a.cx, pos.world.y - a.cy)
        if (r < 1e-4) return
        const startAngle = atan2Point({ x: a.cx, y: a.cy }, pos.world)
        arcRef.current = { ...a, r, startAngle }
        setDraft({ kind: 'arc', cx: a.cx, cy: a.cy, r, startAngle, endAngle: startAngle, stage: 2 })
        return
      }
      const endAngle = atan2Point({ x: a.cx, y: a.cy }, pos.world)
      const r = a.r ?? 0
      arcRef.current = null
      setDraft(null)
      if (r > 1e-4) {
        onAddShape({
          type: 'arc',
          id: createShapeId(),
          cx: a.cx,
          cy: a.cy,
          r,
          startAngle: a.startAngle,
          endAngle,
          ...strokeOf(styleRef.current),
        })
      }
      return
    }

    if (currentTool === 'text') {
      onAddShape({
        type: 'text',
        id: createShapeId(),
        x: pos.world.x,
        y: pos.world.y,
        text: defaultTextRef.current,
        fontSize: styleRef.current.fontSize,
        color: styleRef.current.color,
      })
      return
    }

    if (currentTool === 'rotate') {
      if (selectedRef.current.length === 0) {
        onNeedSelection()
        return
      }
      const selected = shapesRef.current.filter((s) => selectedRef.current.includes(s.id))
      const box = unionBounds(selected)
      if (!box) return
      const center = boundsCenter(box)
      dragRef.current = {
        kind: 'rotate',
        center,
        startAngle: atan2Point(center, pos.world),
        originals: cloneShapes(shapesRef.current),
        started: false,
      }
      setDraft({ kind: 'rotate', cx: center.x, cy: center.y, x2: pos.world.x, y2: pos.world.y })
      return
    }

    if (currentTool === 'mirror') {
      if (selectedRef.current.length === 0) {
        onNeedSelection()
        return
      }
      if (!mirrorARef.current) {
        mirrorARef.current = pos.world
        setDraft({ kind: 'mirror', a: pos.world, b: pos.world })
      } else {
        const a = mirrorARef.current
        mirrorARef.current = null
        setDraft(null)
        if (!almostSame(a, pos.world)) onMirror(a, pos.world)
      }
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    const snapMove =
      drag?.kind === 'handle' ||
      drag?.kind === 'rect' ||
      drag?.kind === 'circle' ||
      drag?.kind === 'polygon' ||
      drag?.kind === 'rotate' ||
      Boolean(lineStartRef.current || polyRef.current.length || arcRef.current || mirrorARef.current) ||
      (toolRef.current !== 'select' && !drag)
    const pos = eventPos(e, Boolean(snapMove) && drag?.kind !== 'pan' && drag?.kind !== 'move' && drag?.kind !== 'marquee')
    if (!pos) return
    onCursor({ x: pos.world.x, y: pos.world.y, snap: pos.hit?.kind })
    if (!dragRef.current) hoverCursor(pos.sx, pos.sy, pos.raw)

    if (drag?.kind === 'pan') {
      const dist = Math.hypot(e.clientX - drag.originX, e.clientY - drag.originY)
      const moved = drag.moved || dist > PAN_CLICK_PX
      if (moved) {
        onCameraChange(panBy(cameraRef.current, e.clientX - drag.lastX, e.clientY - drag.lastY))
      }
      dragRef.current = {
        kind: 'pan',
        lastX: e.clientX,
        lastY: e.clientY,
        originX: drag.originX,
        originY: drag.originY,
        moved,
      }
      return
    }

    if (drag?.kind === 'handle') {
      if (!drag.started) {
        onBeginMove()
        drag.started = true
      }
      const shape = shapesRef.current.find((s) => s.id === drag.hit.handle.shapeId)
      if (shape) onPatchShape(shape.id, applyHandleDrag(shape, drag.hit, pos.world))
      return
    }

    if (drag?.kind === 'move') {
      const dx = pos.raw.x - drag.last.x
      const dy = pos.raw.y - drag.last.y
      if (!drag.started && (dx !== 0 || dy !== 0)) {
        onBeginMove()
        drag.started = true
      }
      if (drag.started) onMoveSelected(dx, dy)
      drag.last = pos.raw
      return
    }

    if (drag?.kind === 'rect') {
      setDraft({
        kind: 'rect',
        x: drag.start.x,
        y: drag.start.y,
        w: pos.world.x - drag.start.x,
        h: pos.world.y - drag.start.y,
      })
      return
    }

    if (drag?.kind === 'circle') {
      setDraft({
        kind: 'circle',
        cx: drag.start.x,
        cy: drag.start.y,
        r: Math.hypot(pos.world.x - drag.start.x, pos.world.y - drag.start.y),
      })
      return
    }

    if (drag?.kind === 'polygon') {
      const r = Math.hypot(pos.world.x - drag.start.x, pos.world.y - drag.start.y)
      setDraft({
        kind: 'polygon',
        cx: drag.start.x,
        cy: drag.start.y,
        r,
        sides: styleRef.current.polygonSides,
        rotation: atan2Point(drag.start, pos.world),
      })
      return
    }

    if (drag?.kind === 'rotate') {
      if (!drag.started) {
        onBeginMove()
        drag.started = true
      }
      const ang = atan2Point(drag.center, pos.world) - drag.startAngle
      onPatchAll(rotateShapes(drag.originals, new Set(selectedRef.current), drag.center, ang))
      setDraft({ kind: 'rotate', cx: drag.center.x, cy: drag.center.y, x2: pos.world.x, y2: pos.world.y })
      return
    }

    if (drag?.kind === 'marquee') {
      setDraft({
        kind: 'marquee',
        x: drag.start.x,
        y: drag.start.y,
        w: pos.raw.x - drag.start.x,
        h: pos.raw.y - drag.start.y,
      })
      return
    }

    if (lineStartRef.current) {
      const s = lineStartRef.current
      setDraft({ kind: 'line', x1: s.x, y1: s.y, x2: pos.world.x, y2: pos.world.y })
    } else if (polyRef.current.length > 0) {
      setDraft({ kind: 'polyline', points: [...polyRef.current], hover: pos.world })
    } else if (arcRef.current) {
      const a = arcRef.current
      if (a.startAngle == null) {
        const r = Math.hypot(pos.world.x - a.cx, pos.world.y - a.cy)
        setDraft({ kind: 'arc', cx: a.cx, cy: a.cy, r, startAngle: 0, endAngle: 0, stage: 1 })
      } else {
        setDraft({
          kind: 'arc',
          cx: a.cx,
          cy: a.cy,
          r: a.r ?? 0,
          startAngle: a.startAngle,
          endAngle: atan2Point({ x: a.cx, y: a.cy }, pos.world),
          stage: 2,
        })
      }
    } else if (mirrorARef.current) {
      setDraft({ kind: 'mirror', a: mirrorARef.current, b: pos.world })
    }
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    dragRef.current = null
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    const pos = eventPos(
      e,
      drag?.kind === 'rect' || drag?.kind === 'circle' || drag?.kind === 'polygon' || drag?.kind === 'handle',
    )
    if (!pos) return
    if (e.button === 2 && drag?.kind === 'pan' && !drag.moved) {
      finishStrokeAt(pos.world)
      return
    }
    if (e.button !== 0) return

    if (drag?.kind === 'rect') {
      const box = normalizeRect(drag.start.x, drag.start.y, pos.world.x - drag.start.x, pos.world.y - drag.start.y)
      setDraft(null)
      if (box.w > 1e-4 && box.h > 1e-4) {
        onAddShape({
          type: 'rect',
          id: createShapeId(),
          ...box,
          fill: styleRef.current.fill,
          ...strokeOf(styleRef.current),
        })
      }
      return
    }

    if (drag?.kind === 'circle') {
      const r = Math.hypot(pos.world.x - drag.start.x, pos.world.y - drag.start.y)
      setDraft(null)
      if (r > 1e-4) {
        onAddShape({
          type: 'circle',
          id: createShapeId(),
          cx: drag.start.x,
          cy: drag.start.y,
          r,
          fill: styleRef.current.fill,
          ...strokeOf(styleRef.current),
        })
      }
      return
    }

    if (drag?.kind === 'polygon') {
      const r = Math.hypot(pos.world.x - drag.start.x, pos.world.y - drag.start.y)
      setDraft(null)
      if (r > 1e-4) {
        onAddShape({
          type: 'polygon',
          id: createShapeId(),
          cx: drag.start.x,
          cy: drag.start.y,
          r,
          sides: styleRef.current.polygonSides,
          rotation: atan2Point(drag.start, pos.world),
          fill: styleRef.current.fill,
          ...strokeOf(styleRef.current),
        })
      }
      return
    }

    if (drag?.kind === 'rotate') {
      setDraft(null)
      return
    }

    if (drag?.kind === 'marquee') {
      const ids = shapesInMarquee(shapesRef.current, {
        x: drag.start.x,
        y: drag.start.y,
        w: pos.raw.x - drag.start.x,
        h: pos.raw.y - drag.start.y,
      })
      setDraft(null)
      if (drag.additive) {
        const next = new Set(selectedRef.current)
        for (const id of ids) next.add(id)
        onSelect([...next])
      } else {
        onSelect(ids)
      }
    }
  }

  const onPointerLeave = () => {
    if (!dragRef.current) {
      snapRef.current = null
      schedule()
      onCursor(null)
    }
  }

  const onDoubleClick = () => {
    if (toolRef.current === 'polyline') finishPolyline()
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onNativeWheel = (ev: WheelEvent) => {
      ev.preventDefault()
      const pos = eventPos(ev, false)
      if (!pos) return
      const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12
      onCameraChange(zoomAt(cameraRef.current, pos.view, pos.sx, pos.sy, factor))
    }
    canvas.addEventListener('wheel', onNativeWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onNativeWheel)
  }, [onCameraChange])

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      cancelDraw()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div ref={wrapRef} className={cn(winChromeSunken, 'relative min-h-0 flex-1 bg-field overflow-hidden')}>
      <canvas
        ref={canvasRef}
        className='block w-full h-full touch-none cursor-crosshair'
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  )
}
