<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CordsCanvas from './CordsCanvas.vue'
import CompareStrips from './CompareStrips.vue'
import GroupsBoard from './GroupsBoard.vue'
import NumbersGrid from './NumbersGrid.vue'
import PatternsPanel from './PatternsPanel.vue'
import type { VizLayers } from '../lib/render'
import type { Cord } from '../types'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    label?: string
    compareCords?: Cord[]
    compareLabel?: string
    compareOptions?: { id: string; label: string }[]
    compareId?: string
  }>(),
  {
    highlightIds: () => [],
    label: '',
    compareCords: () => [],
    compareLabel: '',
    compareOptions: () => [],
    compareId: '',
  },
)

const emit = defineEmits<{
  select: [cordId: string]
  pickCompare: [quipuId: string]
}>()

type ViewId = 'cuerdas' | 'grupos' | 'patrones' | 'numeros' | 'comparar'

const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'cuerdas', label: 'Cuerdas' },
  { id: 'grupos', label: 'Grupos' },
  { id: 'patrones', label: 'Patrones' },
  { id: 'numeros', label: 'Números' },
  { id: 'comparar', label: 'Comparar' },
]

const LAYER_BUTTONS: { id: keyof VizLayers; label: string; title: string }[] = [
  { id: 'colores', label: 'Colores', title: 'Cuerdas con su código de color o en gris neutro' },
  { id: 'valores', label: 'Valores', title: 'Mostrar el valor registrado bajo cada cuerda' },
  { id: 'nudos', label: 'Nudos', title: 'Dibujar los nudos por posición decimal' },
  { id: 'subs', label: 'Subsidiarias', title: 'Mostrar u ocultar cuerdas subsidiarias' },
  { id: 'segmento', label: 'Segmento', title: 'Resaltar el segmento con mejor ajuste' },
]

const view = ref<ViewId>('cuerdas')
const layers = ref<VizLayers>({
  colores: true,
  valores: true,
  nudos: true,
  subs: true,
  segmento: true,
})
const patternHighlight = ref<string[] | null>(null)
const canvasEl = ref<InstanceType<typeof CordsCanvas> | null>(null)
const toolbarEl = ref<HTMLElement | null>(null)
const toolbarHeight = ref(60)

let toolbarObserver: ResizeObserver | null = null

onMounted(() => {
  if (!toolbarEl.value) return
  const measure = () => {
    toolbarHeight.value = Math.round(toolbarEl.value?.getBoundingClientRect().height ?? 60)
  }
  measure()
  toolbarObserver = new ResizeObserver(measure)
  toolbarObserver.observe(toolbarEl.value)
})

onBeforeUnmount(() => toolbarObserver?.disconnect())

const effectiveHighlight = computed(
  () => patternHighlight.value ?? props.highlightIds ?? [],
)

const primaryCount = computed(() => {
  let count = 0
  for (const cord of props.cords) {
    if (!cord.parent_cord_id && (cord.okr_level ?? 1) === 1) count += 1
  }
  return count
})

watch(
  () => props.cords,
  () => {
    patternHighlight.value = null
  },
)

watch(
  () => props.highlightIds,
  () => {
    patternHighlight.value = null
  },
)

function zoomStep(factor: number) {
  canvasEl.value?.zoomStep(factor)
}

function fitView() {
  canvasEl.value?.fitView()
}

function actualSize() {
  canvasEl.value?.actualSize()
}

function onPatternHighlight(ids: string[] | null) {
  patternHighlight.value = ids
}

function onSelect(cordId: string) {
  emit('select', cordId)
}
</script>

<template>
  <div class="ws" :style="{ '--ws-toolbar-h': `${toolbarHeight}px` }">
    <div ref="toolbarEl" class="ws-toolbar" role="toolbar" aria-label="Vistas y capas del visualizador">
      <div class="ws-view-switch" role="group" aria-label="Vistas">
        <button
          v-for="item in VIEWS"
          :key="item.id"
          class="qv-btn"
          :class="{ on: view === item.id }"
          type="button"
          @click="view = item.id"
        >
          {{ item.label }}
        </button>
      </div>
      <span class="ws-count">{{ primaryCount }} cuerdas</span>
      <div
        v-if="view === 'cuerdas' || view === 'grupos'"
        class="ws-layer-switch"
        role="group"
        aria-label="Capas"
      >
        <button
          v-for="item in LAYER_BUTTONS"
          :key="item.id"
          class="qv-btn"
          :class="{ on: layers[item.id] }"
          type="button"
          :title="item.title"
          @click="layers[item.id] = !layers[item.id]"
        >
          {{ item.label }}
        </button>
      </div>
      <div v-if="view === 'cuerdas'" class="ws-zoom-switch" role="group" aria-label="Zoom">
        <button class="qv-btn" title="Reducir" aria-label="Reducir" @click="zoomStep(1 / 1.3)">−</button>
        <button class="qv-btn" title="Ampliar" aria-label="Ampliar" @click="zoomStep(1.3)">+</button>
        <button class="qv-btn" title="Ajustar todo el quipu a la pantalla" @click="fitView">Ajustar</button>
        <button class="qv-btn" title="Tamaño real sin mover la posición actual" @click="actualSize">1:1</button>
      </div>
    </div>

    <CordsCanvas
      v-if="view === 'cuerdas'"
      ref="canvasEl"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      :layers="layers"
      :label="label"
      :top-inset="toolbarHeight"
      @select="onSelect"
    />
    <GroupsBoard
      v-else-if="view === 'grupos'"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      :layers="layers"
      @select="onSelect"
    />
    <PatternsPanel
      v-else-if="view === 'patrones'"
      :cords="cords"
      @highlight="onPatternHighlight"
    />
    <NumbersGrid
      v-else-if="view === 'numeros'"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      @select="onSelect"
    />
    <CompareStrips
      v-else
      :cords-a="cords"
      :label-a="label"
      :cords-b="compareCords"
      :label-b="compareLabel"
      :compare-options="compareOptions"
      :compare-id="compareId"
      @select="onSelect"
      @pick-compare="(id: string) => emit('pickCompare', id)"
    />
  </div>
</template>
