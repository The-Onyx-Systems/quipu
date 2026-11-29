<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cordColor, mix, valueKnots } from '../lib/quipu'
import { COLOR_STATUS_LABELS, VALUE_STATUS_LABELS, cordOrderLabel } from '../lib/format'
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

interface Primary {
  cord: Cord
  children: Cord[]
}

function byOrder(a: Cord, b: Cord) {
  const oa = a.recorded_order ?? a.record_index
  const ob = b.recorded_order ?? b.record_index
  if (oa !== ob) return oa - ob
  if (a.record_index !== b.record_index) return a.record_index - b.record_index
  return a.cord_id.localeCompare(b.cord_id)
}

const primaries = computed<Primary[]>(() => {
  const children = new Map<string, Cord[]>()
  const top: Cord[] = []
  for (const cord of props.cords) {
    if (cord.parent_cord_id) {
      const list = children.get(cord.parent_cord_id) ?? []
      list.push(cord)
      children.set(cord.parent_cord_id, list)
    } else if ((cord.okr_level ?? 1) === 1) {
      top.push(cord)
    }
  }
  top.sort(byOrder)
  for (const list of children.values()) list.sort(byOrder)
  return top.map((cord) => ({ cord, children: children.get(cord.cord_id) ?? [] }))
})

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

const gradientIds = computed(() => {
  const ids = new Map<string, string>()
  for (const cord of props.cords) {
    const color = cordColor(cord.color_pattern)
    for (const hex of [color.base, color.stripe]) {
      if (hex && !ids.has(hex)) ids.set(hex, `c${ids.size}`)
    }
  }
  return ids
})

function gid(hex: string): string {
  return gradientIds.value.get(hex) ?? 'c0'
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function knotSimple(x: number, y: number, k: number, color: string): string {
  return (
    `<ellipse cx="${x + 1.4}" cy="${y + 2.2}" rx="${4.7 * k}" ry="${4.3 * k}" fill="rgba(0,0,0,.14)"/>` +
    `<circle cx="${x}" cy="${y}" r="${4.6 * k}" fill="url(#r-${gid(color)})"/>` +
    `<path d="M${x - 3.9 * k} ${y - 1.3 * k}Q${x} ${y + 2.5 * k} ${x + 3.9 * k} ${y - 2.7 * k}" ` +
    `fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${1.1 * k}"/>`
  )
}

function knotEight(x: number, y: number, k: number, color: string): string {
  const loops = [-3.9, 3.9]
    .map(
      (offset) =>
        `<ellipse cx="${x}" cy="${y + offset * k}" rx="${4.9 * k}" ry="${3.8 * k}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="${4.2 * k}"/>` +
        `<ellipse cx="${x}" cy="${y + offset * k}" rx="${4.9 * k}" ry="${3.8 * k}" fill="none" stroke="url(#g-${gid(color)})" stroke-width="${2.5 * k}"/>`,
    )
    .join('')
  return (
    loops +
    `<path d="M${x - 3.5 * k} ${y - 1.5 * k}L${x + 3.5 * k} ${y + 1.5 * k}M${x + 3.5 * k} ${y - 1.5 * k}L${x - 3.5 * k} ${y + 1.5 * k}" stroke="rgba(0,0,0,.45)" stroke-width="${1.2 * k}"/>`
  )
}

function knotLong(count: number, x: number, y: number, k: number, color: string): string {
  const height = (5 + count * 3.6) * k
  const top = y - height / 2
  const width = 4.3 * k
  let out =
    `<ellipse cx="${x + 1.4}" cy="${y + 2.2}" rx="${width}" ry="${height / 2}" fill="rgba(0,0,0,.14)"/>` +
    `<rect x="${x - width}" y="${top}" width="${width * 2}" height="${height}" rx="${width}" fill="url(#g-${gid(color)})"/>`
  for (let j = 0; j < count; j++) {
    const cy = top + (j + 0.55) * (height / count)
    out +=
      `<path d="M${x - width} ${cy + 1.1 * k}Q${x} ${cy + 3.1 * k} ${x + width} ${cy - 1.4 * k}" ` +
      `fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${1.1 * k}"/>`
  }
  return out
}

function knotsFor(value: number, x: number, top: number, length: number, k: number, color: string): string {
  let out = ''
  for (const spec of valueKnots(value)) {
    const y = top + spec.yFrac * length
    if (spec.kind === 'simple') {
      for (let j = 0; j < spec.count; j++) out += knotSimple(x, y + j * 8.6 * k, k, color)
    } else if (spec.kind === 'eight') {
      out += knotEight(x, y, k, color)
    } else {
      out += knotLong(spec.count, x, y, k, color)
    }
  }
  return out
}

function rope(x: number, y: number, length: number, width: number, color: string): string {
  return (
    `<rect x="${x - width / 2 + 1.6}" y="${y + 2.4}" width="${width}" height="${length}" rx="${width / 2}" fill="rgba(0,0,0,.15)"/>` +
    `<rect x="${x - width / 2}" y="${y}" width="${width}" height="${length}" rx="${width / 2}" fill="url(#g-${gid(color)})"/>` +
    `<rect x="${x - width * 0.24}" y="${y + 1.2}" width="${Math.max(0.9, width * 0.16)}" height="${Math.max(1, length - 2.4)}" rx="0.5" fill="rgba(255,255,255,.3)"/>`
  )
}

const svgContent = computed(() => {
  const prims = primaries.value
  if (!prims.length) return ''
  const highlight = new Set(props.highlightIds)
  const hasHighlight = highlight.size > 0
  const isLit = (cord: Cord, parentLit: boolean) =>
    highlight.has(cord.cord_id) || parentLit || !hasHighlight

  let defs = ''
  for (const [hex, id] of gradientIds.value) {
    defs +=
      `<linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${mix(hex, true, 0.3)}"/>` +
      `<stop offset=".55" stop-color="${hex}"/>` +
      `<stop offset="1" stop-color="${mix(hex, false, 0.42)}"/></linearGradient>` +
      `<radialGradient id="r-${id}" cx=".35" cy=".3" r=".85">` +
      `<stop offset="0" stop-color="${mix(hex, true, 0.5)}"/>` +
      `<stop offset="1" stop-color="${hex}"/></radialGradient>`
  }

  let band = ''
  if (hasHighlight) {
    const xs = prims
      .filter((item) => highlight.has(item.cord.cord_id))
      .map((item) => PAD + (prims.indexOf(item) + 0.5) * spacing.value)
    if (xs.length) {
      const left = Math.min(...xs) - spacing.value / 2 - 3
      const right = Math.max(...xs) + spacing.value / 2 + 3
      band =
        `<rect x="${left}" y="${ROPE_Y - 26}" width="${right - left}" height="${CORD_L + 62}" rx="8" class="qv-band"/>` +
        `<text x="${left + 8}" y="${ROPE_Y - 12}" class="qv-band-label">Segmento</text>`
    }
  }

  const lastX = PAD + (prims.length - 0.5) * spacing.value
  let out = band
  out +=
    `<line x1="${PAD - 14}" y1="${ROPE_Y}" x2="${lastX + 18}" y2="${ROPE_Y}" class="qv-main-rope"/>` +
    `<circle cx="${PAD - 14}" cy="${ROPE_Y}" r="8" class="qv-end-loop"/>`

  prims.forEach((item, index) => {
    const x = PAD + (index + 0.5) * spacing.value
    const cord = item.cord
    const color = cordColor(cord.color_pattern)
    const lit = isLit(cord, false)
    let group = `<g class="qv-cord${lit ? '' : ' qv-dim'}" data-id="${cord.cord_id}">`
    group += rope(x, ROPE_Y, CORD_L, 4.6, color.base)
    if (color.stripe) {
      group += `<line x1="${x + 1.4}" y1="${ROPE_Y + 2}" x2="${x + 1.4}" y2="${ROPE_Y + CORD_L - 2}" stroke="${color.stripe}" stroke-width="1.4" opacity=".85"/>`
    }
    if (cord.total_value !== null) {
      group += knotsFor(cord.total_value, x, ROPE_Y, CORD_L, 1, color.base)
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
            ? knotsFor(child.total_value, sx, attach + 24, childLength, 0.72, childColor.base)
            : '') +
          `<text x="${sx + 9}" y="${attach + 24 + childLength / 2}" class="qv-sub-label">${escapeHtml(childColor.label)}</text>` +
          `</g>`
      })
      if (item.children.length > MAX_VISIBLE_SUBS) {
        group += `<text x="${x + spacing.value * 0.42}" y="${ROPE_Y + CORD_L * 0.2}" class="qv-sub-more">+${item.children.length - MAX_VISIBLE_SUBS}</text>`
      }
    }
    group += `<text x="${x}" y="${ROPE_Y - 9}" class="qv-order${lit && hasHighlight ? ' qv-lit' : ''}">${cordOrderLabel(cord)}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 22}" class="qv-value">${cord.total_value ?? '—'}</text>`
    group += `<text x="${x}" y="${ROPE_Y + CORD_L + 38}" class="qv-code">${escapeHtml(color.label)}</text>`
    group += `<rect x="${x - spacing.value / 2 + 1}" y="${ROPE_Y - 24}" width="${spacing.value - 2}" height="${CORD_L + 66}" fill="transparent"/>`
    out += group + '</g>'
  })

  return `<defs>${defs}</defs>${out}`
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
  const x = Math.min(event.clientX - rect.left + 14, rect.width - 190)
  const y = Math.min(event.clientY - rect.top + 14, rect.height - 110)
  tip.value = { x: Math.max(0, x), y: Math.max(0, y), cord }
}

function tipLines(cord: Cord): { label: string; value: string }[] {
  const color = cordColor(cord.color_pattern)
  const children = primaries.value.find((item) => item.cord.cord_id === cord.cord_id)?.children.length ?? 0
  const lines = [
    { label: 'Cuerda', value: cordOrderLabel(cord) },
    {
      label: 'Valor',
      value:
        cord.total_value !== null
          ? String(cord.total_value)
          : `no disponible (${VALUE_STATUS_LABELS[cord.value_status] ?? cord.value_status})`,
    },
    {
      label: 'Color',
      value: `${color.label}${color.known ? '' : ' (código no documentado)'}`,
    },
    { label: 'Estado del color', value: COLOR_STATUS_LABELS[cord.color_status] ?? cord.color_status },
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
  if (contentW.value <= containerW.value) {
    zoom.value = Math.min(3, containerW.value / Math.max(1, contentW.value))
  } else {
    zoom.value = 1
  }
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
    <div v-if="tip" class="qv-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <dl>
        <div v-for="line in tipLines(tip.cord)" :key="line.label">
          <dt>{{ line.label }}</dt>
          <dd>{{ line.value }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>
