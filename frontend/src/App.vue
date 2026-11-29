<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadAnalysis } from './api/analysis'
import CordSequence from './components/CordSequence.vue'
import NullPlot from './components/NullPlot.vue'
import type { AnalysisArtifact, Candidate } from './types'

type View = 'overview' | 'ranking' | 'validation' | 'method'

const views: { id: View; label: string }[] = [
  { id: 'overview', label: 'Resumen' },
  { id: 'ranking', label: 'Candidatos' },
  { id: 'validation', label: 'Validación' },
  { id: 'method', label: 'Método' },
]
const activeView = ref<View>('overview')
const artifact = ref<AnalysisArtifact | null>(null)
const loadError = ref('')
const selectedId = ref('')
const query = ref('')

onMounted(async () => {
  try {
    artifact.value = await loadAnalysis()
    selectedId.value = artifact.value.ranking[0]?.quipu_id ?? ''
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'No se pudo cargar el análisis.'
  }
})

const candidates = computed(() => artifact.value?.ranking ?? [])
const filteredCandidates = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return candidates.value.filter((candidate) => {
    return !needle || `${candidate.quipu_id} ${candidate.alias ?? ''}`.toLowerCase().includes(needle)
  })
})
const selected = computed(
  () => candidates.value.find((candidate) => candidate.quipu_id === selectedId.value) ?? null,
)
const selectedDetail = computed(() =>
  selectedId.value ? artifact.value?.details[selectedId.value] ?? null : null,
)
const selectedSegmentCords = computed(() => {
  const ids = new Set(selected.value?.matched_segment?.cord_ids ?? [])
  return selectedDetail.value?.cords.filter((cord) => ids.has(cord.cord_id)) ?? []
})
const selectedValidation = computed(() =>
  selectedId.value ? artifact.value?.validation[selectedId.value] ?? null : null,
)
const sixth = computed(() => candidates.value[5] ?? null)
const topFive = computed(() => candidates.value.slice(0, 5))
const fifth = computed(() => candidates.value[4] ?? null)
const generatedAt = computed(() => {
  if (!artifact.value) return ''
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(artifact.value.generated_at),
  )
})

function percent(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}
function pValue(value: number | null | undefined) {
  if (value === null || value === undefined) return '—'
  return value < 0.001 ? '<0,001' : value.toFixed(3).replace('.', ',')
}
function select(candidate: Candidate) {
  selectedId.value = candidate.quipu_id
  if (activeView.value === 'overview') activeView.value = 'ranking'
}
</script>

<template>
  <div class="app-shell">
    <header class="masthead">
      <a class="brand" href="#" aria-label="QuipuRank, inicio" @click.prevent="activeView = 'overview'">
        <span class="brand-mark" aria-hidden="true">
          <i /><i /><i /><i />
        </span>
        <span>QuipuRank</span>
      </a>
      <nav class="main-nav" aria-label="Secciones">
        <button
          v-for="view in views"
          :key="view.id"
          :class="{ active: activeView === view.id }"
          @click="activeView = view.id"
        >
          {{ view.label }}
        </button>
      </nav>
      <div class="run-status">
        <span class="status-dot" />
        <span>{{ artifact?.dataset_version ?? 'Análisis local' }}</span>
      </div>
    </header>

    <main v-if="artifact" class="page">
      <section class="page-intro">
        <div>
          <p class="kicker">Archivo de patrones · Referencia QU1001</p>
          <h1 v-if="activeView === 'overview'">¿Qué formas se repiten?</h1>
          <h1 v-else-if="activeView === 'ranking'">Candidatos estructurales</h1>
          <h1 v-else-if="activeView === 'validation'">El orden frente al azar</h1>
          <h1 v-else>Cómo se construyó el ranking</h1>
          <p class="intro-copy">
            Compatibilidad medible con el modelo de Huánuco. No es una traducción ni una conclusión
            sobre significado histórico.
          </p>
        </div>
        <div class="run-chip">
          <span>Corrida {{ artifact.run_id }}</span>
          <small>{{ generatedAt }}</small>
        </div>
      </section>

      <div v-if="activeView === 'overview'" class="overview-layout">
        <section class="overview-main">
          <div class="model-band">
            <div class="model-copy">
              <span class="model-glyph" aria-hidden="true">⌁</span>
              <div>
                <p class="kicker">Modelo de comparación</p>
                <h2>Dos registros, una referencia</h2>
                <p>
                  Huánuco separa servicios estatales y locales en grupos con subtotales de
                  <strong>2.000</strong> y <strong>1.880</strong>.
                </p>
              </div>
            </div>
            <div class="model-totals">
              <div><span>Estatal</span><b>2.000</b></div>
              <div><span>Local</span><b>1.880</b></div>
            </div>
          </div>

          <section class="section-block">
            <div class="section-heading">
              <div>
                <p class="kicker">Priorización</p>
                <h2>Primeros cinco</h2>
              </div>
              <button class="text-button" @click="activeView = 'ranking'">Ver ranking completo</button>
            </div>
            <div class="candidate-list">
              <button
                v-for="candidate in topFive"
                :key="candidate.quipu_id"
                class="candidate-row"
                :class="{ chosen: candidate.quipu_id === selectedId }"
                @click="select(candidate)"
              >
                <span class="rank-number">{{ String(candidate.rank).padStart(2, '0') }}</span>
                <span class="candidate-name">
                  <b>{{ candidate.quipu_id }}</b>
                  <small>{{ candidate.pattern === 'state' ? 'Bloque estatal' : 'Bloque local' }} · {{ candidate.primary_cord_count }} cuerdas</small>
                </span>
                <span class="row-meter"><i :style="{ width: percent(candidate.structural_score) }" /></span>
                <span class="row-score">{{ percent(candidate.structural_score) }}</span>
              </button>
            </div>
            <div v-if="sixth && fifth" class="cutline-compare">
              <div class="cutline-title">
                <span>El límite del top cinco</span>
                <small>Similitud, evidencia ajustada y estabilidad se consideran por separado.</small>
              </div>
              <div class="boundary-candidate">
                <span>5.º · {{ fifth.quipu_id }}</span>
                <b>{{ percent(fifth.structural_score) }}</b>
                <small>p ajustado {{ pValue(fifth.p_adjusted) }} · estabilidad {{ percent(fifth.robustness) }}</small>
              </div>
              <div class="boundary-candidate">
                <span>6.º · {{ sixth.quipu_id }}</span>
                <b>{{ percent(sixth.structural_score) }}</b>
                <small>p ajustado {{ pValue(sixth.p_adjusted) }} · estabilidad {{ percent(sixth.robustness) }}</small>
              </div>
              <p>El puesto final refleja el índice combinado publicado; estas métricas permiten revisar el intercambio que determina el corte.</p>
            </div>
          </section>

          <section class="section-block sequence-block">
            <div class="section-heading">
              <div>
                <p class="kicker">Secuencia seleccionada</p>
                <h2>{{ selected?.quipu_id ?? 'Sin candidato' }}</h2>
              </div>
              <span class="plain-tag">{{ selected?.matched_segment?.start_order }}–{{ selected?.matched_segment?.end_order }} · {{ selected?.pattern }}</span>
            </div>
            <CordSequence
              v-if="selectedDetail"
              :cords="selectedDetail.cords"
              :matched-ids="selected?.matched_segment?.cord_ids"
            />
            <p class="sequence-caption">
              Las cuerdas destacadas forman el segmento de mayor puntuación. Las etiquetas son
              órdenes ordinales; no representan distancia física.
            </p>
          </section>
        </section>

        <aside class="side-rail">
          <section class="stat-panel">
            <div class="panel-title">
              <span>Corpus analizado</span>
              <span class="tiny-dot" />
            </div>
            <div class="stat-line"><span>Fichas arqueológicas</span><b>{{ artifact.summary.quipu_count }}</b></div>
            <div class="stat-line"><span>Cuerdas registradas</span><b>{{ artifact.summary.cord_count.toLocaleString('es') }}</b></div>
            <div class="stat-line"><span>Nivel principal</span><b>{{ artifact.summary.primary_cord_count.toLocaleString('es') }}</b></div>
            <div class="coverage-block">
              <div><span>Cobertura de valores</span><b>{{ percent(artifact.summary.value_coverage) }}</b></div>
              <div class="coverage-track"><i :style="{ width: percent(artifact.summary.value_coverage) }" /></div>
            </div>
            <div class="coverage-block">
              <div><span>Cobertura de color</span><b>{{ percent(artifact.summary.color_coverage) }}</b></div>
              <div class="coverage-track muted-track"><i :style="{ width: percent(artifact.summary.color_coverage) }" /></div>
            </div>
          </section>

          <section class="focus-panel">
            <p class="kicker">Evidencia principal</p>
            <div class="large-score">{{ percent(selected?.structural_score) }}</div>
            <p>Compatibilidad estructural observada</p>
            <div class="metric-pair">
              <div><span>p ajustado</span><b>{{ pValue(selected?.p_adjusted) }}</b></div>
              <div><span>Efecto</span><b>{{ selected?.effect_size?.toFixed(3) ?? '—' }}</b></div>
            </div>
            <p class="caution">Cada medida se muestra por separado; una no compensa una incompatibilidad en otra.</p>
          </section>

          <button class="method-link" @click="activeView = 'method'">
            <span>Ver supuestos, nulo y parámetros</span><b aria-hidden="true">↗</b>
          </button>
        </aside>
      </div>

      <section v-else-if="activeView === 'ranking'" class="ranking-layout">
        <div class="ranking-main">
          <div class="section-heading ranking-head">
            <div>
              <p class="kicker">{{ candidates.length }} candidatos evaluables</p>
              <h2>Ranking completo</h2>
            </div>
            <label class="search-box">
              <span class="sr-only">Buscar por código o nombre</span>
              <input v-model="query" type="search" placeholder="Buscar ficha" />
            </label>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>Rango</th><th>Ficha</th><th>Patrón</th><th>Similitud</th><th>p ajustado</th><th>Efecto</th><th>Cobertura</th><th>Estabilidad</th></tr>
              </thead>
              <tbody>
                <tr
                  v-for="candidate in filteredCandidates"
                  :key="candidate.quipu_id"
                  :class="{ selected: selectedId === candidate.quipu_id }"
                  tabindex="0"
                  @click="select(candidate)"
                  @keydown.enter="select(candidate)"
                >
                  <td class="rank-cell">{{ String(candidate.rank).padStart(2, '0') }}</td>
                  <td><b>{{ candidate.quipu_id }}</b><small>{{ candidate.alias || 'Sin alias' }}</small></td>
                  <td>{{ candidate.pattern }}</td>
                  <td>{{ percent(candidate.structural_score) }}</td>
                  <td>{{ pValue(candidate.p_adjusted) }}</td>
                  <td>{{ candidate.effect_size?.toFixed(3) ?? '—' }}</td>
                  <td>{{ percent(candidate.coverage) }}</td>
                  <td>{{ percent(candidate.robustness) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="table-footnote">El sexto candidato queda visible para explicar el corte del top cinco. Los valores p se corrigen con Benjamini–Hochberg.</p>
        </div>
        <aside v-if="selected" class="candidate-detail">
          <p class="kicker">Detalle de candidato · Puesto {{ selected.rank }}</p>
          <h2>{{ selected.quipu_id }}</h2>
          <p class="detail-score">{{ percent(selected.structural_score) }} <span>ajuste estructural</span></p>
          <dl>
            <div><dt>Segmento</dt><dd>{{ selected.matched_segment?.start_order }}–{{ selected.matched_segment?.end_order }}</dd></div>
            <div><dt>Bloque de referencia</dt><dd>{{ selected.pattern }}</dd></div>
            <div><dt>p empírico</dt><dd>{{ pValue(selected.p_empirical) }}</dd></div>
            <div><dt>p ajustado</dt><dd>{{ pValue(selected.p_adjusted) }}</dd></div>
          </dl>
          <h3>Subpuntuaciones</h3>
          <div v-for="(value, key) in selected.sub_score" :key="key" class="subscore-row">
            <span>{{ key.replace('score_', '') }}</span><b>{{ percent(value) }}</b>
          </div>
          <ul class="explanation-list">
            <li v-for="line in selected.explanation" :key="line">{{ line }}</li>
          </ul>
          <CordSequence
            v-if="selectedDetail"
            :cords="selectedDetail.cords"
            :matched-ids="selected.matched_segment?.cord_ids"
          />
          <h3>Cuerdas del segmento destacado</h3>
          <div class="segment-table-wrap">
            <table class="segment-table">
              <thead>
                <tr><th>Orden</th><th>Valor</th><th>Estado</th><th>Código de color</th><th>Estado</th><th>Subs.</th></tr>
              </thead>
              <tbody>
                <tr v-for="cord in selectedSegmentCords" :key="cord.cord_id">
                  <td>{{ cord.recorded_order ?? cord.record_index }}</td>
                  <td>{{ cord.total_value ?? 'Ausente' }}</td>
                  <td>{{ cord.value_status }}</td>
                  <td>{{ cord.color_pattern ?? 'Ausente' }}</td>
                  <td>{{ cord.color_status }}</td>
                  <td>{{ cord.subsidiary_count }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </aside>
      </section>

      <section v-else-if="activeView === 'validation'" class="validation-layout">
        <aside class="validation-picker">
          <p class="kicker">Candidato</p>
          <button
            v-for="candidate in topFive"
            :key="candidate.quipu_id"
            :class="{ chosen: selectedId === candidate.quipu_id }"
            @click="selectedId = candidate.quipu_id"
          >
            <span>{{ candidate.rank }}.</span><b>{{ candidate.quipu_id }}</b>
          </button>
        </aside>
        <div v-if="selected && selectedValidation" class="validation-content">
          <p class="kicker">Permutación dentro de la ficha</p>
          <h2>{{ selected.quipu_id }} frente a {{ selectedValidation.permutations.toLocaleString('es') }} órdenes aleatorios</h2>
          <p class="validation-intro">
            Se conservan los valores, colores y ramas de cada cuerda como un conjunto. Solo cambia
            el orden entre unidades principales dentro del quipu.
          </p>
          <div class="plot-panel">
            <NullPlot :observed="selectedValidation.observed_score" :values="selectedValidation.null_distribution" />
            <div class="plot-stats">
              <div><span>Puntuación observada</span><b>{{ percent(selectedValidation.observed_score) }}</b></div>
              <div><span>p empírico</span><b>{{ pValue(selected.p_empirical) }}</b></div>
              <div><span>p ajustado</span><b>{{ pValue(selected.p_adjusted) }}</b></div>
              <div><span>Diferencia vs. media nula</span><b>{{ selected.effect_size?.toFixed(3) ?? '—' }}</b></div>
            </div>
          </div>
          <p class="caution wide-caution">La prueba evalúa dependencia del orden bajo este modelo de aleatorización; no demuestra una relación semántica, una traducción ni una relación histórica.</p>
        </div>
        <div v-else class="empty-state">No hay una distribución nula guardada para este candidato.</div>
      </section>

      <section v-else class="method-layout">
        <div class="method-main">
          <p class="kicker">Protocolo de análisis · v{{ artifact.algorithm_version }}</p>
          <h2>Reglas antes que conclusiones</h2>
          <p class="method-lead">El ranking combina compatibilidad estructural, evidencia de permutación ajustada y estabilidad ante pesos alternativos. Es una herramienta de priorización, no un descifrador.</p>
          <div class="method-steps">
            <article><span>Datos</span><h3>Una ficha por secuencia</h3><p>Se usa la edición Medium. Solo entran cuerdas de nivel 1; las ramas subsidiarias permanecen unidas a su cuerda durante la aleatorización.</p></article>
            <article><span>Búsqueda</span><h3>Ventanas contiguas</h3><p>Se buscan segmentos con las longitudes de grupo publicadas para los bloques estatal y local. Los valores ausentes no se convierten en cero.</p></article>
            <article><span>Nulo</span><h3>Orden aleatorio dentro de la ficha</h3><p>Se aplica la misma búsqueda a {{ artifact.parameters.permutations.toLocaleString('es') }} permutaciones por candidato, con semilla {{ artifact.parameters.random_seed }}. Nunca se mezclan cuerdas entre fichas.</p></article>
            <article><span>Selección</span><h3>Control de comparaciones</h3><p>Los valores p empíricos se ajustan con {{ artifact.parameters.multiple_testing }}. La robustez cuenta la presencia entre los diez primeros bajo tres pesos estructurales.</p></article>
          </div>
          <h3 class="weights-title">Pesos publicados en esta corrida</h3>
          <div class="weights-grid">
            <div v-for="(weight, label) in artifact.parameters.score_weights" :key="label"><span>{{ label.replace('_', ' ') }}</span><b>{{ percent(weight) }}</b></div>
          </div>
          <h3 class="weights-title">Pesos del orden final</h3>
          <div class="weights-grid">
            <div v-for="(weight, label) in artifact.parameters.ranking_weights" :key="label"><span>{{ label.replace('_', ' ') }}</span><b>{{ percent(weight) }}</b></div>
          </div>
        </div>
        <aside class="limits-panel">
          <p class="kicker">Límites de interpretación</p>
          <h3>Lo que los datos no dicen</h3>
          <ul>
            <li>Una puntuación alta indica compatibilidad con esta regla de búsqueda, no equivalencia con Huánuco.</li>
            <li>Un p pequeño no es la probabilidad de que una interpretación histórica sea verdadera.</li>
            <li>Los códigos cromáticos se comparan por patrones de repetición, sin asignarles significado.</li>
            <li>El orden ordinal no equivale a distancia física; el espaciado ilustrativo no se usa.</li>
          </ul>
        </aside>
      </section>

      <footer class="page-footer">
        <span>{{ artifact.dataset_version }} · {{ artifact.summary.cord_count.toLocaleString('es') }} cuerdas</span>
        <span>Run {{ artifact.run_id }} · semilla {{ artifact.parameters.random_seed }} · {{ artifact.parameters.permutations }} permutaciones</span>
      </footer>
    </main>

    <main v-else class="setup-screen">
      <div class="setup-mark">Q</div>
      <p class="kicker">QuipuRank · análisis local</p>
      <h1>{{ loadError ? 'Falta el artefacto de análisis' : 'Cargando análisis' }}</h1>
      <p v-if="loadError">
        {{ loadError }} Descarga los corpus según la documentación y ejecuta
        <code>uv run quipu-rank</code> desde la raíz del proyecto.
      </p>
    </main>
  </div>
</template>
