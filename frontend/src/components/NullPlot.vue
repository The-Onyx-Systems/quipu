<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  observed: number
  values: number[]
}>()

const bins = computed(() => {
  const count = 18
  const max = Math.max(props.observed, ...props.values, 0.01)
  const step = max / count
  const counts = Array.from({ length: count }, () => 0)
  for (const value of props.values) {
    counts[Math.min(count - 1, Math.floor(value / step))] += 1
  }
  return counts
})
const maxBin = computed(() => Math.max(1, ...bins.value))
const marker = computed(() => `${Math.min(99, (props.observed / Math.max(props.observed, ...props.values, 0.01)) * 100)}%`)
</script>

<template>
  <div class="null-chart" role="img" aria-label="Distribución de puntuaciones permutadas">
    <div class="bars">
      <span
        v-for="(count, index) in bins"
        :key="index"
        :style="{ height: `${Math.max(4, (count / maxBin) * 100)}%` }"
      />
      <i class="observed-marker" :style="{ left: marker }" />
    </div>
    <div class="chart-key">
      <span><i class="key-null" /> Órdenes aleatorios</span>
      <span><i class="key-observed" /> Orden observado</span>
    </div>
  </div>
</template>
