<script setup lang="ts">
import { computed } from 'vue'
import { cordColor } from '../lib/quipu'
import {
  cordLineColor,
  escapeHtml,
  flatCord,
  knotsFor,
  layoutCords,
  mainRope,
  type VizLayers,
} from '../lib/render'
import { cordOrderLabel, percent } from '../lib/format'
import type { Cord } from '../types'

const props = defineProps<{
  cords: Cord[]
  highlightIds?: string[]
  layers: VizLayers
}>()

const emit = defineEmits<{ select: [cordId: string] }>()

const layout = computed(() => layoutCords(props.cords))

interface Group {
  id: number | null
  items: { cord: Cord; children: Cord[] }[]
}

/** Contiguous runs sharing okr_group_id, in recorded order. */
const groups = computed<Group[]>(() => {
  const result: Group[] = []
  for (const item of layout.value.primaries) {
    const id = item.cord.okr_group_id ?? null
    const last = result[result.length - 1]
    if (last && last.id === id && id !== null) {
      last.items.push(item)
    } else {
      result.push({ id, items: [item] })
    }
  }
  return result
})

const hasGroups = computed(() => groups.value.some((group) => group.id !== null))

function groupStats(group: Group) {
  const cords = group.items.map((item) => item.cord)
  const withValue = cords.filter((cord) => cord.total_value !== null)
  const sum = withValue.reduce((total, cord) => total + (cord.total_value ?? 0), 0)
  const coverage = cords.length ? withValue.length / cords.length : 0
  return { sum, coverage }
}

const CARD_W = 320
const CARD_L = 120
const CARD_ROPE = 26

function groupSvg(group: Group): string {
  const n = group.items.length
  const spacing = Math.min(26, Math.max(9, (CARD_W - 48) / Math.max(1, n)))
  const highlight = new Set(props.highlightIds)
  let out = mainRope(14, 14 + (n - 0.5) * spacing + 6, CARD_ROPE)
  group.items.forEach((item, index) => {
    const x = 24 + index * spacing
    const color = cordColor(item.cord.color_pattern)
    const lit = highlight.size === 0 || highlight.has(item.cord.cord_id)
    const lineColor = cordLineColor(item.cord.color_pattern, props.layers.colores)
    let g = `<g class="viz-cord${lit ? '' : ' viz-dim'}" data-id="${item.cord.cord_id}">`
    if (highlight.has(item.cord.cord_id)) {
      g += `<rect x="${x - spacing / 2 + 1}" y="6" width="${spacing - 2}" height="${CARD_L + 40}" rx="5" class="viz-band"/>`
    }
    g += flatCord(x, CARD_ROPE, CARD_L, 3.2, lineColor)
    if (props.layers.nudos && item.cord.total_value !== null) {
      g += knotsFor(item.cord.total_value, x, CARD_ROPE, CARD_L, 0.62, props.layers.colores ? color.base : '#a9b1ab')
    }
    if (props.layers.valores && spacing >= 15) {
      g += `<text x="${x}" y="${CARD_ROPE + CARD_L + 16}" class="viz-value">${item.cord.total_value ?? '—'}</text>`
    }
    if (spacing >= 15) {
      g += `<text x="${x}" y="${CARD_ROPE - 8}" class="viz-order">${cordOrderLabel(item.cord)}</text>`
    }
    g += `<rect x="${x - spacing / 2 + 1}" y="${CARD_ROPE - 18}" width="${Math.max(8, spacing - 2)}" height="${CARD_L + 36}" fill="transparent"/>`
    out += g + '</g>'
  })
  return out
}

function onClick(event: MouseEvent) {
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}
</script>

<template>
  <div class="ws-view board-scroll" @click="onClick">
    <div v-if="!layout.primaries.length" class="ws-empty">Sin cuerdas registradas para esta ficha.</div>
    <div v-else class="groups-grid">
      <section v-for="(group, index) in groups" :key="index" class="group-card">
        <header>
          <b>{{ group.id !== null ? `Grupo ${group.id}` : 'Sin grupo registrado' }}</b>
          <span>
            {{ group.items.length }} cuerdas · Σ {{ groupStats(group).sum }} ·
            cobertura {{ percent(groupStats(group).coverage) }}
          </span>
        </header>
        <svg
          :viewBox="`0 0 ${CARD_W} ${CARD_L + 66}`"
          class="group-svg"
          role="img"
          :aria-label="`Grupo de ${group.items.length} cuerdas`"
          v-html="groupSvg(group)"
        />
      </section>
    </div>
    <p v-if="!hasGroups && layout.primaries.length" class="board-note">
      Esta ficha no registra identificadores de grupo; las cuerdas se muestran en bloques
      consecutivos solo para facilitar la lectura.
    </p>
  </div>
</template>
