'use client'

import {
  Circle,
  CircleDot,
  Download,
  FlipHorizontal2,
  Hexagon,
  Minus,
  MousePointer2,
  MoveHorizontal,
  RotateCw,
  Spline,
  Square,
  Trash2,
  Type,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button, Checkbox, Input, Select } from '@/components/ui'
import { cn } from '@/lib/cn'
import {
  CAD_FONT_SIZES,
  CAD_LINE_TYPES,
  CAD_LINE_WIDTHS,
  CAD_PALETTE,
  CAD_POLYGON_SIDES,
  CAD_TOOL_LABEL,
  type CadStyleState,
  type CadText,
  type CadTool,
} from '../types'

const DRAW_TOOLS: { id: CadTool; icon: typeof MousePointer2 }[] = [
  { id: 'select', icon: MousePointer2 },
  { id: 'line', icon: Minus },
  { id: 'rect', icon: Square },
  { id: 'circle', icon: Circle },
  { id: 'polyline', icon: Spline },
  { id: 'arc', icon: CircleDot },
  { id: 'polygon', icon: Hexagon },
  { id: 'text', icon: Type },
]

const EDIT_TOOLS: { id: CadTool; icon: typeof RotateCw }[] = [
  { id: 'rotate', icon: RotateCw },
  { id: 'mirror', icon: FlipHorizontal2 },
]

type Props = {
  tool: CadTool
  style: CadStyleState
  canUndo: boolean
  canRedo: boolean
  hasSelection: boolean
  osnap: boolean
  gridSnap: boolean
  selectedText: Nullable<CadText>
  onToolChange: (tool: CadTool) => void
  onStyleChange: (patch: Partial<CadStyleState>) => void
  onOsnapChange: (v: boolean) => void
  onGridSnapChange: (v: boolean) => void
  onTextChange: (text: string) => void
  onUndo: () => void
  onRedo: () => void
  onDelete: () => void
  onClear: () => void
  onNew: () => void
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onOffset: () => void
  onExportSvg: () => void
}

export function CadToolbar({
  tool,
  style,
  canUndo,
  canRedo,
  hasSelection,
  osnap,
  gridSnap,
  selectedText,
  onToolChange,
  onStyleChange,
  onOsnapChange,
  onGridSnapChange,
  onTextChange,
  onUndo,
  onRedo,
  onDelete,
  onClear,
  onNew,
  onOpen,
  onSave,
  onSaveAs,
  onOffset,
  onExportSvg,
}: Props) {
  const t = useTranslations('cad')

  return (
    <div className='shrink-0 flex flex-col border-b border-chrome-dark bg-chrome'>
      <div className='flex flex-wrap items-center gap-1 px-2 py-1.5 border-b border-chrome-dark/60'>
        <Button size='sm' onClick={onNew} title={t('new')}>
          {t('new')}
        </Button>
        <Button size='sm' onClick={onOpen} title={t('open')}>
          {t('open')}
        </Button>
        <Button size='sm' onClick={onSave} title={t('save')}>
          {t('save')}
        </Button>
        <Button size='sm' onClick={onSaveAs} title={t('saveAs')}>
          {t('saveAs')}
        </Button>
        <Button size='sm' onClick={onExportSvg} title={t('exportSvg')}>
          <Download size={12} />
          <span className='max-md:hidden'>{t('exportSvg')}</span>
        </Button>
        <div className='w-px h-5 bg-chrome-dark/50 mx-1' />
        <Button size='sm' disabled={!canUndo} onClick={onUndo} title={t('undo')}>
          {t('undo')}
        </Button>
        <Button size='sm' disabled={!canRedo} onClick={onRedo} title={t('redo')}>
          {t('redo')}
        </Button>
        <div className='w-px h-5 bg-chrome-dark/50 mx-1' />
        <span title={t('osnapHint')}>
          <Checkbox
            className='text-[11px]'
            label={t('osnap')}
            checked={osnap}
            onChange={(e) => onOsnapChange(e.target.checked)}
          />
        </span>
        <span title={t('gridSnapHint')}>
          <Checkbox
            className='text-[11px]'
            label={t('gridSnap')}
            checked={gridSnap}
            onChange={(e) => onGridSnapChange(e.target.checked)}
          />
        </span>
      </div>

      <div className='flex flex-wrap items-center gap-1 px-2 py-1.5'>
        <div className='flex items-center gap-0.5'>
          {DRAW_TOOLS.map(({ id, icon: Icon }) => (
            <Button
              key={id}
              size='sm'
              variant={tool === id ? 'pressed' : 'raised'}
              active={tool === id}
              aria-pressed={tool === id}
              title={t(CAD_TOOL_LABEL[id])}
              aria-label={t(CAD_TOOL_LABEL[id])}
              onClick={() => onToolChange(id)}
            >
              <Icon size={12} />
              <span className='max-md:hidden'>{t(CAD_TOOL_LABEL[id])}</span>
            </Button>
          ))}
        </div>

        <div className='w-px h-5 bg-chrome-dark/50 mx-0.5' />

        {EDIT_TOOLS.map(({ id, icon: Icon }) => (
          <Button
            key={id}
            size='sm'
            variant={tool === id ? 'pressed' : 'raised'}
            active={tool === id}
            aria-pressed={tool === id}
            disabled={!hasSelection}
            title={t(CAD_TOOL_LABEL[id])}
            aria-label={t(CAD_TOOL_LABEL[id])}
            onClick={() => onToolChange(id)}
          >
            <Icon size={12} />
            <span className='max-md:hidden'>{t(CAD_TOOL_LABEL[id])}</span>
          </Button>
        ))}
        <Button size='sm' disabled={!hasSelection} onClick={onOffset} title={t('offset')}>
          <MoveHorizontal size={12} />
          <span className='max-md:hidden'>{t('offset')}</span>
        </Button>

        <div className='w-px h-5 bg-chrome-dark/50 mx-0.5' />

        <Button size='sm' disabled={!hasSelection} onClick={onDelete} title={t('delete')}>
          <Trash2 size={12} />
          <span className='max-md:hidden'>{t('delete')}</span>
        </Button>
        <Button size='sm' onClick={onClear} title={t('clear')}>
          {t('clear')}
        </Button>

        <div className='w-px h-5 bg-chrome-dark/50 mx-0.5' />

        <span className='text-[10px] text-muted'>{t('lineType')}</span>
        <Select
          size='sm'
          className='w-[5.5rem]'
          aria-label={t('lineType')}
          value={style.lineType}
          options={CAD_LINE_TYPES.map((v) => ({
            value: v,
            label: t(v === 'solid' ? 'lineSolid' : v === 'dash' ? 'lineDash' : 'lineDashdot'),
          }))}
          onChange={(v) => onStyleChange({ lineType: v as CadStyleState['lineType'] })}
        />

        <span className='text-[10px] text-muted'>{t('lineWidth')}</span>
        <Select
          size='sm'
          className='w-[4.5rem]'
          aria-label={t('lineWidth')}
          value={String(style.lineWidth)}
          options={CAD_LINE_WIDTHS.map((w) => ({ value: String(w), label: `${w}px` }))}
          onChange={(v) => onStyleChange({ lineWidth: Number(v) })}
        />

        <Checkbox label={t('fill')} checked={style.fill} onChange={(e) => onStyleChange({ fill: e.target.checked })} />

        <span className='text-[10px] text-muted'>{t('sides')}</span>
        <Select
          size='sm'
          className='w-[3.5rem]'
          aria-label={t('sides')}
          value={String(style.polygonSides)}
          options={CAD_POLYGON_SIDES.map((n) => ({ value: String(n), label: String(n) }))}
          onChange={(v) => onStyleChange({ polygonSides: Number(v) })}
        />

        <span className='text-[10px] text-muted' title={t('fontSize')}>
          {t('fontSize')}
        </span>
        <Select
          size='sm'
          className='w-[4.2rem]'
          aria-label={t('fontSize')}
          value={String(selectedText?.fontSize ?? style.fontSize)}
          options={CAD_FONT_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
          onChange={(v) => onStyleChange({ fontSize: Number(v) })}
        />

        {selectedText ? (
          <>
            <span className='text-[10px] text-muted'>{t('textContent')}</span>
            <Input
              size='sm'
              className='w-28'
              value={selectedText.text}
              title={t('textContent')}
              onChange={(e) => onTextChange(e.target.value)}
            />
          </>
        ) : null}

        <div className='w-px h-5 bg-chrome-dark/50 mx-0.5' />

        <div
          className='w-6 h-6 shrink-0 border-2 border-t-chrome-dark border-l-chrome-dark border-r-chrome-light border-b-chrome-light'
          style={{ background: style.color }}
          title={t('color')}
        />
        <div className='grid grid-cols-[repeat(8,14px)] gap-0.5'>
          {CAD_PALETTE.map((c) => (
            <button
              key={c}
              type='button'
              aria-label={c}
              title={c}
              className={cn(
                'w-[14px] h-[14px] border border-chrome-dark',
                style.color.toLowerCase() === c && 'outline outline-[var(--window-title-active)]',
              )}
              style={{ background: c }}
              onClick={() => onStyleChange({ color: c })}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
