<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CordsCanvas from './CordsCanvas.vue'
import NumbersGrid from './NumbersGrid.vue'
import TipButton from './TipButton.vue'
import type { VizLayers } from '../lib/render'
import type { Cord } from '../types'

const props = withDefaults(
  defineProps<{
    cords: Cord[]
    highlightIds?: string[]
    bandLabel?: string
    label?: string
    railOpen?: boolean
  }>(),
  {
    highlightIds: () => [],
    bandLabel: 'Segmento con mejor ajuste',
    label: '',
    railOpen: true,
  },
)

const emit = defineEmits<{
  select: [cordId: string]
  viewChange: [view: ViewId]
  toggleRail: []
}>()

type ViewId = 'cuerdas' | 'grupos' | 'patrones' | 'numeros'

const VIEWS: { id: ViewId; icon: string; label: string }[] = [
  { id: 'cuerdas', icon: 'cuerdas', label: 'Vista de cuerdas: dibuja el quipu completo con nudos por posición decimal' },
  { id: 'grupos', icon: 'grupos', label: 'Vista de grupos: contorno de cada grupo registrado sobre el quipu' },
  { id: 'patrones', icon: 'patrones', label: 'Vista de patrones: valores repetidos, rachas de color y progresiones' },
  { id: 'numeros', icon: 'numeros', label: 'Vista numérica: dígitos por posición decimal, con desplazamiento y zoom' },
]

const LAYERS: { id: keyof VizLayers; icon: string; label: string }[] = [
  { id: 'colores', icon: 'colores', label: 'Capa de colores: cuerda con su código o en gris neutro' },
  { id: 'valores', icon: 'valores', label: 'Capa de valores: muestra el valor registrado bajo cada cuerda' },
  { id: 'nudos', icon: 'nudos', label: 'Capa de nudos: dibuja los nudos por posición decimal' },
  { id: 'subs', icon: 'subsidiarias', label: 'Capa de subsidiarias: muestra las cuerdas colgantes secundarias' },
  { id: 'grupos', icon: 'grupos', label: 'Capa de grupos: contorno de cada grupo registrado' },
  { id: 'segmento', icon: 'segmento', label: 'Capa de segmento: resalta la zona con mejor ajuste' },
]

const view = ref<ViewId>('cuerdas')
const layers = ref<VizLayers>({
  colores: true,
  valores: true,
  nudos: true,
  subs: true,
  grupos: false,
  segmento: true,
})
const canvasEl = ref<InstanceType<typeof CordsCanvas> | null>(null)
const numbersEl = ref<InstanceType<typeof NumbersGrid> | null>(null)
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

const activeLayers = computed<VizLayers>(() =>
  view.value === 'grupos' ? { ...layers.value, grupos: true } : layers.value,
)

const showLayers = computed(() => view.value !== 'numeros')
const showZoom = computed(() => view.value === 'cuerdas' || view.value === 'patrones' || view.value === 'numeros')

watch(
  () => props.cords,
  () => {
    if (view.value === 'cuerdas' || view.value === 'grupos') return
    view.value = 'cuerdas'
  },
)

watch(view, (value) => emit('viewChange', value))

function zoomStep(factor: number) {
  if (view.value === 'numeros') {
    numbersEl.value?.zoomStep(factor)
  } else {
    canvasEl.value?.zoomStep(factor)
  }
}

function fitView() {
  if (view.value === 'numeros') {
    numbersEl.value?.fitView()
  } else {
    canvasEl.value?.fitView()
  }
}

function actualSize() {
  if (view.value === 'numeros') {
    numbersEl.value?.actualSize()
  } else {
    canvasEl.value?.actualSize()
  }
}

function onSelect(cordId: string) {
  emit('select', cordId)
}
</script>

<template>
  <div class="ws" :style="{ '--ws-toolbar-h': `${toolbarHeight}px` }">
    <div ref="toolbarEl" class="ws-toolbar" role="toolbar" aria-label="Vistas y capas del visualizador">
      <TipButton
        icon="fichas"
        :text="railOpen ? 'Ocultar la lista de fichas' : 'Mostrar la lista de fichas'"
        :active="railOpen"
        @click="emit('toggleRail')"
      />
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
        <button class="qv-btn" type="button" title="Tamaño real sin mover la posición actual" @click="actualSize">
          1:1
        </button>
      </div>
    </div>

    <CordsCanvas
      v-if="view === 'cuerdas' || view === 'grupos' || view === 'patrones'"
      ref="canvasEl"
      :cords="cords"
      :highlight-ids="highlightIds"
      :layers="activeLayers"
      :label="label"
      :top-inset="toolbarHeight"
      :band-label="bandLabel"
      @select="onSelect"
    />
    <NumbersGrid
      v-else
      ref="numbersEl"
      :cords="cords"
      :highlight-ids="highlightIds"
      :top-inset="toolbarHeight"
      @select="onSelect"
    />

    <div v-if="$slots.float" class="float-rail">
      <slot name="float" />
    </div>
  </div>
</template>
