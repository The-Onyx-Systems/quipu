<script setup lang="ts">
import { computed, ref } from 'vue'
import { cordColor } from '../lib/quipu'
import { escapeHtml, layoutCords } from '../lib/render'
import { cordOrderLabel } from '../lib/format'
import type { Cord } from '../types'

const props = defineProps<{
  cords: Cord[]
}>()

const emit = defineEmits<{ highlight: [ids: string[] | null] }>()

const layout = computed(() => layoutCords(props.cords))

interface Pattern {
  kind: 'repetido' | 'racha' | 'progresion'
  label: string
  detail: string
  ids: string[]
}

const patterns = computed<Pattern[]>(() => {
  const prims = layout.value.primaries
  const found: Pattern[] = []

  const counts = new Map<number, { value: number; ids: string[] }>()
  for (const item of prims) {
    const value = item.cord.total_value
    if (value === null) continue
    const entry = counts.get(value) ?? { value, ids: [] }
    entry.ids.push(item.cord.cord_id)
    counts.set(value, entry)
  }
  for (const { value, ids } of counts.values()) {
    if (ids.length >= 3) {
      found.push({
        kind: 'repetido',
        label: `Valor repetido · ${value}`,
        detail: `${ids.length} cuerdas comparten el valor ${value}.`,
        ids,
      })
    }
  }

  let runStart = 0
  while (runStart < prims.length) {
    const code = prims[runStart]!.cord.color_pattern
    if (!code) {
      runStart += 1
      continue
    }
    let runEnd = runStart
    while (
      runEnd + 1 < prims.length &&
      prims[runEnd + 1]!.cord.color_pattern === code
    ) {
      runEnd += 1
    }
    if (runEnd - runStart >= 2) {
      found.push({
        kind: 'racha',
        label: `Racha ${escapeHtml(code)}`,
        detail: `Cuerdas ${cordOrderLabel(prims[runStart]!.cord)}–${cordOrderLabel(prims[runEnd]!.cord)} con el mismo código de color.`,
        ids: prims.slice(runStart, runEnd + 1).map((item) => item.cord.cord_id),
      })
    }
    runStart = runEnd + 1
  }

  let i = 0
  while (i < prims.length - 2) {
    const a = prims[i]!.cord.total_value
    const b = prims[i + 1]!.cord.total_value
    const c = prims[i + 2]!.cord.total_value
    if (a !== null && b !== null && c !== null && b - a !== 0 && b - a === c - b) {
      let j = i + 2
      const step = b - a
      while (
        j + 1 < prims.length &&
        prims[j + 1]!.cord.total_value !== null &&
        prims[j + 1]!.cord.total_value! - prims[j]!.cord.total_value! === step
      ) {
        j += 1
      }
      if (j - i >= 2) {
        found.push({
          kind: 'progresion',
          label: `Progresión · paso ${step > 0 ? '+' : ''}${step}`,
          detail: `Cuerdas ${cordOrderLabel(prims[i]!.cord)}–${cordOrderLabel(prims[j]!.cord)}: ${prims
            .slice(i, j + 1)
            .map((item) => item.cord.total_value)
            .join(', ')}.`,
          ids: prims.slice(i, j + 1).map((item) => item.cord.cord_id),
        })
        i = j
        continue
      }
    }
    i += 1
  }

  return found.sort((a, b) => b.ids.length - a.ids.length).slice(0, 40)
})

const activeId = ref<string | null>(null)

function toggle(pattern: Pattern) {
  if (activeId.value === pattern.label) {
    activeId.value = null
    emit('highlight', null)
    return
  }
  activeId.value = pattern.label
  emit('highlight', pattern.ids)
}

function clear() {
  activeId.value = null
  emit('highlight', null)
}

const kindLabels: Record<Pattern['kind'], string> = {
  repetido: 'Valor repetido',
  racha: 'Racha de color',
  progresion: 'Progresión',
}
</script>

<template>
  <div class="ws-view board-scroll patterns-list">
    <p v-if="!patterns.length" class="ws-empty">
      No se detectaron patrones de repetición, racha o progresión en esta ficha con los criteros
      declarados (mínimo tres cuerdas).
    </p>
    <template v-else>
      <div class="patterns-head">
        <span>{{ patterns.length }} patrones detectados</span>
        <button class="qv-btn" type="button" @click="clear">Limpiar resaltado</button>
      </div>
      <button
        v-for="pattern in patterns"
        :key="pattern.label"
        class="pattern-row"
        :class="{ chosen: activeId === pattern.label }"
        type="button"
        @click="toggle(pattern)"
      >
        <i class="pattern-dot" :class="pattern.kind" />
        <span class="pattern-copy">
          <b>{{ pattern.label }}</b>
          <small>{{ kindLabels[pattern.kind] }} · {{ pattern.detail }}</small>
        </span>
      </button>
    </template>
  </div>
</template>
