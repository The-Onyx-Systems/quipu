<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CordsCanvas from './CordsCanvas.vue'
import CompareStrips from './CompareStrips.vue'
import GroupsBoard from './GroupsBoard.vue'
import NumbersGrid from './NumbersGrid.vue'
import PatternsPanel from './PatternsPanel.vue'
import TipButton from './TipButton.vue'
import type { VizLayers } from '../lib/render'
import type { Cord } from '../types'
import type { CompareStrip } from './CompareStrips.vue'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    label?: string
    compareStrips?: CompareStrip[]
    compareOptions?: { id: string; label: string }[]
  }>(),
  {
    highlightIds: () => [],
    label: '',
    compareStrips: () => [],
    compareOptions: () => [],
  },
)

const emit = defineEmits<{
  select: [cordId: string]
  viewChange: [view: ViewId]
  addCompare: [quipuId: string]
  removeCompare: [quipuId: string]
}>()

type ViewId = 'cuerdas' | 'grupos' | 'patrones' | 'numeros' | 'comparar'

const VIEWS: { id: ViewId; icon: string; label: string }[] = [
  { id: 'cuerdas', icon: 'cuerdas', label: 'Vista de cuerdas: dibuja el quipu completo con nudos por posición decimal' },
  { id: 'grupos', icon: 'grupos', label: 'Vista de grupos: tarjetas por grupo registrado con sumas y cobertura' },
  { id: 'patrones', icon: 'patrones', label: 'Vista de patrones: valores repetidos, rachas de color y progresiones' },
  { id: 'numeros', icon: 'numeros', label: 'Vista numérica: dígitos por posición decimal, como en el quipu' },
  { id: 'comparar', icon: 'comparar', label: 'Vista comparativa: superpone fichas alineadas por posición' },
]

const LAYERS: { id: keyof VizLayers; icon: string; label: string }[] = [
  { id: 'colores', icon: 'colores', label: 'Capa de colores: cuerda con su código o en gris neutro' },
  { id: 'valores', icon: 'valores', label: 'Capa de valores: muestra el valor registrado bajo cada cuerda' },
  { id: 'nudos', icon: 'nudos', label: 'Capa de nudos: dibuja los nudos por posición decimal' },
  { id: 'subs', icon: 'subsidiarias', label: 'Capa de subsidiarias: muestra las cuerdas colgantes secundarias' },
  { id: 'segmento', icon: 'segmento', label: 'Capa de segmento: resalta la zona con mejor ajuste' },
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

const bandLabel = computed(() =>
  patternHighlight.value ? 'Patrón resaltado' : 'Segmento con mejor ajuste',
)

const showLayers = computed(() => view.value === 'cuerdas' || view.value === 'grupos' || view.value === 'patrones')
const showZoom = computed(() => view.value === 'cuerdas' || view.value === 'patrones')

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

watch(view, (value) => emit('viewChange', value))

function zoomStep(factor: number) {
  canvasEl.value?.zoomStep(factor)
}

function fitView() {
  canvasEl.value?.fitView()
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
        <TipButton
          v-for="item in VIEWS"
          :key="item.id"
          :icon="item.icon"
          :text="item.label"
          :active="view === item.id"
          @click="view = item.id"
        />
      </div>
      <span class="ws-count">{{ label }}</span>
      <div v-if="showLayers" class="ws-layer-switch" role="group" aria-label="Capas">
        <TipButton
          v-for="item in LAYERS"
          :key="item.id"
          :icon="item.icon"
          :text="item.label"
          :active="layers[item.id]"
          @click="layers[item.id] = !layers[item.id]"
        />
      </div>
      <div v-if="showZoom" class="ws-zoom-switch" role="group" aria-label="Zoom">
        <TipButton icon="reducir" text="Reducir" @click="zoomStep(1 / 1.3)" />
        <TipButton icon="ampliar" text="Ampliar" @click="zoomStep(1.3)" />
        <TipButton icon="ajustar" text="Ajustar todo el quipu a la pantalla" @click="fitView" />
        <button class="qv-btn" type="button" title="Tamaño real sin mover la posición actual" @click="canvasEl?.actualSize()">
          1:1
        </button>
      </div>
    </div>

    <CordsCanvas
      v-if="view === 'cuerdas' || view === 'patrones'"
      ref="canvasEl"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      :layers="layers"
      :label="label"
      :top-inset="toolbarHeight"
      :band-label="bandLabel"
      @select="onSelect"
    />
    <GroupsBoard
      v-else-if="view === 'grupos'"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      :layers="layers"
      @select="onSelect"
    />
    <NumbersGrid
      v-else-if="view === 'numeros'"
      :cords="cords"
      :highlight-ids="effectiveHighlight"
      @select="onSelect"
    />
    <CompareStrips
      v-else
      :strips="compareStrips"
      :compare-options="compareOptions"
      @select="onSelect"
      @add-compare="(id: string) => emit('addCompare', id)"
      @remove-compare="(id: string) => emit('removeCompare', id)"
    />

    <PatternsPanel
      v-if="view === 'patrones'"
      class="patterns-float"
      :cords="cords"
      @highlight="onPatternHighlight"
    />
  </div>
</template>
