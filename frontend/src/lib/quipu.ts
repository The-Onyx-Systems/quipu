/**
 * Cord rendering primitives ported from the reference visualizer
 * (`quipu.html`): Ascher palette, cylindrical rope gradients and knots
 * placed by decimal position (units, tens, hundreds, thousands).
 */

export const ASCHER_COLORS: Record<string, { hex: string; name: string }> = {
  W: { hex: '#F1EBDC', name: 'Blanco' },
  KB: { hex: '#B9985F', name: 'Caqui' },
  MB: { hex: '#7A5236', name: 'Marrón medio' },
  R: { hex: '#BC3530', name: 'Rojo' },
  B: { hex: '#2F63A6', name: 'Azul' },
  G: { hex: '#3F8C5C', name: 'Verde' },
  Y: { hex: '#E0A91F', name: 'Amarillo' },
  BK: { hex: '#15171B', name: 'Negro' },
}

const FALLBACK_COLORS = ['#7d8a8f', '#8f7d6b', '#6b8f7d', '#8a6b8f', '#8f8a6b', '#6b7d8f']

export interface CordColor {
  base: string
  stripe: string | null
  label: string
  known: boolean
}

function tokenColor(token: string): { hex: string; known: boolean } {
  const ascher = ASCHER_COLORS[token]
  if (ascher) return { hex: ascher.hex, known: true }
  let hash = 0
  for (const char of token) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return { hex: FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? '#7d8a8f', known: false }
}

/**
 * Resolves a color code such as `KB`, `W:KB` or an undocumented code.
 * Composite codes keep the first component as base and the second as a
 * stripe; unknown codes get a stable muted tone and always keep their
 * textual label visible.
 */
export function cordColor(pattern: string | null | undefined): CordColor {
  const code = (pattern ?? '').trim()
  if (!code) return { base: '#c6ccc7', stripe: null, label: 'Sin código', known: false }
  const tokens = code.split(':').filter(Boolean)
  const base = tokenColor(tokens[0] ?? code)
  const stripe = tokens.length > 1 ? tokenColor(tokens[1] ?? code).hex : null
  return { base: base.hex, stripe, label: code, known: base.known }
}

export function mix(hex: string, toLight: boolean, amount: number): string {
  const value = parseInt(hex.slice(1), 16)
  const target = toLight ? 255 : 0
  const channel = (raw: number) =>
    Math.round(raw + (target - raw) * amount)
      .toString(16)
      .padStart(2, '0')
  return `#${channel(value >> 16)}${channel((value >> 8) & 255)}${channel(value & 255)}`
}

export interface KnotSpec {
  yFrac: number
  count: number
  kind: 'simple' | 'long' | 'eight'
}

/** Vertical fractions measured from the top of the hanging cord. */
const POSITION_FRACS = [0.84, 0.62, 0.4, 0.18, 0.07]

/**
 * Knots are drawn by decimal position, as in the reference visualizer:
 * units use figure-eight (1) or long knots (2–9); tens and above stack
 * simple knots. Values above 99,999 are drawn capped; tooltips always
 * show the exact recorded value.
 */
export function valueKnots(value: number): KnotSpec[] {
  const clamped = Math.min(Math.max(0, Math.round(value)), 99999)
  const digits = String(clamped).split('').map(Number)
  const specs: KnotSpec[] = []
  digits.forEach((digit, index) => {
    if (!digit) return
    const position = digits.length - 1 - index
    const yFrac = POSITION_FRACS[position] ?? POSITION_FRACS[POSITION_FRACS.length - 1]!
    if (position === 0) {
      specs.push(digit === 1 ? { yFrac, count: 1, kind: 'eight' } : { yFrac, count: digit, kind: 'long' })
    } else {
      specs.push({ yFrac, count: digit, kind: 'simple' })
    }
  })
  return specs
}
