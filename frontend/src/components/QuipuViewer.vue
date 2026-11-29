<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cordColor } from '../lib/quipu'
import {
  buildDefs,
  buildGradientIds,
  byOrder,
  escapeHtml,
  knotsFor,
  layoutCords,
  mainRope,
  rope,
  stripeLine,
} from '../lib/render'
import { cordOrderLabel } from '../lib/format'
import type { Cord } from '../types'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    label?: string
    height?: number
  }>(),
  { highlightIds: () => [], label: '', height: 320 },
)

const emit = defineEmits<{ select: [cordId: string] }>()

const PAD = 30
const ROPE_Y = 26
const CORD_L = 156
const CONTENT_H = 250
const MAX_VISIBLE_SUBS = 3

const scrollEl = ref<HTMLElement | null>(null)
const containerW = ref(900)
const zoom = ref(1)
const showSubs = ref(true)
const tip = ref<{ x: number; y: number; cord: Cord } | null>(null)

const layout = computed(() => layoutCords(props.cords))
const primaries = computed(() => layout.value.primaries)

const cordById = computed(() => {
  const map = new Map<string, Cord>()
  for (const cord of props.cords) map.set(cord.cord_id, cord)
  return map
})

const spacing = computed(() => {
  const count = primaries.value.length
  if (!count) return 48
  const room = (containerW.value - PAD * 2) / count
  return Math.min(58, Math.max(15, room))
})

const contentW = computed(() => PAD * 2 + Math.max(1, primaries.value.length) * spacing.value)

const gradientIds = computed(() => buildGradientIds(props.cords))

const svgContent = computed(() => {
  const prims = primaries.value
  if (!prims.length) return ''
  const ids = gradientIds.value
  const highlight = new Set(props.highlightIds)
  const hasHighlight = highlight.size > 0
  const isLit = (cord: Cord, parentLit: boolean) =>
    highlight.has(cord.cord_id) || parentLit || !hasHighlight

  let band = ''
  if (hasHighlight) {
    const xs = prims
      .filter((item) => highlight.has(item.cord.cord_id))
      .map((item) => PAD + (prims.indexOf(item) + 0.5) * spacing.value)
    if (xs.length) {
      const left = Math.min(...xs) - spacing.value / 2 - 3
      const right = Math.max(...xs) + spacing.value / 2 + 3
      band =
        `<rect x="${left}" y="${ROPE_Y - 26}" width="${right - left}" height="${CORD_L + 62}" rx="8" class="viz-band"/>` +
        `<text x="${left + 8}" y="${ROPE_Y - 12}" class="viz-band-label">Segmento</text>`
    }
  }

  const lastX = PAD + (prims.length - 0.5) * spacing.value
  let out = band + mainRope(PAD - 14, lastX + 18, ROPE_Y)

  prims.forEach((item, index) => {
    const x = PAD + (index + 0.5) * spacing.value
    const cord = item.cord
    const color = cordColor(cord.color_pattern)
    const lit = isLit(cord, false)
    let group = `<g class="qv-cord${lit ? '' : ' qv-dim'}" data-id="${cord.cord_id}">`
    group += rope(x, ROPE_Y, CORD_L, 4.6, color.base, ids)
    if (color.stripe) group += stripeLine(x, ROPE_Y + 2, ROPE_Y + CORD_L - 2, color.stripe)
    if (cord.total_value !== null) {
      group += knotsFor(cord.total_value, x, ROPE_Y, CORD_L, 1, color.base, ids)
    }
    if (showSubs.value) {
      item.children.slice(0, MAX_VISIBLE_SUBS).forEach((child, childIndex) => {
        const childColor = cordColor(child.color_pattern)
        const sx = x + spacing.value * (0.42 + 0.3 * childIndex)
        const attach = ROPE_Y + CORD_L * (0.24 + 0.16 * childIndex)
        const childLength = CORD_L * 0.44
        const path = `M${x} ${attach}C${x} ${attach + 14} ${sx} ${attach + 8} ${sx} ${attach + 24}V${attach + 24 + childLength}`
        group +=
          `<g class="qv-cord${isLit(child, lit) ? '' : ' qv-dim'}" data-id="${child.cord_id}">` +
          `<path d="${path}" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="3.6" transform="translate(1.4,1.8)"/>` +
          `<path d="${path}" fill="none" stroke="${childColor.base}" stroke-width="3"/>` +
          (child.total_value !== null
            ? knotsFor(child.total_value, sx, attach + 24, childLength, 0.72, childColor.base, ids)
            : '') +
          `<text x="${sx + 9}" y="${attach + 24 + childLength / 2}" class="viz-sub-label">${escapeHtml(childColor.label)}</text>` +
          `</g>`
      })
      if (item.children.length > MAX_VISIBLE_SUBS) {
        group += `<text x="${x + spacing.value * 0.42}" y="${ROPE_Y + CORD_L * 0.2}" class="viz-sub-more">+${item.children.length - MAX_VISIBLE_SUBS}</text>`
      }
    }
    group += `<text x="${x}" y="${ROPE_Y - 9}" class="viz-order${lit && hasHighlight ? ' viz-lit' : ''}">${cordOrderLabel(cord)}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 22}" class="viz-value">${cord.total_value ?? '—'}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 38}" class="viz-code">${escapeHtml(color.label)}</text>`
    group += `<rect x="${x - spacing.value / 2 + 1}" y="${ROPE_Y - 24}" width="${spacing.value - 2}" height="${CORD_L + 66}" fill="transparent"/>`
    out += group + '</g>'
  })

  return `<defs>${buildDefs(ids)}</defs>${out}`
})

const svgW = computed(() => contentW.value * zoom.value)
const svgH = computed(() => CONTENT_H * zoom.value)

function fitFill() {
  zoom.value = Math.max(0.15, Math.min(4, containerW.value / Math.max(1, contentW.value)))
}

function zoomBy(factor: number) {
  zoom.value = Math.max(0.15, Math.min(6, zoom.value * factor))
}

let drag: { x: number; y: number; left: number; top: number } | null = null
let dragged = false

function startDrag(event: PointerEvent) {
  if (event.button !== 0 || !scrollEl.value) return
  tip.value = null
  drag = {
    x: event.clientX,
    y: event.clientY,
    left: scrollEl.value.scrollLeft,
    top: scrollEl.value.scrollTop,
  }
  dragged = false
}

function onDrag(event: PointerEvent) {
  if (!drag || !scrollEl.value) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true
  if (dragged) {
    scrollEl.value.scrollLeft = drag.left - dx
    scrollEl.value.scrollTop = drag.top - dy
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

function onHover(event: MouseEvent) {
  if (drag) return
  const target = (event.target as HTMLElement).closest('[data-id]')
  const container = scrollEl.value
  if (!target || !container) {
    tip.value = null
    return
  }
  const cord = cordById.value.get(target.getAttribute('data-id') ?? '')
  if (!cord) {
    tip.value = null
    return
  }
  const rect = container.getBoundingClientRect()
  const x = Math.min(event.clientX - rect.left + 14, rect.width - 200)
  const y = Math.min(event.clientY - rect.top + 14, rect.height - 120)
  tip.value = { x: Math.max(0, x), y: Math.max(0, y), cord }
}

function tipLines(cord: Cord): { label: string; value: string }[] {
  const color = cordColor(cord.color_pattern)
  const children = primaries.value.find((item) => item.cord.cord_id === cord.cord_id)?.children.length ?? 0
  const lines = [
    { label: 'Cuerda', value: cordOrderLabel(cord) },
    {
      label: 'Valor',
      value: cord.total_value !== null ? String(cord.total_value) : 'no disponible',
    },
    {
      label: 'Color',
      value: `${color.label}${color.known ? '' : ' (código no documentado)'}`,
    },
  ]
  if (children) lines.push({ label: 'Subsidiarias', value: String(children) })
  return lines
}

let observer: ResizeObserver | null = null

onMounted(() => {
  if (!scrollEl.value) return
  containerW.value = scrollEl.value.clientWidth
  observer = new ResizeObserver((entries) => {
    for (const entry of entries) containerW.value = entry.contentRect.width
  })
  observer.observe(scrollEl.value)
  showSubs.value = primaries.value.length <= 120
  zoom.value =
    contentW.value <= containerW.value
      ? Math.min(3, containerW.value / Math.max(1, contentW.value))
      : 1
})

onBeforeUnmount(() => observer?.disconnect())

watch(
  () => props.cords,
  () => {
    tip.value = null
    showSubs.value = primaries.value.length <= 120
  },
)
</script>

<template>
  <div class="qv">
    <div class="qv-head">
      <span class="qv-title">{{ label }}</span>
      <div class="qv-tools">
        <span class="qv-count">{{ primaries.length }} cuerdas</span>
        <button
          class="qv-btn"
          :class="{ on: showSubs }"
          title="Mostrar u ocultar cuerdas subsidiarias"
          @click="showSubs = !showSubs"
        >
          Subsidiarias
        </button>
        <button class="qv-btn" title="Reducir" aria-label="Reducir" @click="zoomBy(1 / 1.3)">−</button>
        <span class="qv-zoom">{{ Math.round(zoom * 100) }}%</span>
        <button class="qv-btn" title="Ampliar" aria-label="Ampliar" @click="zoomBy(1.3)">+</button>
        <button class="qv-btn" title="Ajustar al ancho disponible" @click="fitFill">Ajustar</button>
      </div>
    </div>
    <div
      ref="scrollEl"
      class="qv-scroll"
      :style="{ height: height + 'px' }"
      @pointerdown="startDrag"
      @pointermove="onDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @pointerleave="endDrag"
      @mousemove="onHover"
      @mouseleave="tip = null"
      @click="onClick"
    >
      <svg
        v-if="svgContent"
        :width="svgW"
        :height="svgH"
        :viewBox="`0 0 ${contentW} ${CONTENT_H}`"
        role="img"
        :aria-label="label ? `Quipu ${label}: ${primaries.length} cuerdas principales` : `${primaries.length} cuerdas principales`"
        v-html="svgContent"
      />
      <p v-else class="qv-empty">Sin cuerdas registradas para esta ficha.</p>
    </div>
    <div v-if="tip" class="viz-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <dl>
        <div v-for="line in tipLines(tip.cord)" :key="line.label">
          <dt>{{ line.label }}</dt>
          <dd>{{ line.value }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>
