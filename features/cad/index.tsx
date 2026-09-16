'use client'

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'
import { embeddedAppShell } from '@/lib/embeddedAppShell'
import { useMetaHotkeys } from '@/hooks/useMetaHotkeys'
import { useWindowActive } from '@/hooks/desktop/useWindowActive'
import { BuiltinAppId } from '@/config/desktop'
import { CadCanvas } from './components/CadCanvas'
import { CadStatusBar } from './components/CadStatusBar'
import { CadToolbar } from './components/CadToolbar'
import { useCadState } from './hooks/useCadState'
import { unionBounds } from './hitTest'
import { CAD_TOOL_LABEL, type CadSnapKind, type CadTool } from './types'

const HINT: Record<CadTool, 'hintSelect' | 'hintLine' | 'hintRect' | 'hintCircle' | 'hintPolyline' | 'hintArc' | 'hintPolygon' | 'hintText' | 'hintRotate' | 'hintMirror'> = {
  select: 'hintSelect',
  line: 'hintLine',
  rect: 'hintRect',
  circle: 'hintCircle',
  polyline: 'hintPolyline',
  arc: 'hintArc',
  polygon: 'hintPolygon',
  text: 'hintText',
  rotate: 'hintRotate',
  mirror: 'hintMirror',
}

const SNAP: Record<CadSnapKind, 'snapEnd' | 'snapMid' | 'snapCenter' | 'snapInt' | 'snapGrid'> = {
  end: 'snapEnd',
  mid: 'snapMid',
  center: 'snapCenter',
  int: 'snapInt',
  grid: 'snapGrid',
}

export function CadApp() {
  const t = useTranslations('cad')
  const isActive = useWindowActive(BuiltinAppId.Cad)
  const s = useCadState()

  useMetaHotkeys(isActive, {
    s: () => void s.onSave(),
    n: () => void s.onNew(),
    o: () => void s.onOpen(),
  })

  useEffect(() => {
    if (!isActive) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        s.redo()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        s.selectAll()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        s.deleteSelected()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const selected = s.shapes.filter((sh) => s.selectedIds.includes(sh.id))
  const selectedText = selected.length === 1 && selected[0]?.type === 'text' ? selected[0] : null
  const box = unionBounds(selected)
  const sizeText = box ? `${box.w.toFixed(2)} × ${box.h.toFixed(2)}` : '—'
  const snapHint = s.cursor?.snap ? ` · ${t(SNAP[s.cursor.snap])}` : ''
  const hint = `${t(HINT[s.tool])}${snapHint}`

  return (
    <div className={cn(embeddedAppShell('flex flex-col bg-window text-on-chrome font-pixel'))} {...s.dragProps}>
      <CadToolbar
        tool={s.tool}
        style={s.style}
        canUndo={s.canUndo}
        canRedo={s.canRedo}
        hasSelection={s.selectedIds.length > 0}
        osnap={s.osnap}
        gridSnap={s.gridSnap}
        selectedText={selectedText}
        onToolChange={s.setTool}
        onStyleChange={s.applyStyle}
        onOsnapChange={s.setOsnap}
        onGridSnapChange={s.setGridSnap}
        onTextChange={s.setSelectedText}
        onUndo={s.undo}
        onRedo={s.redo}
        onDelete={s.deleteSelected}
        onClear={() => void s.clearAll()}
        onNew={() => void s.onNew()}
        onOpen={() => void s.onOpen()}
        onSave={() => void s.onSave()}
        onSaveAs={() => void s.onSaveAs()}
        onOffset={() => void s.offsetSelected()}
        onExportSvg={s.exportSvg}
      />
      <div className='flex-1 min-h-0 p-1 flex flex-col'>
        <CadCanvas
          shapes={s.shapes}
          selectedIds={s.selectedIds}
          tool={s.tool}
          style={s.style}
          camera={s.camera}
          osnap={s.osnap}
          gridSnap={s.gridSnap}
          defaultText={t('defaultText')}
          onCameraChange={s.setCamera}
          onCursor={s.setCursor}
          onSelect={s.setSelectedIds}
          onAddShape={s.addShape}
          onBeginMove={s.beginMove}
          onMoveSelected={s.moveSelected}
          onPatchShape={s.patchShape}
          onPatchAll={s.patchAll}
          onMirror={s.mirrorSelected}
          onNeedSelection={s.needSelection}
          onCancelDraw={() => s.setTool('select')}
        />
      </div>
      <CadStatusBar
        x={s.cursor?.x ?? null}
        y={s.cursor?.y ?? null}
        scale={s.camera.scale}
        toolLabel={t(CAD_TOOL_LABEL[s.tool])}
        hint={hint}
        selectedCount={s.selectedIds.length}
        sizeText={sizeText}
        fileName={s.displayPath}
        dirty={s.dirty}
        unsavedLabel={t('unsaved')}
        savedLabel={t('saved')}
        selectedLabel={t('selected')}
        zoomLabel={t('zoom')}
        sizeLabel={t('size')}
      />
    </div>
  )
}
