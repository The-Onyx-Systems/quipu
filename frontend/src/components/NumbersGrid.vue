<script setup lang="ts">
import { computed } from 'vue'
import { cordColor } from '../lib/quipu'
import { escapeHtml, layoutCords } from '../lib/render'
import { cordOrderLabel } from '../lib/format'
import type { Cord } from '../types'

const props = defineProps<{
  cords: Cord[]
  highlightIds?: string[]
}>()

const emit = defineEmits<{ select: [cordId: string] }>()

const layout = computed(() => layoutCords(props.cords))
const highlight = computed(() => new Set(props.highlightIds ?? []))

const ROWS = [
  { key: 'thousands', label: 'Millar' },
  { key: 'hundreds', label: 'Centena' },
  { key: 'tens', label: 'Decena' },
  { key: 'units', label: 'Unidad' },
] as const

function digitsOf(value: number | null): number[] {
  if (value === null) return []
  const text = String(Math.min(Math.abs(Math.round(value)), 9999)).padStart(4, '0')
  return text.split('').map(Number)
}

function digitRows(cord: Cord): Record<(typeof ROWS)[number]['key'], number> {
  const digits = digitsOf(cord.total_value)
  return {
    thousands: digits[0] ?? 0,
    hundreds: digits[1] ?? 0,
    tens: digits[2] ?? 0,
    units: digits[3] ?? 0,
  }
}

function onPick(event: MouseEvent) {
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}
</script>

<template>
  <div class="ws-view numbers-wrap" @click="onPick">
    <p v-if="!layout.primaries.length" class="ws-empty">Sin cuerdas registradas para esta ficha.</p>
    <div v-else class="numbers-scroll">
      <div class="numbers-head">
        <span class="numbers-axis">Cuerda</span>
        <span v-for="row in ROWS" :key="row.key">{{ row.label }}</span>
        <span class="numbers-total">Valor</span>
        <span>Color</span>
      </div>
      <div class="numbers-row">
        <button
          v-for="item in layout.primaries"
          :key="item.cord.cord_id"
          class="numbers-cell"
          :class="{ lit: highlight.has(item.cord.cord_id) }"
          type="button"
          :data-id="item.cord.cord_id"
          :title="`Cuerda ${cordOrderLabel(item.cord)}`"
        >
          <span class="numbers-axis">{{ cordOrderLabel(item.cord) }}</span>
          <span
            v-for="row in ROWS"
            :key="row.key"
            class="numbers-digit"
            :class="{ zero: digitRows(item.cord)[row.key] === 0 }"
          >
            {{ item.cord.total_value === null ? '·' : digitRows(item.cord)[row.key] }}
          </span>
          <span class="numbers-total">{{ item.cord.total_value ?? '—' }}</span>
          <span class="numbers-color">
            <i :style="{ background: cordColor(item.cord.color_pattern).base }" />
            {{ item.cord.color_pattern ? escapeHtml(item.cord.color_pattern) : '—' }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
