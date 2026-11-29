<script setup lang="ts">
import type { Cord } from '../types'

defineProps<{
  cords: Cord[]
  matchedIds?: string[]
}>()

function label(cord: Cord) {
  return cord.recorded_order ?? cord.record_index
}
</script>

<template>
  <div class="cord-scroll" role="img" :aria-label="`Secuencia de ${cords.length} cuerdas`">
    <svg
      class="cord-sequence"
      :viewBox="`0 0 ${Math.max(520, cords.length * 24 + 32)} 190`"
      preserveAspectRatio="xMinYMin meet"
      aria-hidden="true"
    >
      <line x1="16" y1="30" :x2="Math.max(500, cords.length * 24 + 16)" y2="30" class="main-rope" />
      <g v-for="(cord, index) in cords" :key="cord.cord_id">
        <title>
          Cuerda {{ cord.cord_id }} · orden {{ label(cord) }} · valor {{ cord.total_value ?? 'ausente' }}
          · código de color {{ cord.color_pattern ?? 'ausente' }} · {{ cord.subsidiary_count }} subsidiarias
        </title>
        <line
          :x1="24 + index * 24"
          y1="30"
          :x2="24 + index * 24"
          y2="142"
          :stroke="matchedIds?.includes(cord.cord_id) ? '#28647a' : '#75827d'"
          :stroke-width="matchedIds?.includes(cord.cord_id) ? 4 : 2.5"
          :opacity="matchedIds && matchedIds.length && !matchedIds.includes(cord.cord_id) ? 0.32 : 1"
        />
        <circle
          v-if="cord.total_value !== null"
          :cx="24 + index * 24"
          :cy="136 - Math.min(84, Math.log10(cord.total_value + 1) * 20)"
          r="3.5"
          fill="#b18a35"
        />
        <path
          v-if="cord.subsidiary_count"
          :d="`M${24 + index * 24} 67 C${24 + index * 24} 79 ${33 + index * 24} 78 ${33 + index * 24} 92 V150`"
          fill="none"
          stroke="#87918c"
          stroke-width="1.5"
        />
        <text :x="24 + index * 24" y="166" text-anchor="middle">{{ label(cord) }}</text>
        <text :x="24 + index * 24" y="179" text-anchor="middle">{{ cord.color_pattern || '—' }}</text>
      </g>
    </svg>
  </div>
</template>
