export function percent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}

export function pValue(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return value < 0.001 ? '<0,001' : value.toFixed(3).replace('.', ',')
}

export function patternLabel(pattern: string | null | undefined): string {
  if (pattern === 'state') return 'Bloque estatal'
  if (pattern === 'local') return 'Bloque local'
  return 'Sin patrón'
}

export const VALUE_STATUS_LABELS: Record<string, string> = {
  available: 'disponible',
  no_knots: 'sin nudos',
  omitted_knots: 'nudos omitidos',
  invalid_contribution: 'aporte no válido',
}

export const COLOR_STATUS_LABELS: Record<string, string> = {
  complete: 'completo',
  partial: 'parcial',
  absent: 'ausente',
}

export function valueStatusLabel(status: string): string {
  return VALUE_STATUS_LABELS[status] ?? status
}

export function colorStatusLabel(status: string): string {
  return COLOR_STATUS_LABELS[status] ?? status
}

/** Estado multi-line: value availability on one line, color completeness on the next. */
export function valueStatusTitle(status: string): string {
  const label = VALUE_STATUS_LABELS[status] ?? status
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function colorStatusTitle(status: string): string {
  return `Color ${COLOR_STATUS_LABELS[status] ?? status}`
}

export function cordOrderLabel(cord: {
  recorded_order: number | null
  record_index: number
}): string {
  return String(cord.recorded_order ?? cord.record_index)
}
