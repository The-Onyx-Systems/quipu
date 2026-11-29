/**
 * Flat 2D SVG rendering primitives for quipu cords, following the visual
 * language of the reference visualizer (`quipu.html`): plain color lines for
 * cords (no borders, gradients or shadows) and knots with a clear black
 * outline. Shared by every view of the visualizer workspace.
 */

import { cordColor, valueKnots } from './quipu'
import type { Cord } from '../types'

const INK = '#15171B'
const NEUTRAL = '#8d958f'

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function cordLineColor(pattern: string | null | undefined, colored: boolean): string {
  if (!colored) return NEUTRAL
  return cordColor(pattern).base
}

/** Flat hanging cord: a single plain line, no outline. */
export function flatCord(x: number, y: number, length: number, width: number, color: string): string {
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + length}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
}

/** Second component of a composite color code, as flat dashes over the cord. */
export function stripeTicks(x: number, y0: number, y1: number, stripe: string): string {
  return `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${stripe}" stroke-width="1.5" stroke-dasharray="3 7"/>`
}

/** Main rope across the top with its end loop, flat. */
export function mainRope(x0: number, x1: number, y: number): string {
  return (
    `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#7a6a52" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="${x0}" cy="${y}" r="7" fill="none" stroke="#7a6a52" stroke-width="2.2"/>`
  )
}

function knotSimple(x: number, y: number, k: number, color: string): string {
  return (
    `<circle cx="${x}" cy="${y}" r="${4.6 * k}" fill="${color}" stroke="${INK}" stroke-width="1.1"/>` +
    `<path d="M${x - 3.6 * k} ${y - 1.1 * k}Q${x} ${y + 2.4 * k} ${x + 3.6 * k} ${y - 2.2 * k}" ` +
    `fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.6"/>`
  )
}

function knotEight(x: number, y: number, k: number, color: string): string {
  const loops = [-3.4, 3.4]
    .map(
      (offset) =>
        `<ellipse cx="${x}" cy="${y + offset * k}" rx="${4.6 * k}" ry="${3.6 * k}" fill="${color}" stroke="${INK}" stroke-width="1.1"/>`,
    )
    .join('')
  return (
    loops +
    `<path d="M${x - 3.2 * k} ${y - 1.4 * k}L${x + 3.2 * k} ${y + 1.4 * k}M${x + 3.2 * k} ${y - 1.4 * k}L${x - 3.2 * k} ${y + 1.4 * k}" stroke="${INK}" stroke-width="1.2" fill="none"/>`
  )
}

function knotLong(count: number, x: number, y: number, k: number, color: string): string {
  const height = (4.5 + count * 3.4) * k
  const top = y - height / 2
  const width = 3.9 * k
  let out =
    `<rect x="${x - width}" y="${top}" width="${width * 2}" height="${height}" rx="${width}" ` +
    `fill="${color}" stroke="${INK}" stroke-width="1.1"/>`
  for (let j = 0; j < count; j++) {
    const cy = top + (j + 0.55) * (height / count)
    out += `<path d="M${x - width} ${cy + 1 * k}L${x + width} ${cy - 1.2 * k}" stroke="${INK}" stroke-width="0.9" opacity="0.6" fill="none"/>`
  }
  return out
}

/** Knots drawn by decimal position, units at the bottom. Each decimal
 * position owns the vertical zone down to the next position; clusters are
 * scaled to fit their zone and stacked knots keep a small gap, so knots
 * never overlap each other. */
export function knotsFor(
  value: number,
  x: number,
  top: number,
  length: number,
  k: number,
  color: string,
): string {
  const specs = valueKnots(value)
  let out = ''
  specs.forEach((spec, index) => {
    const nextFrac = specs[index + 1]?.yFrac ?? 1.02
    const zonePx = Math.max(0, (nextFrac - 0.03 - spec.yFrac) * length)
    const clusterK =
      spec.kind === 'simple' ? Math.min(k, zonePx / ((spec.count - 1) * 9.8 + 9.2)) : k
    const y = top + spec.yFrac * length
    if (spec.kind === 'simple') {
      for (let j = 0; j < spec.count; j++) out += knotSimple(x, y + j * 9.8 * clusterK, clusterK, color)
    } else if (spec.kind === 'eight') {
      out += knotEight(x, y, clusterK, color)
    } else {
      out += knotLong(spec.count, x, y, clusterK, color)
    }
  })
  return out
}

export interface CordLayout {
  primaries: { cord: Cord; children: Cord[] }[]
}

/** Level-1 cords in recorded order, each with its subsidiary children. */
export function layoutCords(cords: Cord[]): CordLayout {
  const children = new Map<string, Cord[]>()
  const top: Cord[] = []
  for (const cord of cords) {
    if (cord.parent_cord_id) {
      const list = children.get(cord.parent_cord_id) ?? []
      list.push(cord)
      children.set(cord.parent_cord_id, list)
    } else if ((cord.okr_level ?? 1) === 1) {
      top.push(cord)
    }
  }
  top.sort(byOrder)
  for (const list of children.values()) list.sort(byOrder)
  return { primaries: top.map((cord) => ({ cord, children: children.get(cord.cord_id) ?? [] })) }
}

export function byOrder(a: Cord, b: Cord): number {
  const oa = a.recorded_order ?? a.record_index
  const ob = b.recorded_order ?? b.record_index
  if (oa !== ob) return oa - ob
  if (a.record_index !== b.record_index) return a.record_index - b.record_index
  return a.cord_id.localeCompare(b.cord_id)
}

export interface VizLayers {
  colores: boolean
  valores: boolean
  nudos: boolean
  subs: boolean
  grupos: boolean
  segmento: boolean
}
