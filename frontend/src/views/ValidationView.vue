<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InfoTip from '../components/InfoTip.vue'
import NullPlot from '../components/NullPlot.vue'
import QuipuViewer from '../components/QuipuViewer.vue'
import { percent, pValue } from '../lib/format'
import type { AnalysisArtifact } from '../types'

const props = defineProps<{
  artifact: AnalysisArtifact
  selectedId: string
}>()

const emit = defineEmits<{
  select: [quipuId: string]
  navigate: [view: string, quipuId?: string]
}>()

const validationIds = computed(() => Object.keys(props.artifact.validation))
const activeId = ref('')

watch(
  () => [props.selectedId, validationIds.value] as const,
  ([selected]) => {
    if (!validationIds.value.length) return
    activeId.value = validationIds.value.includes(selected)
      ? selected
      : (activeId.value && validationIds.value.includes(activeId.value) ? activeId.value : validationIds.value[0]!)
  },
  { immediate: true },
)

const candidate = computed(
  () => props.artifact.ranking.find((item) => item.quipu_id === activeId.value) ?? null,
)
const validation = computed(() =>
  activeId.value ? props.artifact.validation[activeId.value] ?? null : null,
)
const detail = computed(() =>
  activeId.value ? props.artifact.details[activeId.value] ?? null : null,
)
</script>

<template>
  <div class="view">
    <header class="page-head">
      <h1>El orden frente al azar</h1>
      <p class="lede">
        La prueba de permutación
        <InfoTip
          text="Prueba estadística que compara el estadístico observado con su distribución bajo reordenamientos aleatorios de los mismos datos."
          :link="{ href: 'https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.permutation_test.html', label: 'scipy.stats.permutation_test' }"
        />
        reordena las cuerdas dentro de cada ficha y repite la búsqueda completa. La puntuación
        observada debe superar a esos órdenes aleatorios para que el patrón interese.
      </p>
    </header>

    <div class="val-grid">
      <nav class="val-picker" aria-label="Candidatos con distribución nula">
        <button
          v-for="id in validationIds"
          :key="id"
          type="button"
          :class="{ chosen: id === activeId }"
          @click="emit('select', id)"
        >
          <b>{{ artifact.ranking.find((item) => item.quipu_id === id)?.rank }}</b>
          <span>{{ id }}</span>
        </button>
      </nav>

      <section v-if="candidate && validation" class="val-main">
        <h2>{{ candidate.quipu_id }} · {{ validation.permutations.toLocaleString('es') }} permutaciones</h2>
        <div class="val-actions">
          <button class="btn ghost" type="button" @click="emit('navigate', 'visualizer', activeId)">
            Abrir en el visualizador
          </button>
        </div>
        <p class="val-copy">
          Cada permutación mueve cuerdas principales completas, con sus subsidiarias y todos sus
          atributos, dentro de la misma ficha. Nunca se mezclan cuerdas entre quipus.
        </p>

        <div class="plot-panel">
          <NullPlot :observed="validation.observed_score" :values="validation.null_distribution" />
          <div class="plot-stats">
            <div>
              <span>Puntuación observada</span>
              <b>{{ percent(validation.observed_score) }}</b>
            </div>
            <div>
              <span>p empírico <InfoTip text="Fracción de permutaciones que igualan o superan la puntuación observada, más uno, sobre el total más uno." /></span>
              <b>{{ pValue(candidate.p_empirical) }}</b>
            </div>
            <div>
              <span>p ajustado <InfoTip text="p empírico tras la corrección de Benjamini–Hochberg por las comparaciones entre fichas." /></span>
              <b>{{ pValue(candidate.p_adjusted) }}</b>
            </div>
            <div>
              <span>Diferencia sobre la media nula</span>
              <b>{{ candidate.effect_size?.toFixed(3) ?? '—' }}</b>
            </div>
          </div>
        </div>

        <QuipuViewer
          v-if="detail"
          :cords="detail.cords"
          :highlight-ids="candidate.matched_segment?.cord_ids ?? []"
          :label="candidate.quipu_id"
          :height="300"
        />

        <p class="caution">
          La prueba evalúa si el patrón depende del orden bajo este modelo de aleatorización. No
          demuestra una relación semántica, una traducción ni un vínculo histórico: para eso haría
          falta evidencia externa al corpus.
        </p>
      </section>
      <div v-else class="empty-state">Este candidato no tiene distribución nula guardada.</div>
    </div>
  </div>
</template>
