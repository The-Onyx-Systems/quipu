<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { loadCordIndex } from '../api/analysis'
import InfoTip from '../components/InfoTip.vue'
import QuipuWorkspace from '../components/QuipuWorkspace.vue'
import { COLOR_STATUS_LABELS, VALUE_STATUS_LABELS, cordOrderLabel, patternLabel, percent, pValue } from '../lib/format'
import { cordColor } from '../lib/quipu'
import type { AnalysisArtifact, Candidate, Cord, CordIndex } from '../types'

const props = defineProps<{
  artifact: AnalysisArtifact
  request: { id: string; highlight: string[]; seq: number }
}>()

const emit = defineEmits<{
  navigate: [view: 'ranking' | 'validation']
  select: [quipuId: string]
}>()

const cordIndex = ref<CordIndex | null>(null)
const loadError = ref('')
const quipuId = ref('')
const overrideHighlight = ref<string[] | null>(null)
const query = ref('')
const REFERENCE_ID = 'QU1001'

const railOpen = ref(window.innerWidth > 900)
const selectedCordId = ref('')
const compareIds = ref<string[]>([REFERENCE_ID])
const activeView = ref('cuerdas')

onMounted(async () => {
  try {
    cordIndex.value = await loadCordIndex()
    quipuId.value = props.request.id || cordIndex.value.reference.quipu_id
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'No se pudo cargar el índice de cuerdas.'
  }
})

watch(
  () => props.request,
  (request) => {
    if (!request.id) return
    quipuId.value = request.id
    overrideHighlight.value = request.highlight.length ? [...request.highlight] : null
    selectedCordId.value = ''
  },
  { immediate: true },
)

const candidatesById = computed(() => {
  const map = new Map<string, Candidate>()
  for (const item of props.artifact.candidates) map.set(item.quipu_id, item)
  return map
})

interface RailItem {
  quipu_id: string
  alias: string | null
  primary_cord_count: number
  candidate: Candidate | null
  isReference: boolean
}

const railItems = computed<RailItem[]>(() => {
  if (!cordIndex.value) return []
  const items: RailItem[] = [
    {
      quipu_id: REFERENCE_ID,
      alias: 'Referencia moderna de Huánuco',
      primary_cord_count: cordIndex.value.reference.cords.filter((cord) => (cord.okr_level ?? 1) === 1 && !cord.parent_cord_id).length,
      candidate: null,
      isReference: true,
    },
  ]
  for (const entry of cordIndex.value.quipus) {
    items.push({
      quipu_id: entry.quipu_id,
      alias: entry.alias,
      primary_cord_count: entry.cords.filter((cord) => (cord.okr_level ?? 1) === 1 && !cord.parent_cord_id).length,
      candidate: candidatesById.value.get(entry.quipu_id) ?? null,
      isReference: false,
    })
  }
  return items
})

const filteredItems = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return railItems.value
  return railItems.value.filter(
    (item) =>
      item.quipu_id.toLowerCase().includes(needle) ||
      (item.alias ?? '').toLowerCase().includes(needle),
  )
})

const activeCords = computed(() => {
  if (!cordIndex.value) return []
  if (quipuId.value === REFERENCE_ID) return cordIndex.value.reference.cords
  const fromIndex = cordIndex.value.quipus.find((item) => item.quipu_id === quipuId.value)?.cords
  if (fromIndex) return fromIndex
  return props.artifact.details[quipuId.value]?.cords ?? []
})

const compareStrips = computed(() => {
  if (!cordIndex.value) return []
  const strips = [{ id: quipuId.value, label: quipuId.value, cords: activeCords.value }]
  for (const id of compareIds.value) {
    if (id === quipuId.value) continue
    const cords =
      id === REFERENCE_ID
        ? cordIndex.value.reference.cords
        : cordIndex.value.quipus.find((item) => item.quipu_id === id)?.cords ?? []
    strips.push({ id, label: id, cords })
  }
  return strips
})

const compareOptions = computed(() => {
  if (!cordIndex.value) return []
  return cordIndex.value.quipus.map((entry) => ({
    id: entry.quipu_id,
    label: entry.alias ? `${entry.quipu_id} · ${entry.alias}` : entry.quipu_id,
  }))
})

function addCompare(id: string) {
  if (!compareIds.value.includes(id) && compareIds.value.length < 3) {
    compareIds.value = [...compareIds.value, id]
  }
}

function removeCompare(id: string) {
  compareIds.value = compareIds.value.filter((item) => item !== id)
}

const activeCandidate = computed(() => candidatesById.value.get(quipuId.value) ?? null)

const highlightIds = computed(
  () => overrideHighlight.value ?? activeCandidate.value?.matched_segment?.cord_ids ?? [],
)

const selectedCord = computed(() => {
  if (!selectedCordId.value) return null
  return activeCords.value.find((cord) => cord.cord_id === selectedCordId.value) ?? null
})

const selectedParent = computed(() => {
  if (!selectedCord.value?.parent_cord_id) return null
  return activeCords.value.find((cord) => cord.cord_id === selectedCord.value?.parent_cord_id) ?? null
})

const selectedChildren = computed(() => {
  if (!selectedCord.value) return []
  return activeCords.value.filter((cord) => cord.parent_cord_id === selectedCord.value?.cord_id)
})

function pickQuipu(id: string) {
  quipuId.value = id
  overrideHighlight.value = null
  selectedCordId.value = ''
  railOpen.value = false
  emit('select', id)
}

function selectCord(cordId: string) {
  selectedCordId.value = cordId
}

function statusLine(cord: Cord): string {
  return `${VALUE_STATUS_LABELS[cord.value_status] ?? cord.value_status} · color ${
    COLOR_STATUS_LABELS[cord.color_status] ?? cord.color_status
  }`
}

function colorLine(cord: Cord): string {
  const color = cordColor(cord.color_pattern)
  return cord.color_pattern ? `${color.label}${color.known ? '' : ' (no documentado)'}` : 'Sin código'
}
</script>

<template>
  <div class="viz" :class="{ 'rail-open': railOpen }">
    <aside class="viz-rail" :class="{ open: railOpen }" aria-label="Fichas del corpus">
      <div class="viz-rail-head">
        <label class="search-box">
          <span class="sr-only">Buscar ficha por código o nombre</span>
          <input v-model="query" type="search" placeholder="Buscar ficha" />
        </label>
        <button class="qv-btn" title="Cerrar lista" aria-label="Cerrar lista de fichas" @click="railOpen = false">
          <svg class="viz-ic" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <div class="viz-list">
        <button
          v-for="item in filteredItems"
          :key="item.quipu_id"
          class="viz-row"
          :class="{ chosen: item.quipu_id === quipuId, reference: item.isReference }"
          type="button"
          @click="pickQuipu(item.quipu_id)"
        >
          <span class="viz-row-id">{{ item.quipu_id }}</span>
          <span class="viz-row-meta">
            <em v-if="item.candidate?.rank" class="viz-rank">#{{ item.candidate.rank }}</em>
            <em v-else-if="item.isReference" class="viz-rank ref">ref.</em>
            <small>{{ item.primary_cord_count }} cuerdas</small>
          </span>
          <small v-if="item.candidate?.pattern" class="viz-row-pattern">
            {{ patternLabel(item.candidate.pattern) }}
          </small>
        </button>
        <p v-if="!filteredItems.length" class="viz-list-empty">Ninguna ficha coincide con la búsqueda.</p>
      </div>
    </aside>

    <button
      v-if="!railOpen"
      class="viz-rail-toggle btn"
      type="button"
      @click="railOpen = true"
    >
      <svg class="viz-ic" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7" />
        <path d="M9 4v16" fill="none" stroke="currentColor" stroke-width="1.7" />
      </svg>
      Fichas
    </button>
    <section class="viz-stage" :class="{ patrones: activeView === 'patrones' }">
      <div v-if="cordIndex" class="viz-workspace">
        <QuipuWorkspace
          :cords="activeCords"
          :highlight-ids="highlightIds"
          :label="quipuId"
          :compare-strips="compareStrips"
          :compare-options="compareOptions"
          @select="selectCord"
          @view-change="(view: string) => (activeView = view)"
          @add-compare="addCompare"
          @remove-compare="removeCompare"
        />
        <aside v-if="selectedCord" class="viz-inspector">
          <div class="viz-inspector-head">
            <b>Cuerda {{ cordOrderLabel(selectedCord) }}</b>
            <button class="qv-btn" title="Cerrar detalle" aria-label="Cerrar detalle" @click="selectedCordId = ''">
              <svg class="viz-ic" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
              </svg>
            </button>
          </div>
          <dl>
            <div><dt>Valor</dt><dd>{{ selectedCord.total_value ?? 'No disponible' }}</dd></div>
            <div><dt>Estado</dt><dd>{{ statusLine(selectedCord) }}</dd></div>
            <div><dt>Color</dt><dd>{{ colorLine(selectedCord) }}</dd></div>
            <div v-if="selectedParent"><dt>Depende de</dt><dd>Cuerda {{ cordOrderLabel(selectedParent) }}</dd></div>
            <div v-if="selectedChildren.length"><dt>Subsidiarias</dt><dd>{{ selectedChildren.length }}</dd></div>
            <div><dt>Nivel</dt><dd>{{ selectedCord.okr_level ?? 1 }}</dd></div>
          </dl>
        </aside>
        <aside v-else-if="activeCandidate && activeCandidate.eligible" class="viz-inspector">
          <div class="viz-inspector-head">
            <b>{{ quipuId }}</b>
            <InfoTip text="Resumen del candidato del ranking. Haz clic en cualquier cuerda para inspeccionarla." />
          </div>
          <dl>
            <div v-if="activeCandidate.rank"><dt>Puesto</dt><dd>{{ activeCandidate.rank }}</dd></div>
            <div><dt>Similitud</dt><dd>{{ percent(activeCandidate.structural_score) }}</dd></div>
            <div><dt>Bloque</dt><dd>{{ patternLabel(activeCandidate.pattern) }}</dd></div>
            <div><dt>Segmento</dt><dd>{{ activeCandidate.matched_segment?.start_order }}–{{ activeCandidate.matched_segment?.end_order }}</dd></div>
            <div><dt>p ajustado</dt><dd>{{ pValue(activeCandidate.p_adjusted) }}</dd></div>
          </dl>
          <div class="viz-inspector-actions">
            <button class="btn ghost" type="button" @click="emit('navigate', 'ranking')">Ver en candidatos</button>
            <button
              v-if="artifact.validation[quipuId]"
              class="btn ghost"
              type="button"
              @click="emit('navigate', 'validation')"
            >
              Ver validación
            </button>
          </div>
        </aside>
      </div>
      <div v-else class="viz-loading">
        <h2>{{ loadError ? 'Falta el índice de cuerdas' : 'Cargando cuerdas…' }}</h2>
        <p v-if="loadError">
          {{ loadError }} Regenera los artefactos con <code>uv run quipu-rank</code> desde la raíz
          del proyecto.
        </p>
      </div>
    </section>
  </div>
</template>
