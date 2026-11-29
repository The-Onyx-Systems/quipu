<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cordColor } from '../lib/quipu'
import {
  buildDefs,
  buildGradientIds,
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
  }>(),
  { highlightIds: () => [], label: '' },
)

const emit = defineEmits<{ select: [cordId: string] }>()

const PAD = 30
const ROPE_Y = 34
const CORD_L = 210
const CONTENT_H = 320
const MAX_VISIBLE_SUBS = 3

const wrapEl = ref<HTMLElement | null>(null)
const size = ref({ w: 900, h: 600 })
const view = ref({ k: 1, x: 0, y: 0 })
const showSubs = ref(true)
const selectedId = ref('')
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
  if (count <= 40) return 40
  if (count <= 90) return 26
  return 16
})

const contentW = computed(() => PAD * 2 + Math.max(1, primaries.value.length) * spacing.value)
const gradientIds = computed(() => buildGradientIds(props.cords))

const svgContent = computed(() => {
  const prims = primaries.value
  if (!prims.length) return ''
  const ids = gradientIds.value
  const highlight = new Set(props.highlightIds)
  const hasHighlight = highlight.size > 0
  const selected = selectedId.value
  const isLit = (cord: Cord, parentLit: boolean) =>
    highlight.has(cord.cord_id) || parentLit || !hasHighlight

  let band = ''
  if (hasHighlight) {
    const xs = prims
      .filter((item) => highlight.has(item.cord.cord_id))
      .map((item) => PAD + (prims.indexOf(item) + 0.5) * spacing.value)
    if (xs.length) {
      const left = Math.min(...xs) - spacing.value / 2 - 4
      const right = Math.max(...xs) + spacing.value / 2 + 4
      band =
        `<rect x="${left}" y="${ROPE_Y - 28}" width="${right - left}" height="${CORD_L + 66}" rx="10" class="viz-band"/>` +
        `<text x="${left + 10}" y="${ROPE_Y - 12}" class="viz-band-label">Segmento con mejor ajuste</text>`
    }
  }

  const lastX = PAD + (prims.length - 0.5) * spacing.value
  let out = band + mainRope(PAD - 16, lastX + 20, ROPE_Y)

  prims.forEach((item, index) => {
    const x = PAD + (index + 0.5) * spacing.value
    const cord = item.cord
    const color = cordColor(cord.color_pattern)
    const lit = isLit(cord, false)
    const isSel = cord.cord_id === selected
    let group = `<g class="viz-cord${lit ? '' : ' viz-dim'}${isSel ? ' viz-sel' : ''}" data-id="${cord.cord_id}">`
    if (isSel) {
      group += `<rect x="${x - spacing.value / 2 + 1}" y="${ROPE_Y - 26}" width="${spacing.value - 2}" height="${CORD_L + 70}" rx="6" class="viz-sel-ring"/>`
    }
    group += rope(x, ROPE_Y, CORD_L, 5, color.base, ids)
    if (color.stripe) group += stripeLine(x, ROPE_Y + 2, ROPE_Y + CORD_L - 2, color.stripe)
    if (cord.total_value !== null) {
      group += knotsFor(cord.total_value, x, ROPE_Y, CORD_L, 1.15, color.base, ids)
    }
    if (showSubs.value) {
      item.children.slice(0, MAX_VISIBLE_SUBS).forEach((child, childIndex) => {
        const childColor = cordColor(child.color_pattern)
        const sx = x + spacing.value * (0.42 + 0.3 * childIndex)
        const attach = ROPE_Y + CORD_L * (0.22 + 0.15 * childIndex)
        const childLength = CORD_L * 0.42
        const path = `M${x} ${attach}C${x} ${attach + 16} ${sx} ${attach + 10} ${sx} ${attach + 28}V${attach + 28 + childLength}`
        const childSel = child.cord_id === selected
        group +=
          `<g class="viz-cord${isLit(child, lit) ? '' : ' viz-dim'}${childSel ? ' viz-sel' : ''}" data-id="${child.cord_id}">` +
          (childSel ? `<rect x="${sx - 9}" y="${attach + 24}" width="18" height="${childLength + 6}" rx="5" class="viz-sel-ring"/>` : '') +
          `<path d="${path}" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="4" transform="translate(1.6,2)"/>` +
          `<path d="${path}" fill="none" stroke="${childColor.base}" stroke-width="3.2"/>` +
          (child.total_value !== null
            ? knotsFor(child.total_value, sx, attach + 28, childLength, 0.85, childColor.base, ids)
            : '') +
          `<text x="${sx + 10}" y="${attach + 28 + childLength / 2}" class="viz-sub-label">${escapeHtml(childColor.label)}</text>` +
          `</g>`
      })
      if (item.children.length > MAX_VISIBLE_SUBS) {
        group += `<text x="${x + spacing.value * 0.42}" y="${ROPE_Y + CORD_L * 0.2}" class="viz-sub-more">+${item.children.length - MAX_VISIBLE_SUBS}</text>`
      }
    }
    group += `<text x="${x}" y="${ROPE_Y - 11}" class="viz-order${lit && hasHighlight ? ' viz-lit' : ''}">${cordOrderLabel(cord)}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 26}" class="viz-value">${cord.total_value ?? '—'}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 44}" class="viz-code">${escapeHtml(color.label)}</text>`
    group += `<rect x="${x - spacing.value / 2 + 1}" y="${ROPE_Y - 26}" width="${spacing.value - 2}" height="${CORD_L + 76}" fill="transparent"/>`
    out += group + '</g>'
  })

  return `<defs>${buildDefs(ids)}</defs>${out}`
})

function fitView(animated = false) {
  const { w, h } = size.value
  if (!w || !h) return
  const k = Math.max(
    0.02,
    Math.min(1.5, Math.min((w - 48) / Math.max(1, contentW.value), (h - 56) / CONTENT_H)),
  )
  view.value = {
    k,
    x: (w - contentW.value * k) / 2,
    y: (h - CONTENT_H * k) / 2 + 4,
  }
  void animated
}

function zoomAt(factor: number, cx: number, cy: number) {
  const k = Math.max(0.02, Math.min(8, view.value.k * factor))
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
  view.value = {
    k: 1,
    x: (size.value.w - contentW.value) / 2,
    y: 24,
  }
}

let drag: { x: number; y: number; vx: number; vy: number } | null = null
let dragged = false

function startDrag(event: PointerEvent) {
  if (event.button !== 0) return
  tip.value = null
  drag = { x: event.clientX, y: event.clientY, vx: view.value.x, vy: view.value.y }
  dragged = false
}

function onDrag(event: PointerEvent) {
  if (!drag || !wrapEl.value) return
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
  if (!target) {
    selectedId.value = ''
    emit('select', '')
    return
  }
  const id = target.getAttribute('data-id') ?? ''
  selectedId.value = selectedId.value === id ? '' : id
  emit('select', selectedId.value)
}

function onHover(event: MouseEvent) {
  if (drag) return
  const target = (event.target as HTMLElement).closest('[data-id]')
  const container = wrapEl.value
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
  const x = Math.min(event.clientX - rect.left + 16, rect.width - 210)
  const y = Math.min(event.clientY - rect.top + 16, rect.height - 130)
  tip.value = { x: Math.max(0, x), y: Math.max(0, y), cord }
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  const rect = wrapEl.value?.getBoundingClientRect()
  if (!rect) return
  const cx = event.clientX - rect.left
  const cy = event.clientY - rect.top
  zoomAt(event.deltaY < 0 ? 1.16 : 1 / 1.16, cx, cy)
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
  showSubs.value = primaries.value.length <= 220
  fitView()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  wrapEl.value?.removeEventListener('wheel', onWheel)
})

watch(
  () => props.cords,
  () => {
    tip.value = null
    selectedId.value = ''
    showSubs.value = primaries.value.length <= 220
    fitView()
  },
)

function tipLines(cord: Cord): { label: string; value: string }[] {
  const color = cordColor(cord.color_pattern)
  const entry = primaries.value.find((item) => item.cord.cord_id === cord.cord_id)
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
  if (entry) lines.push({ label: 'Subsidiarias', value: String(entry.children.length) })
  return lines
}

defineExpose({ fitView })
</script>

<template>
  <div class="ws">
    <div class="ws-toolbar" role="toolbar" aria-label="Controles del visualizador">
      <span class="ws-title">{{ label }}</span>
      <span class="ws-count">{{ primaries.length }} cuerdas</span>
      <button
        class="qv-btn"
        :class="{ on: showSubs }"
        title="Mostrar u ocultar cuerdas subsidiarias"
        @click="showSubs = !showSubs"
      >
        Subsidiarias
      </button>
      <button class="qv-btn" title="Reducir" aria-label="Reducir" @click="zoomStep(1 / 1.3)">−</button>
      <span class="qv-zoom">{{ Math.round(view.k * 100) }}%</span>
      <button class="qv-btn" title="Ampliar" aria-label="Ampliar" @click="zoomStep(1.3)">+</button>
      <button class="qv-btn" title="Ajustar todo el quipu a la pantalla" @click="fitView()">Ajustar</button>
      <button class="qv-btn" title="Tamaño real del trazado" @click="actualSize">1:1</button>
    </div>
    <div
      ref="wrapEl"
      class="ws-canvas"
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
        class="ws-svg"
        :width="size.w"
        :height="size.h"
        role="img"
        :aria-label="label ? `Quipu ${label}: ${primaries.length} cuerdas principales` : `${primaries.length} cuerdas principales`"
      >
        <g :transform="`translate(${view.x} ${view.y}) scale(${view.k})`" v-html="svgContent" />
      </svg>
      <p v-else class="ws-empty">Sin cuerdas registradas para esta ficha.</p>
      <div v-if="tip" class="viz-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
        <dl>
          <div v-for="line in tipLines(tip.cord)" :key="line.label">
            <dt>{{ line.label }}</dt>
            <dd>{{ line.value }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
</template>
