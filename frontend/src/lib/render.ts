/**
 * Shared SVG rendering primitives for quipu cords, ported from the
 * reference visualizer (`quipu.html`). Used by both the embedded viewer
 * and the full-viewport workspace.
 */

import { cordColor, mix, valueKnots } from './quipu'
import type { Cord } from '../types'

export function buildGradientIds(cords: Cord[]): Map<string, string> {
  const ids = new Map<string, string>()
  for (const cord of cords) {
    const color = cordColor(cord.color_pattern)
    for (const hex of [color.base, color.stripe]) {
      if (hex && !ids.has(hex)) ids.set(hex, `c${ids.size}`)
    }
  }
  return ids
}

export function buildDefs(ids: Map<string, string>): string {
  let defs = ''
  for (const [hex, id] of ids) {
    defs +=
      `<linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${mix(hex, true, 0.3)}"/>` +
      `<stop offset=".55" stop-color="${hex}"/>` +
      `<stop offset="1" stop-color="${mix(hex, false, 0.42)}"/></linearGradient>` +
      `<radialGradient id="r-${id}" cx=".35" cy=".3" r=".85">` +
      `<stop offset="0" stop-color="${mix(hex, true, 0.5)}"/>` +
      `<stop offset="1" stop-color="${hex}"/></radialGradient>`
  }
  return defs
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function gid(hex: string, ids: Map<string, string>): string {
  return ids.get(hex) ?? 'c0'
}

function knotSimple(x: number, y: number, k: number, color: string, ids: Map<string, string>): string {
  return (
    `<ellipse cx="${x + 1.4}" cy="${y + 2.2}" rx="${4.7 * k}" ry="${4.3 * k}" fill="rgba(0,0,0,.14)"/>` +
    `<circle cx="${x}" cy="${y}" r="${4.6 * k}" fill="url(#r-${gid(color, ids)})"/>` +
    `<path d="M${x - 3.9 * k} ${y - 1.3 * k}Q${x} ${y + 2.5 * k} ${x + 3.9 * k} ${y - 2.7 * k}" ` +
    `fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${1.1 * k}"/>`
  )
}

function knotEight(x: number, y: number, k: number, color: string, ids: Map<string, string>): string {
  const loops = [-3.9, 3.9]
    .map(
      (offset) =>
        `<ellipse cx="${x}" cy="${y + offset * k}" rx="${4.9 * k}" ry="${3.8 * k}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="${4.2 * k}"/>` +
        `<ellipse cx="${x}" cy="${y + offset * k}" rx="${4.9 * k}" ry="${3.8 * k}" fill="none" stroke="url(#g-${gid(color, ids)})" stroke-width="${2.5 * k}"/>`,
    )
    .join('')
  return (
    loops +
    `<path d="M${x - 3.5 * k} ${y - 1.5 * k}L${x + 3.5 * k} ${y + 1.5 * k}M${x + 3.5 * k} ${y - 1.5 * k}L${x - 3.5 * k} ${y + 1.5 * k}" stroke="rgba(0,0,0,.45)" stroke-width="${1.2 * k}"/>`
  )
}

function knotLong(count: number, x: number, y: number, k: number, color: string, ids: Map<string, string>): string {
  const height = (5 + count * 3.6) * k
  const top = y - height / 2
  const width = 4.3 * k
  let out =
    `<ellipse cx="${x + 1.4}" cy="${y + 2.2}" rx="${width}" ry="${height / 2}" fill="rgba(0,0,0,.14)"/>` +
    `<rect x="${x - width}" y="${top}" width="${width * 2}" height="${height}" rx="${width}" fill="url(#g-${gid(color, ids)})"/>`
  for (let j = 0; j < count; j++) {
    const cy = top + (j + 0.55) * (height / count)
    out +=
      `<path d="M${x - width} ${cy + 1.1 * k}Q${x} ${cy + 3.1 * k} ${x + width} ${cy - 1.4 * k}" ` +
      `fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${1.1 * k}"/>`
  }
  return out
}

/** Knots drawn along a cord by decimal position, units at the bottom. */
export function knotsFor(
  value: number,
  x: number,
  top: number,
  length: number,
  k: number,
  color: string,
  ids: Map<string, string>,
): string {
  let out = ''
  for (const spec of valueKnots(value)) {
    const y = top + spec.yFrac * length
    if (spec.kind === 'simple') {
      for (let j = 0; j < spec.count; j++) out += knotSimple(x, y + j * 8.6 * k, k, color, ids)
    } else if (spec.kind === 'eight') {
      out += knotEight(x, y, k, color, ids)
    } else {
      out += knotLong(spec.count, x, y, k, color, ids)
    }
  }
  return out
}

/** Cylindrical hanging cord with a soft drop shadow and highlight. */
export function rope(x: number, y: number, length: number, width: number, color: string, ids: Map<string, string>): string {
  return (
    `<rect x="${x - width / 2 + 1.6}" y="${y + 2.4}" width="${width}" height="${length}" rx="${width / 2}" fill="rgba(0,0,0,.15)"/>` +
    `<rect x="${x - width / 2}" y="${y}" width="${width}" height="${length}" rx="${width / 2}" fill="url(#g-${gid(color, ids)})"/>` +
    `<rect x="${x - width * 0.24}" y="${y + 1.2}" width="${Math.max(0.9, width * 0.16)}" height="${Math.max(1, length - 2.4)}" rx="0.5" fill="rgba(255,255,255,.3)"/>`
  )
}

/** Thin overlay line for the second component of a composite color code. */
export function stripeLine(x: number, y0: number, y1: number, stripe: string): string {
  return `<line x1="${x + 1.4}" y1="${y0}" x2="${x + 1.4}" y2="${y1}" stroke="${stripe}" stroke-width="1.4" opacity=".85"/>`
}

/** Main rope across the top of a quipu with its end loop. */
export function mainRope(x0: number, x1: number, y: number): string {
  return (
    `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" class="viz-main-rope"/>` +
    `<circle cx="${x0}" cy="${y}" r="8" class="viz-end-loop"/>`
  )
}

export interface CordLayout {
  primaries: { cord: Cord; children: Cord[] }[]
}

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
