import { dashPattern, normalizeRect, type CadLineType, type CadShape } from './types'
import { polygonOf, polylineClosed } from './geom'
import { unionBounds } from './hitTest'

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function paint(color: string, lineWidth: number, lineType: CadLineType | undefined, fill: boolean): string {
  const dash = dashPattern(lineType, lineWidth)
  const dashAttr = dash.length ? ` stroke-dasharray="${dash.join(' ')}"` : ''
  const fillAttr = fill ? ` fill="${color}" fill-opacity="0.35"` : ' fill="none"'
  return `${fillAttr} stroke="${color}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}`
}

function shapeSvg(shape: CadShape): string {
  if (shape.type === 'line') {
    return `<line x1="${shape.x1}" y1="${shape.y1}" x2="${shape.x2}" y2="${shape.y2}" ${paint(shape.color, shape.lineWidth, shape.lineType, false)} />`
  }
  if (shape.type === 'rect') {
    const r = normalizeRect(shape.x, shape.y, shape.w, shape.h)
    return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" ${paint(shape.color, shape.lineWidth, shape.lineType, shape.fill)} />`
  }
  if (shape.type === 'circle') {
    return `<circle cx="${shape.cx}" cy="${shape.cy}" r="${shape.r}" ${paint(shape.color, shape.lineWidth, shape.lineType, shape.fill)} />`
  }
  if (shape.type === 'arc') {
    const a0 = {
      x: shape.cx + shape.r * Math.cos(shape.startAngle),
      y: shape.cy + shape.r * Math.sin(shape.startAngle),
    }
    const a1 = { x: shape.cx + shape.r * Math.cos(shape.endAngle), y: shape.cy + shape.r * Math.sin(shape.endAngle) }
    let sweep = shape.endAngle - shape.startAngle
    while (sweep <= 0) sweep += Math.PI * 2
    while (sweep > Math.PI * 2) sweep -= Math.PI * 2
    const large = sweep > Math.PI ? 1 : 0
    return `<path d="M ${a0.x} ${a0.y} A ${shape.r} ${shape.r} 0 ${large} 1 ${a1.x} ${a1.y}" ${paint(shape.color, shape.lineWidth, shape.lineType, false)} />`
  }
  if (shape.type === 'polygon') {
    const pts = polygonOf(shape)
      .map((p) => `${p.x},${p.y}`)
      .join(' ')
    return `<polygon points="${pts}" ${paint(shape.color, shape.lineWidth, shape.lineType, shape.fill)} />`
  }
  if (shape.type === 'text') {
    return `<g transform="translate(${shape.x} ${shape.y}) scale(1 -1)"><text x="0" y="0" fill="${shape.color}" font-size="${shape.fontSize}" font-family="Tahoma, sans-serif">${esc(shape.text)}</text></g>`
  }
  const pts = shape.points
  if (pts.length < 2) return ''
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const closed = polylineClosed(shape)
  return `<path d="${d}${closed ? ' Z' : ''}" ${paint(shape.color, shape.lineWidth, shape.lineType, Boolean(shape.fill && closed))} />`
}

export function shapesToSvg(shapes: readonly CadShape[]): string {
  const box = unionBounds(shapes) ?? { x: 0, y: 0, w: 100, h: 100 }
  const pad = 8
  const x = box.x - pad
  const y = box.y - pad
  const w = Math.max(1, box.w + pad * 2)
  const h = Math.max(1, box.h + pad * 2)
  const body = shapes.map(shapeSvg).filter(Boolean).join('\n  ')
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${-(y + h)} ${w} ${h}" width="${w}" height="${h}">
  <g transform="scale(1 -1)">
  ${body}
  </g>
</svg>
`
}

export function downloadSvg(svg: string, fileName: string): void {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName.endsWith('.svg') ? fileName : `${fileName}.svg`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
