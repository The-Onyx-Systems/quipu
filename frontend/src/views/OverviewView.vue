<script setup lang="ts">
import { computed } from 'vue'
import InfoTip from '../components/InfoTip.vue'
import QuipuViewer from '../components/QuipuViewer.vue'
import { patternLabel, percent, pValue } from '../lib/format'
import type { AnalysisArtifact } from '../types'

const props = defineProps<{
  artifact: AnalysisArtifact
  selectedId: string
}>()

const emit = defineEmits<{
  select: [quipuId: string]
  navigate: [view: string, quipuId?: string]
}>()

const candidates = computed(() => props.artifact.ranking)
const topFive = computed(() => candidates.value.slice(0, 5))
const fifth = computed(() => candidates.value[4] ?? null)
const sixth = computed(() => candidates.value[5] ?? null)
const selected = computed(
  () => candidates.value.find((item) => item.quipu_id === props.selectedId) ?? null,
)
const selectedDetail = computed(() =>
  props.selectedId ? props.artifact.details[props.selectedId] ?? null : null,
)
</script>

<template>
  <div class="view">
    <header class="page-head">
      <h1>¿Qué quipus se parecen al modelo de Huánuco?</h1>
      <p class="lede">
        El ranking prioriza fichas por compatibilidad estructural con el registro de referencia y
        separa la evidencia estadística para poder revisarla de forma independiente.
      </p>
    </header>

    <div class="overview-grid">
      <section class="ov-main">
        <section class="model-card">
          <div class="model-copy">
            <h2>Modelo de referencia</h2>
            <p>
              La ficha moderna QU1001 organiza 28 cuerdas en dos bloques de servicios:
              <strong>estatales</strong> con grupos de longitudes 2, 4 y 1, y
              <strong>locales</strong> con longitudes 6, 9 y 1.
              <InfoTip
                text="El modelo proviene de un documento colonial de 1549 sobre los servicios que los chupaychos de Huánuco prestaban al Inca. No es una medición arqueológica."
                :link="{ href: 'https://hackatonquipu.com/bases', label: 'Bases y modelo oficial' }"
              />
            </p>
          </div>
          <div class="model-figures">
            <div><span>Estatal</span><b>2.000</b></div>
            <div><span>Local</span><b>1.880</b></div>
          </div>
          <button class="btn ghost" type="button" @click="emit('navigate', 'method')">
            Cómo se compara
          </button>
        </section>

        <section>
          <div class="section-head">
            <h2>Primeros cinco</h2>
            <span class="section-meta">{{ candidates.length }} candidatos elegibles</span>
          </div>
          <div class="cand-list">
            <button
              v-for="candidate in topFive"
              :key="candidate.quipu_id"
              class="cand-row"
              :class="{ chosen: candidate.quipu_id === selectedId }"
              type="button"
              @click="emit('select', candidate.quipu_id)"
            >
              <span class="rank-number">{{ candidate.rank }}</span>
              <span class="cand-name">
                <b>{{ candidate.quipu_id }}</b>
                <small>{{ patternLabel(candidate.pattern) }} · {{ candidate.primary_cord_count }} cuerdas</small>
              </span>
              <span class="meter" aria-hidden="true"><i :style="{ width: percent(candidate.structural_score) }" /></span>
              <span class="row-score">{{ percent(candidate.structural_score) }}</span>
            </button>
          </div>
          <div v-if="fifth && sixth" class="boundary">
            <div class="boundary-head">
              <h3>El límite del top cinco</h3>
              <InfoTip
                text="El quinto y el sexto candidato se muestran juntos para que el corte del ranking sea auditable con las mismas métricas."
              />
            </div>
            <div class="boundary-row">
              <span>5.º · {{ fifth.quipu_id }}</span>
              <b>{{ percent(fifth.structural_score) }}</b>
              <small>p ajustado {{ pValue(fifth.p_adjusted) }} · estabilidad {{ percent(fifth.robustness) }}</small>
            </div>
            <div class="boundary-row">
              <span>6.º · {{ sixth.quipu_id }}</span>
              <b>{{ percent(sixth.structural_score) }}</b>
              <small>p ajustado {{ pValue(sixth.p_adjusted) }} · estabilidad {{ percent(sixth.robustness) }}</small>
            </div>
          </div>
        </section>

        <section>
          <div class="section-head">
            <h2>{{ selected?.quipu_id ?? 'Candidato' }}</h2>
            <div class="section-actions">
              <span v-if="selected" class="section-meta">
                {{ patternLabel(selected.pattern) }} · segmento
                {{ selected.matched_segment?.start_order }}–{{ selected.matched_segment?.end_order }}
              </span>
              <button
                v-if="selected"
                class="btn ghost"
                type="button"
                @click="emit('navigate', 'visualizer', selected.quipu_id)"
              >
                Abrir en el visualizador
              </button>
            </div>
          </div>
          <QuipuViewer
            v-if="selectedDetail"
            :cords="selectedDetail.cords"
            :highlight-ids="selected?.matched_segment?.cord_ids ?? []"
            :label="selected?.quipu_id ?? ''"
            :height="340"
          />
          <p class="viewer-note">
            Arrastra para desplazarte y usa los controles para acercar. Cada cuerda puede
            inspeccionarse con el puntero; el sombreado marca el segmento con mejor ajuste.
          </p>
        </section>
      </section>

      <aside class="ov-side">
        <section class="panel">
          <h2>Corpus analizado</h2>
          <div class="stat-line"><span>Fichas</span><b>{{ artifact.summary.quipu_count }}</b></div>
          <div class="stat-line"><span>Cuerdas</span><b>{{ artifact.summary.cord_count.toLocaleString('es') }}</b></div>
          <div class="stat-line"><span>Cuerdas principales</span><b>{{ artifact.summary.primary_cord_count.toLocaleString('es') }}</b></div>
          <div class="coverage-block">
            <div><span>Cobertura de valores <InfoTip text="Proporción de cuerdas con valor numérico registrado. Los faltantes nunca se tratan como cero." /></span><b>{{ percent(artifact.summary.value_coverage) }}</b></div>
            <div class="track"><i :style="{ width: percent(artifact.summary.value_coverage) }" /></div>
          </div>
          <div class="coverage-block">
            <div><span>Cobertura de color</span><b>{{ percent(artifact.summary.color_coverage) }}</b></div>
            <div class="track alt"><i :style="{ width: percent(artifact.summary.color_coverage) }" /></div>
          </div>
        </section>

        <section v-if="selected" class="panel accent">
          <h2>{{ selected.quipu_id }}</h2>
          <div class="big-score">{{ percent(selected.structural_score) }}</div>
          <p class="score-caption">
            compatibilidad estructural
            <InfoTip text="Subpuntuación combinada de semejanza numérica, posición, patrón cromático y estructura. Los pesos se declaran en el método." />
          </p>
          <div class="metric-pair">
            <div><span>p ajustado <InfoTip text="Valor p corregido por comparaciones múltiples (Benjamini–Hochberg)." /></span><b>{{ pValue(selected.p_adjusted) }}</b></div>
            <div><span>Efecto <InfoTip text="Puntuación observada menos el promedio de las permutaciones." /></span><b>{{ selected.effect_size?.toFixed(3) ?? '—' }}</b></div>
          </div>
          <button class="btn ghost" type="button" @click="emit('navigate', 'validation')">
            Ver validación
          </button>
        </section>
      </aside>
    </div>
  </div>
</template>
