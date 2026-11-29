<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cordColor } from '../lib/quipu'
import { escapeHtml, layoutCords } from '../lib/render'
import { cordOrderLabel } from '../lib/format'
import type { Cord } from '../types'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    topInset?: number
  }>(),
  { highlightIds: () => [], topInset: 60 },
)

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
  const text =
    cord.total_value === null
      ? ''
      : String(Math.min(Math.abs(Math.round(cord.total_value)), 9999)).padStart(4, '0')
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

/* ---- pan & zoom, consistent with the graphical canvas ---- */
const wrapEl = ref<HTMLElement | null>(null)
const contentEl = ref<HTMLElement | null>(null)
const size = ref({ w: 900, h: 600 })
const view = ref({ k: 1, x: 0, y: 0 })

const contentSize = computed(() => ({
  w: Math.max(1, contentEl.value?.scrollWidth ?? 1),
  h: Math.max(1, contentEl.value?.scrollHeight ?? 1),
}))

function fitView() {
  const { w, h } = size.value
  if (!w || !h) return
  const usableH = Math.max(120, h - props.topInset)
  const content = contentSize.value
  const k = Math.max(0.05, Math.min(1.4, Math.min((w - 48) / content.w, (usableH - 40) / content.h)))
  view.value = { k, x: (w - content.w * k) / 2, y: props.topInset + (usableH - content.h * k) / 2 }
}

function zoomAt(factor: number, cx: number, cy: number) {
  const k = Math.max(0.05, Math.min(6, view.value.k * factor))
  view.value = {
    k,
    x: cx - ((cx - view.value.x) * k) / view.value.k,
    y: cy - ((cy - view.value.y) * k) / view.value.k,
  }
}

function zoomStep(factor: number) {
  zoomAt(factor, size.value.w / 2, size.value.h / 2)
}

function actualSize() {
  zoomAt(1 / view.value.k, size.value.w / 2, size.value.h / 2)
}

let drag: { x: number; y: number; vx: number; vy: number } | null = null
let dragged = false

function startDrag(event: PointerEvent) {
  if (event.button !== 0) return
  drag = { x: event.clientX, y: event.clientY, vx: view.value.x, vy: view.value.y }
  dragged = false
}

function onDrag(event: PointerEvent) {
  if (!drag) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true
  if (dragged) {
    view.value = { ...view.value, x: drag.vx + dx, y: drag.vy + dy }
  }
}

function endDrag() {
  drag = null
}

function onClick(event: MouseEvent) {
  if (dragged) {
    dragged = false
    return
  }
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  const rect = wrapEl.value?.getBoundingClientRect()
  if (!rect) return
  zoomAt(event.deltaY < 0 ? 1.16 : 1 / 1.16, event.clientX - rect.left, event.clientY - rect.top)
}

let observer: ResizeObserver | null = null

onMounted(() => {
  if (!wrapEl.value) return
  size.value = { w: wrapEl.value.clientWidth, h: wrapEl.value.clientHeight }
  observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      size.value = { w: entry.contentRect.width, h: entry.contentRect.height }
    }
  })
  observer.observe(wrapEl.value)
  wrapEl.value.addEventListener('wheel', onWheel, { passive: false })
  fitView()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  wrapEl.value?.removeEventListener('wheel', onWheel)
})

watch(
  () => props.cords,
  () => fitView(),
)

watch(
  () => props.topInset,
  () => fitView(),
)

function onPick(event: MouseEvent) {
  if (dragged) {
    dragged = false
    return
  }
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}

defineExpose({ fitView, zoomStep, actualSize })
</script>

<template>
  <div
    ref="wrapEl"
    class="ws-view numbers-canvas"
    @pointerdown="startDrag"
    @pointermove="onDrag"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    @pointerleave="endDrag"
    @wheel="onWheel"
    @click="onPick"
  >
    <p v-if="!layout.primaries.length" class="ws-empty numbers-empty">Sin cuerdas registradas para esta ficha.</p>
    <div
      v-else
      ref="contentEl"
      class="numbers-content"
      :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }"
    >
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
