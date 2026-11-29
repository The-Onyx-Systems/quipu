<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  observed: number
  values: number[]
}>()

const BINS = 20

const bins = computed(() => {
  const max = Math.max(props.observed, ...props.values, 0.01)
  const step = max / BINS
  const counts = Array.from({ length: BINS }, () => 0)
  for (const value of props.values) {
    counts[Math.min(BINS - 1, Math.floor(value / step))] += 1
  }
  return counts
})

const maxBin = computed(() => Math.max(1, ...bins.value))
const markerLeft = computed(() => {
  const max = Math.max(props.observed, ...props.values, 0.01)
  return `${Math.min(99, (props.observed / max) * 100)}%`
})
</script>

<template>
  <div class="null-chart" role="img" aria-label="Distribución de puntuaciones permutadas frente a la observada">
    <div class="bars">
      <span
        v-for="(count, index) in bins"
        :key="index"
        :style="{ height: `${Math.max(3, (count / maxBin) * 100)}%` }"
      />
      <i class="observed-marker" :style="{ left: markerLeft }" />
    </div>
    <div class="chart-key">
      <span><i class="key-null" /> Permutaciones</span>
      <span><i class="key-observed" /> Observado</span>
    </div>
  </div>
</template>
