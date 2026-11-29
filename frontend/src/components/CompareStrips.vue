<script setup lang="ts">
import { computed } from 'vue'
import { cordColor } from '../lib/quipu'
import { cordLineColor, escapeHtml, flatCord, knotsFor, layoutCords, mainRope } from '../lib/render'
import type { Cord } from '../types'

export interface CompareStrip {
  id: string
  label: string
  cords: Cord[]
}

const props = defineProps<{
  strips: CompareStrip[]
  compareOptions: { id: string; label: string }[]
}>()

const emit = defineEmits<{
  select: [cordId: string]
  addCompare: [quipuId: string]
  removeCompare: [quipuId: string]
}>()

const SP = 22
const L = 150
const ROPE = 30
const TITLE_H = 34
const DIFF_H = 18
const STRIP_H = TITLE_H + L + 64 + DIFF_H

const layouts = computed(() =>
  props.strips.map((strip) => ({
    ...strip,
    primaries: layoutCords(strip.cords).primaries,
  })),
)

const contentW = computed(() => {
  const maxN = Math.max(1, ...layouts.value.map((strip) => strip.primaries.length))
  return Math.max(680, 40 + maxN * SP + 40)
})

const svgH = computed(() => STRIP_H * Math.max(1, layouts.value.length))

const svgContent = computed(() => {
  const strips = layouts.value
  if (!strips.length) return ''
  const reference = strips[0]!
  let out = ''
  strips.forEach((strip, stripIndex) => {
    const top = stripIndex * STRIP_H
    const isReference = stripIndex === 0
    const n = strip.primaries.length
    out += `<text x="8" y="${top + 20}" class="cmp-title">${escapeHtml(strip.label)}${isReference ? ' · referencia' : ''}</text>`

    // Group bands from okr_group_id, alternating like the reference visualizer.
    let bandStart = 0
    for (let i = 1; i <= n; i++) {
      const currentId = strip.primaries[bandStart]!.cord.okr_group_id ?? null
      const nextId = i < n ? strip.primaries[i]!.cord.okr_group_id ?? null : null
      if (i === n || nextId !== currentId) {
        if (currentId !== null) {
          const x0 = 20 + bandStart * SP
          const x1 = 20 + (i - 1) * SP + SP
          out +=
            `<rect x="${x0}" y="${top + TITLE_H - 12}" width="${x1 - x0}" height="${L + 56}" rx="6" class="cmp-band${bandStart % 2 ? ' alt' : ''}"/>` +
            `<text x="${x0 + 4}" y="${top + TITLE_H + 2}" class="cmp-band-label">G${currentId}</text>`
        }
        bandStart = i
      }
    }

    const ropeY = top + TITLE_H + ROPE - 20
    out += mainRope(14, 14 + Math.max(1, n - 1) * SP + 8, ropeY)

    strip.primaries.forEach((item, index) => {
      const x = 20 + index * SP + SP / 2
      const cord = item.cord
      const color = cordColor(cord.color_pattern)
      out +=
        `<g class="viz-cord" data-id="${cord.cord_id}">` +
        flatCord(x, ropeY, L, 3.4, cordLineColor(cord.color_pattern, true)) +
        (cord.total_value !== null ? knotsFor(cord.total_value, x, ropeY, L, 0.6, color.base) : '') +
        `<text transform="translate(${x},${ropeY + L + 14}) rotate(90)" class="viz-value viz-value-rot">${cord.total_value ?? '—'}</text>` +
        `</g>`
    })

    // Diff dots against the reference strip, under this strip's cords.
    if (!isReference) {
      const count = Math.min(reference.primaries.length, strip.primaries.length)
      const dotY = ropeY + L + 52
      for (let i = 0; i < count; i++) {
        const a = reference.primaries[i]!.cord
        const b = strip.primaries[i]!.cord
        const valueDiff = a.total_value !== b.total_value
        const colorDiff = (a.color_pattern ?? '') !== (b.color_pattern ?? '')
        if (valueDiff || colorDiff) {
          const x = 20 + i * SP + SP / 2
          out += `<circle cx="${x}" cy="${dotY}" r="3.2" class="cmp-dot ${valueDiff ? 'value' : 'color'}"/>`
        }
      }
    }
  })
  return out
})

function stats(prims: { cord: Cord; children: Cord[] }[]) {
  const cords = prims.map((item) => item.cord)
  const withValue = cords.filter((cord) => cord.total_value !== null)
  const values = withValue.map((cord) => cord.total_value ?? 0)
  const groups = new Set(
    cords.map((cord) => cord.okr_group_id).filter((id) => id !== null && id !== undefined),
  )
  return {
    count: cords.length,
    withValue: withValue.length,
    groups: groups.size,
    total: values.reduce((sum, value) => sum + value, 0),
    max: values.length ? Math.max(...values) : 0,
    mean: withValue.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / withValue.length) : 0,
  }
}

const rows = computed(() => {
  if (layouts.value.length < 2) return []
  const referenceStats = stats(layouts.value[0]!.primaries)
  const equality = layouts.value.slice(1).map((strip) => {
    const count = Math.min(layouts.value[0]!.primaries.length, strip.primaries.length)
    let value = 0
    let color = 0
    for (let i = 0; i < count; i++) {
      const a = layouts.value[0]!.primaries[i]!.cord
      const b = strip.primaries[i]!.cord
      if (a.total_value === b.total_value) value += 1
      if ((a.color_pattern ?? '') === (b.color_pattern ?? '')) color += 1
    }
    return {
      value: count ? Math.round((value / count) * 100) : 0,
      color: count ? Math.round((color / count) * 100) : 0,
    }
  })
  const metrics: { label: string; values: (string | number)[] }[] = []
  const statKeys: [string, keyof ReturnType<typeof stats>][] = [
    ['Cuerdas', 'count'],
    ['Con valor', 'withValue'],
    ['Grupos', 'groups'],
    ['Total', 'total'],
    ['Máximo', 'max'],
    ['Media', 'mean'],
  ]
  for (const [label, key] of statKeys) {
    metrics.push({
      label,
      values: layouts.value.map((strip, index) => {
        const value = stats(strip.primaries)[key]
        if (index === 0) return value
        const delta = value - referenceStats[key]
        return `${value} (${delta > 0 ? '+' : ''}${delta})`
      }),
    })
  }
  metrics.push({ label: 'Valor igual (posición)', values: equality.map((eq) => `${eq.value}%`) })
  metrics.push({ label: 'Color igual (posición)', values: equality.map((eq) => `${eq.color}%`) })
  return metrics
})

function onStripClick(event: MouseEvent) {
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}

function onAdd(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (id) {
    emit('addCompare', id)
    ;(event.target as HTMLSelectElement).value = ''
  }
}
</script>

<template>
  <div class="ws-view board-scroll compare-view">
    <div class="compare-head">
      <label class="compare-select">
        <span>Añadir ficha (máx. 3)</span>
        <select @change="onAdd">
          <option value="">Selecciona…</option>
          <option v-for="option in compareOptions" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>
      <div class="compare-chips">
        <span v-for="(strip, index) in strips" :key="strip.id" class="compare-chip">
          {{ strip.label }}{{ index === 0 ? ' · referencia' : '' }}
          <button
            v-if="index > 0"
            class="chip-x"
            type="button"
            :aria-label="`Quitar ${strip.label} de la comparación`"
            @click="emit('removeCompare', strip.id)"
          >
            ×
          </button>
        </span>
      </div>
    </div>

    <div class="compare-canvas">
      <svg
        v-if="layouts.some((strip) => strip.primaries.length)"
        class="compare-svg"
        :width="contentW"
        :height="svgH"
        :viewBox="`0 0 ${contentW} ${svgH}`"
        role="img"
        aria-label="Comparación de secuencias de quipus"
        v-html="svgContent"
        @click="onStripClick"
      />
      <p v-else class="ws-empty">Sin cuerdas registradas para comparar.</p>
    </div>

    <table v-if="rows.length" class="compare-table">
      <thead>
        <tr>
          <th></th>
          <th v-for="strip in strips" :key="strip.id">{{ strip.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label">
          <td>{{ row.label }}</td>
          <td v-for="(value, index) in row.values" :key="index">{{ value }}</td>
        </tr>
      </tbody>
    </table>
    <p class="board-note">
      Las tiras se apilan y se alinean por posición ordinal; la primera actúa como referencia. Los
      puntos marcan diferencias por posición: rojo valor, azul color, partido ambas. La
      comparación no afirma que las fichas compartan significado.
    </p>
  </div>
</template>
