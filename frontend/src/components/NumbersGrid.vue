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

type RowKey = (typeof ROWS)[number]['key']

interface GroupBlock {
  id: number | null
  items: Cord[]
  sum: number
}

/** Contiguous runs sharing okr_group_id, mirroring the reference groups. */
const groups = computed<GroupBlock[]>(() => {
  const result: GroupBlock[] = []
  for (const item of layout.value.primaries) {
    const cord = item.cord
    const id = cord.okr_group_id ?? null
    const last = result[result.length - 1]
    if (last && id !== null && last.id === id) {
      last.items.push(cord)
      last.sum += cord.total_value ?? 0
    } else {
      result.push({ id, items: [cord], sum: cord.total_value ?? 0 })
    }
  }
  return result
})

function digitsOf(cord: Cord): Record<RowKey, number> {
  const text = cord.total_value === null ? '' : String(Math.min(Math.abs(Math.round(cord.total_value)), 9999)).padStart(4, '0')
  const digits = text === '' ? [] : text.split('').map(Number)
  return {
    thousands: digits[0] ?? 0,
    hundreds: digits[1] ?? 0,
    tens: digits[2] ?? 0,
    units: digits[3] ?? 0,
  }
}

function colorOf(cord: Cord): string {
  return cord.color_pattern ? escapeHtml(cord.color_pattern) : '—'
}

function colorDot(cord: Cord): string {
  return cordColor(cord.color_pattern).base
}

function onPick(event: MouseEvent) {
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}
</script>

<template>
  <div class="ws-view numbers-wrap" @click="onPick">
    <p v-if="!layout.primaries.length" class="ws-empty numbers-empty">Sin cuerdas registradas para esta ficha.</p>
    <div v-else class="numbers-scroll">
      <div class="nw">
        <div class="pc ax">
          <div class="gh-spacer" />
          <span class="dr hd">Cuerda</span>
          <span v-for="row in ROWS" :key="row.key" class="dr">{{ row.label }}</span>
          <span class="dr vv">Valor</span>
          <span class="dr cc">Color</span>
        </div>
        <div v-for="(group, index) in groups" :key="index" class="gb2">
          <div class="gh">
            {{ group.id !== null ? `Grupo ${group.id}` : 'Sin grupo' }}
            <small>Σ {{ group.sum }} · {{ group.items.length }} cuerdas</small>
          </div>
          <div class="gcols">
            <button
              v-for="cord in group.items"
              :key="cord.cord_id"
              class="pc"
              :class="{ lit: highlight.has(cord.cord_id) }"
              type="button"
              :data-id="cord.cord_id"
              :aria-label="`Cuerda ${cordOrderLabel(cord)}, valor ${cord.total_value ?? 'no disponible'}`"
            >
              <span class="dr hd">{{ cordOrderLabel(cord) }}</span>
              <span
                v-for="row in ROWS"
                :key="row.key"
                class="dr"
                :class="{ z: cord.total_value !== null && digitsOf(cord)[row.key] === 0 }"
              >
                {{ cord.total_value === null ? '·' : digitsOf(cord)[row.key] }}
              </span>
              <span class="dr vv">{{ cord.total_value ?? '—' }}</span>
              <span class="dr cc">
                <i :style="{ background: colorDot(cord) }" />{{ colorOf(cord) }}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
