<script setup lang="ts">
import { computed, ref } from 'vue'
import InfoTip from '../components/InfoTip.vue'
import { colorStatusTitle, valueStatusTitle, cordOrderLabel, patternLabel, percent, pValue } from '../lib/format'
import type { AnalysisArtifact, Cord } from '../types'

const props = defineProps<{
  artifact: AnalysisArtifact
  selectedId: string
}>()

const emit = defineEmits<{
  select: [quipuId: string]
  navigate: [view: string, quipuId?: string]
}>()

const query = ref('')

const candidates = computed(() => props.artifact.ranking)
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return candidates.value.filter(
    (item) =>
      !needle || `${item.quipu_id} ${item.alias ?? ''}`.toLowerCase().includes(needle),
  )
})
const selected = computed(
  () => candidates.value.find((item) => item.quipu_id === props.selectedId) ?? null,
)
const selectedDetail = computed(() =>
  props.selectedId ? props.artifact.details[props.selectedId] ?? null : null,
)
const segmentCords = computed(() => {
  const ids = new Set(selected.value?.matched_segment?.cord_ids ?? [])
  return (selectedDetail.value?.cords ?? []).filter((cord) => ids.has(cord.cord_id))
})

const subScores = computed(() => {
  const scores = selected.value?.sub_score
  if (!scores) return []
  const labels: Record<string, string> = {
    score_num: 'Numérica',
    score_pos: 'Posicional',
    score_color: 'Cromática',
    score_structure: 'Estructural',
    coverage: 'Cobertura del segmento',
  }
  return (Object.keys(labels) as (keyof typeof scores)[]).map((key) => ({
    key,
    label: labels[key] ?? String(key),
    value: scores[key],
  }))
})

function toggleRow(quipuId: string) {
  emit('select', props.selectedId === quipuId ? '' : quipuId)
}

function childCount(cord: Cord): number {
  return (
    selectedDetail.value?.cords.filter((item) => item.parent_cord_id === cord.cord_id).length ?? 0
  )
}
</script>

<template>
  <div class="view">
    <header class="page-head">
      <h1>Candidatos</h1>
      <p class="lede">
        Cada fila resume un quipu elegible; al seleccionarla se expande con su detalle completo sin
        salir de la tabla. El sexto lugar permanece visible para que el corte del top cinco sea
        auditable.
      </p>
    </header>

    <section class="rank-main">
      <div class="table-tools">
        <label class="search-box">
          <span class="sr-only">Buscar ficha por código o nombre</span>
          <input v-model="query" type="search" placeholder="Buscar ficha" />
        </label>
        <span class="section-meta">{{ filtered.length }} de {{ candidates.length }}</span>
      </div>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Rango</th>
              <th>Ficha</th>
              <th>Patrón <InfoTip text="Bloque del modelo de Huánuco con el que la ficha obtuvo su mejor ajuste: estatal o local." placement="below" /></th>
              <th>Similitud <InfoTip text="Compatibilidad estructural combinada entre 0 y 1. Ver Método, sección de puntuación." placement="below" /></th>
              <th>p ajustado <InfoTip text="Valor p de la prueba de permutación, corregido por el número de fichas probadas." :link="{ href: 'https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html', label: 'Corrección en statsmodels' }" placement="below" /></th>
              <th>Efecto <InfoTip text="Diferencia entre la puntuación observada y el promedio de las permutaciones de la misma ficha." placement="below" /></th>
              <th>Cobertura <InfoTip text="Proporción de cuerdas principales con valor registrado." placement="below" /></th>
              <th>Estabilidad <InfoTip text="Presencia del candidato entre los diez primeros cuando cambian los pesos de las subpuntuaciones." placement="below" /></th>
              <th>Visualizador</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="candidate in filtered" :key="candidate.quipu_id">
              <tr
                :class="{ selected: candidate.quipu_id === selectedId }"
                tabindex="0"
                @click="toggleRow(candidate.quipu_id)"
                @keydown.enter="toggleRow(candidate.quipu_id)"
              >
                <td class="rank-cell">{{ candidate.rank }}</td>
                <td class="id-cell"><b>{{ candidate.quipu_id }}</b><small>{{ candidate.alias || 'Sin nombre de museo' }}</small></td>
                <td>{{ patternLabel(candidate.pattern) }}</td>
                <td class="num-cell">{{ percent(candidate.structural_score) }}</td>
                <td class="num-cell">{{ pValue(candidate.p_adjusted) }}</td>
                <td class="num-cell">{{ candidate.effect_size?.toFixed(3) ?? '—' }}</td>
                <td class="num-cell">{{ percent(candidate.coverage) }}</td>
                <td class="num-cell">{{ percent(candidate.robustness) }}</td>
                <td class="link-cell">
                  <button
                    class="row-link"
                    type="button"
                    :title="`Abrir ${candidate.quipu_id} en el visualizador`"
                    :aria-label="`Abrir ${candidate.quipu_id} en el visualizador`"
                    @click.stop="emit('navigate', 'visualizer', candidate.quipu_id)"
                  >
                    <svg class="viz-ic" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 5h18M7 5v14M12 5v9M17 5v12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                    </svg>
                  </button>
                </td>
              </tr>
              <tr v-if="candidate.quipu_id === selectedId" class="expand-row">
                <td :colspan="9">
                  <div class="expand-detail">
                    <div class="expand-col">
                      <h4>{{ candidate.quipu_id }}</h4>
                      <dl class="detail-grid">
                        <div><dt>Puesto</dt><dd>{{ candidate.rank }} de {{ candidates.length }}</dd></div>
                        <div><dt>Segmento</dt><dd>{{ candidate.matched_segment?.start_order }}–{{ candidate.matched_segment?.end_order }}</dd></div>
                        <div><dt>Bloque</dt><dd>{{ patternLabel(candidate.pattern) }}</dd></div>
                        <div><dt>p empírico</dt><dd>{{ pValue(candidate.p_empirical) }}</dd></div>
                        <div><dt>p ajustado</dt><dd>{{ pValue(candidate.p_adjusted) }}</dd></div>
                        <div><dt>Cobertura</dt><dd>{{ percent(candidate.coverage) }}</dd></div>
                      </dl>
                      <h4 class="sub-head">Subpuntuaciones</h4>
                      <div v-for="item in subScores" :key="item.key" class="subscore-row">
                        <span>{{ item.label }}</span>
                        <b>{{ percent(item.value) }}</b>
                      </div>
                      <h4 class="sub-head">Lectura</h4>
                      <ul class="explanation-list">
                        <li v-for="line in candidate.explanation" :key="line">{{ line }}</li>
                      </ul>
                      <div class="detail-actions">
                        <button class="btn ghost" type="button" @click="emit('navigate', 'visualizer', candidate.quipu_id)">
                          Abrir en el visualizador
                        </button>
                        <button class="btn ghost" type="button" @click="emit('navigate', 'validation')">
                          Ver validación
                        </button>
                        <button class="btn ghost" type="button" @click="emit('navigate', 'method')">
                          Cómo se puntúa
                        </button>
                      </div>
                    </div>
                    <div class="expand-col">
                      <h4 class="sub-head">Cuerdas del segmento</h4>
                      <div class="table-scroll tight">
                        <table>
                          <thead>
                            <tr>
                              <th>Orden <InfoTip text="Posición ordinal de la cuerda dentro de su ficha; no es una distancia física." placement="below" /></th>
                              <th>Valor <InfoTip text="Valor registrado. «No disponible» significa dato ausente, no cero." placement="below" /></th>
                              <th>Estado <InfoTip text="Disponibilidad del valor y completitud del color, en dos líneas." placement="below" /></th>
                              <th>Código <InfoTip text="Código cromático original de la ficha. Se muestra tal cual; no se le atribuye un significado fijo." placement="below" /></th>
                              <th>Subs.</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="cord in segmentCords" :key="cord.cord_id">
                              <td class="rank-cell">{{ cordOrderLabel(cord) }}</td>
                              <td class="num-cell">
                                {{ cord.total_value ?? 'No disponible' }}
                                <small v-if="cord.total_value === null" class="status-line">{{ valueStatusTitle(cord.value_status) }}</small>
                              </td>
                              <td class="status-cell">
                                <span>{{ valueStatusTitle(cord.value_status) }}</span>
                                <small class="status-color">{{ colorStatusTitle(cord.color_status) }}</small>
                              </td>
                              <td>{{ cord.color_pattern ?? 'Sin código' }}</td>
                              <td class="num-cell">{{ childCount(cord) }}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
