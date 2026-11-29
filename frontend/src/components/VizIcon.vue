<script setup lang="ts">
import { computed } from 'vue'

/** Icon set ported from the reference visualizer (`quipu.html`). */
const ICONS: Record<string, string> = {
  cuerdas: '<path d="M3 5h18M7 5v14M12 5v9M17 5v12"/>',
  grupos: '<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/>',
  patrones: '<path d="M3 15l4-6 4 8 4-10 3 6 3-2"/>',
  numeros: '<path d="M4 6h4M6 6v12M11 6h9M11 12h9M11 18h9"/>',
  comparar: '<path d="M4 6h16M4 18h16M8 6v5M12 6v8M16 6v4M8 18v-5M13 18v-3M17 18v-6"/>',
  colores: '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="10" r="1.2"/><circle cx="14.5" cy="9" r="1.2"/><circle cx="15" cy="14.5" r="1.2"/>',
  valores: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>',
  nudos: '<circle cx="12" cy="8" r="3"/><circle cx="12" cy="16" r="3"/><path d="M12 2v3M12 19v3"/>',
  subsidiarias: '<path d="M6 3v18M6 9c0 5 12 3 12 9"/>',
  segmento: '<path d="M8 4H5v16h3M16 4h3v16h-3"/>',
  reducir: '<path d="M5 12h14"/>',
  ampliar: '<path d="M5 12h14M12 5v14"/>',
  ajustar: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  fichas: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  cerrar: '<path d="m6 6 12 12M18 6 6 18"/>',
}

const props = defineProps<{ name: keyof typeof ICONS | string }>()

const markup = computed(() => ICONS[props.name] ?? '')
</script>

<template>
  <svg class="viz-ic" viewBox="0 0 24 24" aria-hidden="true" v-html="markup" />
</template>
