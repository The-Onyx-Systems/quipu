<script setup lang="ts">
import { computed } from 'vue'
import { cordColor } from '../lib/quipu'
import { cordLineColor, flatCord, knotsFor, layoutCords, mainRope } from '../lib/render'
import type { Cord } from '../types'

const props = defineProps<{
  cordsA: Cord[]
  labelA: string
  cordsB: Cord[]
  labelB: string
  compareOptions: { id: string; label: string }[]
  compareId: string
}>()

const emit = defineEmits<{
  select: [cordId: string]
  pickCompare: [quipuId: string]
}>()

const stripA = computed(() => layoutCords(props.cordsA).primaries)
const stripB = computed(() => layoutCords(props.cordsB).primaries)

const STRIP_L = 130
const STRIP_ROPE = 24

function stripSvg(prims: { cord: Cord; children: Cord[] }[], colored = true): string {
  const n = prims.length
  if (!n) return ''
  const spacing = Math.min(22, Math.max(8, 320 / Math.max(1, n)))
  let out = mainRope(12, 12 + (n - 0.5) * spacing + 6, STRIP_ROPE)
  prims.forEach((item, index) => {
    const x = 20 + index * spacing
    const color = cordColor(item.cord.color_pattern)
    out +=
      `<g class="viz-cord" data-id="${item.cord.cord_id}">` +
      flatCord(x, STRIP_ROPE, STRIP_L, 3, cordLineColor(item.cord.color_pattern, colored)) +
      (item.cord.total_value !== null && spacing >= 12
        ? knotsFor(item.cord.total_value, x, STRIP_ROPE, STRIP_L, 0.55, colored ? color.base : '#a9b1ab')
        : '') +
      `</g>`
  })
  return out
}

const diffDots = computed(() => {
  const count = Math.min(stripA.value.length, stripB.value.length)
  const dots: { index: number; kind: 'value' | 'color'; both: boolean }[] = []
  for (let index = 0; index < count; index++) {
    const a = stripA.value[index]!.cord
    const b = stripB.value[index]!.cord
    const valueDiff = a.total_value !== b.total_value
    const colorDiff = (a.color_pattern ?? '') !== (b.color_pattern ?? '')
    if (valueDiff || colorDiff) {
      dots.push({ index, kind: valueDiff ? 'value' : 'color', both: valueDiff && colorDiff })
    }
  }
  return dots
})

function stats(prims: { cord: Cord; children: Cord[] }[]) {
  const cords = prims.map((item) => item.cord)
  const withValue = cords.filter((cord) => cord.total_value !== null)
  const total = withValue.reduce((sum, cord) => sum + (cord.total_value ?? 0), 0)
  return {
    count: cords.length,
    withValue: withValue.length,
    total,
    mean: withValue.length ? Math.round(total / withValue.length) : 0,
  }
}

const equality = computed(() => {
  const count = Math.min(stripA.value.length, stripB.value.length)
  let value = 0
  let color = 0
  for (let index = 0; index < count; index++) {
    const a = stripA.value[index]!.cord
    const b = stripB.value[index]!.cord
    if (a.total_value === b.total_value) value += 1
    if ((a.color_pattern ?? '') === (b.color_pattern ?? '')) color += 1
  }
  return {
    count,
    value: count ? Math.round((value / count) * 100) : 0,
    color: count ? Math.round((color / count) * 100) : 0,
  }
})

function onPick(event: Event) {
  emit('pickCompare', (event.target as HTMLSelectElement).value)
}

function onStripClick(event: MouseEvent, side: 'a' | 'b') {
  if (side === 'b') return
  const target = (event.target as HTMLElement).closest('[data-id]')
  if (target) emit('select', target.getAttribute('data-id') ?? '')
}
</script>

<template>
  <div class="ws-view board-scroll compare-view">
    <div class="compare-head">
      <label class="compare-select">
        <span>Comparar {{ labelA }} con</span>
        <select :value="compareId" @change="onPick">
          <option v-for="option in compareOptions" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>
    <div class="compare-strips">
      <figure>
        <figcaption>{{ labelA }}</figcaption>
        <svg
          :viewBox="`0 0 ${Math.max(60, 32 + stripA.length * 22)} ${STRIP_L + 40}`"
          class="compare-svg"
          role="img"
          :aria-label="`Secuencia de ${labelA}`"
          v-html="stripSvg(stripA)"
          @click="onStripClick($event, 'a')"
        />
        <div class="diff-row">
          <i
            v-for="dot in diffDots.filter((d) => d.index < stripA.length)"
            :key="dot.index"
            :class="['diff-dot', dot.kind, { both: dot.both }]"
            :style="{ insetInlineStart: `${(20 + dot.index * Math.min(22, Math.max(8, 320 / Math.max(1, stripA.length))) - 6) / Math.max(60, 32 + stripA.length * 22) * 100}%` }"
          />
        </div>
      </figure>
      <figure>
        <figcaption>{{ labelB }} · referencia de comparación</figcaption>
        <svg
          :viewBox="`0 0 ${Math.max(60, 32 + stripB.length * 22)} ${STRIP_L + 40}`"
          class="compare-svg"
          role="img"
          :aria-label="`Secuencia de ${labelB}`"
          v-html="stripSvg(stripB)"
          @click="onStripClick($event, 'b')"
        />
      </figure>
    </div>
    <table class="compare-table">
      <thead>
        <tr><th></th><th>{{ labelA }}</th><th>{{ labelB }}</th></tr>
      </thead>
      <tbody>
        <tr><td>Cuerdas</td><td>{{ stats(stripA).count }}</td><td>{{ stats(stripB).count }}</td></tr>
        <tr><td>Con valor</td><td>{{ stats(stripA).withValue }}</td><td>{{ stats(stripB).withValue }}</td></tr>
        <tr><td>Total</td><td>{{ stats(stripA).total }}</td><td>{{ stats(stripB).total }}</td></tr>
        <tr><td>Media</td><td>{{ stats(stripA).mean }}</td><td>{{ stats(stripB).mean }}</td></tr>
        <tr><td>Valor igual (por posición)</td><td colspan="2">{{ equality.value }}%</td></tr>
        <tr><td>Color igual (por posición)</td><td colspan="2">{{ equality.color }}%</td></tr>
      </tbody>
    </table>
    <p class="board-note">
      La comparación alinea las cuerdas por posición ordinal; no afirma que las fichas compartan
      significado. El punto marca diferencias por posición: rojo para el valor, azul para el color.
    </p>
  </div>
</template>
