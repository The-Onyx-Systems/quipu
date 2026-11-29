<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadAnalysis } from './api/analysis'
import MethodView from './views/MethodView.vue'
import OverviewView from './views/OverviewView.vue'
import RankingView from './views/RankingView.vue'
import ValidationView from './views/ValidationView.vue'
import VisualizerView from './views/VisualizerView.vue'
import type { AnalysisArtifact } from './types'

type View = 'overview' | 'ranking' | 'validation' | 'visualizer' | 'method'

const views: { id: View; label: string }[] = [
  { id: 'overview', label: 'Resumen' },
  { id: 'ranking', label: 'Candidatos' },
  { id: 'validation', label: 'Validación' },
  { id: 'visualizer', label: 'Explorar' },
  { id: 'method', label: 'Método' },
]

const view = ref<View>('overview')
const artifact = ref<AnalysisArtifact | null>(null)
const loadError = ref('')
const selectedId = ref('')
const visualizerRequest = ref({ id: '', highlight: [] as string[], seq: 0 })

onMounted(async () => {
  try {
    artifact.value = await loadAnalysis()
    selectedId.value = artifact.value.ranking[0]?.quipu_id ?? ''
  } catch (error) {
    loadError.value =
      error instanceof Error ? error.message : 'No se pudo cargar el análisis.'
  }
})

function selectCandidate(quipuId: string) {
  selectedId.value = quipuId
}

function navigate(target: string, quipuId?: string, highlightIds?: string[]) {
  if (!views.some((item) => item.id === target)) return
  if (target === 'visualizer' && quipuId) {
    const request = visualizerRequest.value
    visualizerRequest.value = {
      id: quipuId,
      highlight: highlightIds ?? [],
      seq: request.seq + 1,
    }
  }
  view.value = target as View
}
</script>

<template>
  <div class="app-shell">
    <header class="masthead">
      <a class="brand" href="#" aria-label="QuipuRank, volver al resumen" @click.prevent="view = 'overview'">
        <span class="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
        <span>QuipuRank</span>
      </a>
      <nav class="main-nav" aria-label="Secciones">
        <button
          v-for="item in views"
          :key="item.id"
          type="button"
          :class="{ active: view === item.id }"
          :aria-current="view === item.id ? 'page' : undefined"
          @click="view = item.id"
        >
          {{ item.label }}
        </button>
      </nav>
    </header>

    <main v-if="artifact" class="page" :class="{ flush: view === 'visualizer' }">
      <OverviewView
        v-if="view === 'overview'"
        :artifact="artifact"
        :selected-id="selectedId"
        @select="selectCandidate"
        @navigate="navigate"
      />
      <RankingView
        v-else-if="view === 'ranking'"
        :artifact="artifact"
        :selected-id="selectedId"
        @select="selectCandidate"
        @navigate="navigate"
      />
      <ValidationView
        v-else-if="view === 'validation'"
        :artifact="artifact"
        :selected-id="selectedId"
        @select="selectCandidate"
        @navigate="navigate"
      />
      <VisualizerView
        v-else-if="view === 'visualizer'"
        :artifact="artifact"
        :request="visualizerRequest"
        @select="selectCandidate"
        @navigate="navigate"
      />
      <MethodView v-else :artifact="artifact" @navigate="navigate" />
    </main>

    <main v-else class="setup-screen">
      <h1>{{ loadError ? 'Falta el artefacto de análisis' : 'Cargando análisis' }}</h1>
      <p v-if="loadError">
        {{ loadError }} Descarga el corpus según el README y ejecuta
        <code>uv run quipu-rank</code> desde la raíz del proyecto.
      </p>
    </main>
  </div>
</template>
