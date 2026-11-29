<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cordColor } from '../lib/quipu'
import {
  cordLineColor,
  escapeHtml,
  flatCord,
  knotsFor,
  layoutCords,
  mainRope,
  stripeTicks,
  type VizLayers,
} from '../lib/render'
import { cordOrderLabel } from '../lib/format'
import type { Cord } from '../types'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    layers: VizLayers
    label?: string
    topInset?: number
    bandLabel?: string
  }>(),
  { highlightIds: () => [], label: '', topInset: 60, bandLabel: 'Segmento resaltado' },
)

const emit = defineEmits<{ select: [cordId: string] }>()

const PAD = 30
const ROPE_Y = 64
const CORD_L = 210
const CONTENT_H = 344
const BAND_TOP = 14
const MAX_VISIBLE_SUBS = 3
const SUB_ATTACH = [0.26, 0.42, 0.58]
const SUB_LENGTH = [0.4, 0.34, 0.28]

const wrapEl = ref<HTMLElement | null>(null)
const size = ref({ w: 900, h: 600 })
const view = ref({ k: 1, x: 0, y: 0 })
const selectedId = ref('')
const tip = ref<{ x: number; y: number; cord: Cord } | null>(null)

const layout = computed(() => layoutCords(props.cords))
const primaries = computed(() => layout.value.primaries)

const cordById = computed(() => {
  const map = new Map<string, Cord>()
  for (const cord of props.cords) map.set(cord.cord_id, cord)
  return map
})

/** Spacing tiers chosen so knots and labels of adjacent cords never collide. */
const spacing = computed(() => {
  const count = primaries.value.length
  if (!count) return 46
  if (count <= 40) return 46
  if (count <= 90) return 30
  if (count <= 160) return 24
  return 20
})

/** On-screen spacing: zooming in reveals labels that dense fichas hide. */
const effectiveSpacing = computed(() => spacing.value * view.value.k)

const showOrders = computed(() => effectiveSpacing.value >= 24)
const horizontalValues = computed(() => props.layers.valores && effectiveSpacing.value >= 34)
const rotatedValues = computed(
  () => props.layers.valores && !horizontalValues.value && effectiveSpacing.value >= 22,
)
const showCodes = computed(() => effectiveSpacing.value >= 40)

/** Knot size follows the spacing tier so knots of adjacent cords never touch. */
const knotK = computed(() => Math.min(0.95, Math.max(0.6, spacing.value / 26)))

const contentW = computed(() => PAD * 2 + Math.max(1, primaries.value.length) * spacing.value)

const svgContent = computed(() => {
  const prims = primaries.value
  if (!prims.length) return ''
  const highlight = new Set(props.highlightIds)
  const hasHighlight = highlight.size > 0
  const showBand = hasHighlight && props.layers.segmento
  const selected = selectedId.value
  const colored = props.layers.colores
  const isLit = (cord: Cord, parentLit: boolean) =>
    selected === cord.cord_id ||
    selected === cord.parent_cord_id ||
    highlight.has(cord.cord_id) ||
    parentLit ||
    !hasHighlight

  let band = ''
  if (showBand) {
    const xs = prims
      .filter((item) => highlight.has(item.cord.cord_id))
      .map((item) => PAD + (prims.indexOf(item) + 0.5) * spacing.value)
    if (xs.length) {
      const left = Math.min(...xs) - spacing.value / 2 - 5
      const right = Math.max(...xs) + spacing.value / 2 + 5
      band =
        `<rect x="${left}" y="${BAND_TOP}" width="${right - left}" height="${CORD_L + 74}" rx="10" class="viz-band"/>` +
        `<text x="${left + 12}" y="${BAND_TOP + 20}" class="viz-band-label">${escapeHtml(props.bandLabel)}</text>`
    }
  }

  let groupOutlines = ''
  if (props.layers.grupos) {
    let runStart = 0
    for (let i = 1; i <= prims.length; i++) {
      const currentId = prims[runStart]!.cord.okr_group_id ?? null
      const nextId = i < prims.length ? prims[i]!.cord.okr_group_id ?? null : null
      if (i === prims.length || nextId !== currentId) {
        if (currentId !== null) {
          const x0 = PAD + runStart * spacing.value
          const x1 = PAD + (i - 1) * spacing.value + spacing.value
          groupOutlines +=
            `<rect x="${x0}" y="${ROPE_Y - 36}" width="${x1 - x0}" height="${CORD_L + 118}" rx="8" class="viz-group-outline"/>` +
            `<text x="${x0 + 6}" y="${ROPE_Y - 22}" class="viz-group-label">G${currentId}</text>`
        }
        runStart = i
      }
    }
  }

  const lastX = PAD + (prims.length - 0.5) * spacing.value
  let out = band + groupOutlines + mainRope(PAD - 16, lastX + 20, ROPE_Y)

  prims.forEach((item, index) => {
    const x = PAD + (index + 0.5) * spacing.value
    const cord = item.cord
    const color = cordColor(cord.color_pattern)
    const lineColor = cordLineColor(cord.color_pattern, colored)
    const knotColor = colored ? color.base : '#a9b1ab'
    const lit = isLit(cord, false)
    const isSel = cord.cord_id === selected
    let group = `<g class="viz-cord${lit ? '' : ' viz-dim'}${isSel ? ' viz-sel' : ''}" data-id="${cord.cord_id}">`
    if (isSel) {
      group += `<rect x="${x - spacing.value / 2 + 2}" y="${ROPE_Y - 32}" width="${spacing.value - 4}" height="${CORD_L + 122}" rx="6" class="viz-sel-ring"/>`
    }
    group += flatCord(x, ROPE_Y, CORD_L, 4, lineColor)
    if (colored && color.stripe) {
      group += stripeTicks(x, ROPE_Y + 3, ROPE_Y + CORD_L - 3, color.stripe)
    }
    if (props.layers.nudos && cord.total_value !== null) {
      group += knotsFor(cord.total_value, x, ROPE_Y, CORD_L, knotK.value, knotColor)
    }
    if (props.layers.subs) {
      item.children.slice(0, MAX_VISIBLE_SUBS).forEach((child, childIndex) => {
        const childColor = cordColor(child.color_pattern)
        const sx = x + spacing.value * 0.5
        const attach = ROPE_Y + CORD_L * (SUB_ATTACH[childIndex] ?? 0.58)
        const childLength = CORD_L * (SUB_LENGTH[childIndex] ?? 0.28)
        const path = `M${x} ${attach}C${x} ${attach + 12} ${sx} ${attach + 8} ${sx} ${attach + 22}V${attach + 22 + childLength}`
        const childLit = isLit(child, lit)
        const childSel = child.cord_id === selected
        group +=
          `<g class="viz-cord${childLit ? '' : ' viz-dim'}${childSel ? ' viz-sel' : ''}" data-id="${child.cord_id}">` +
          (childSel ? `<rect x="${sx - 8}" y="${attach + 20}" width="16" height="${childLength + 6}" rx="5" class="viz-sel-ring"/>` : '') +
          `<path d="${path}" fill="none" stroke="${cordLineColor(child.color_pattern, colored)}" stroke-width="2.6"/>` +
          (props.layers.nudos && child.total_value !== null
            ? knotsFor(child.total_value, sx, attach + 22, childLength, knotK.value * 0.66, colored ? childColor.base : '#a9b1ab')
            : '') +
          `</g>`
      })
      if (item.children.length > MAX_VISIBLE_SUBS) {
        group += `<text x="${x + spacing.value * 0.5 + 6}" y="${ROPE_Y + CORD_L * SUB_ATTACH[0]!}" class="viz-sub-more">+${item.children.length - MAX_VISIBLE_SUBS}</text>`
      }
    }
    if (showOrders.value) {
      group += `<text x="${x}" y="${ROPE_Y - 12}" class="viz-order${lit && hasHighlight ? ' viz-lit' : ''}">${cordOrderLabel(cord)}</text>`
    }
    if (horizontalValues.value) {
      group += `<text x="${x}" y="${ROPE_Y + CORD_L + 26}" class="viz-value">${cord.total_value ?? '—'}</text>`
    } else if (rotatedValues.value) {
      group += `<text transform="translate(${x},${ROPE_Y + CORD_L + 12}) rotate(90)" class="viz-value viz-value-rot">${cord.total_value ?? '—'}</text>`
    }
    if (showCodes.value) {
      group += `<text x="${x}" y="${ROPE_Y + CORD_L + 44}" class="viz-code">${escapeHtml(color.label)}</text>`
    }
    group += `<rect x="${x - spacing.value / 2 + 1}" y="${ROPE_Y - 24}" width="${spacing.value - 2}" height="${CORD_L + 74}" fill="transparent"/>`
    out += group + '</g>'
  })

  return out
})

function fitView() {
  const { w, h } = size.value
  if (!w || !h) return
  const usableH = Math.max(120, h - props.topInset)
  const k = Math.max(
    0.02,
    Math.min(1.5, Math.min((w - 48) / Math.max(1, contentW.value), (usableH - 56) / CONTENT_H)),
  )
  view.value = {
    k,
    x: (w - contentW.value * k) / 2,
    y: props.topInset + (usableH - CONTENT_H * k) / 2 + 4,
  }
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

/**
 * Switches to scale 1 while keeping the content point currently under the
 * viewport center in place, instead of recentering the whole quipu.
 */
function actualSize() {
  zoomAt(1 / view.value.k, size.value.w / 2, size.value.h / 2)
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
  () => {
    tip.value = null
    selectedId.value = ''
    fitView()
  },
)

watch(
  () => props.topInset,
  () => fitView(),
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

defineExpose({ fitView, zoomStep, actualSize })
</script>

<template>
  <div class="ws-view">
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
