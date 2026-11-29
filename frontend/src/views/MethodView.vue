<script setup lang="ts">
import { computed } from 'vue'
import CodeBlock from '../components/CodeBlock.vue'
import InfoTip from '../components/InfoTip.vue'
import NullPlot from '../components/NullPlot.vue'
import { percent } from '../lib/format'
import type { AnalysisArtifact, Cord } from '../types'

const props = defineProps<{
  artifact: AnalysisArtifact
}>()

const emit = defineEmits<{ navigate: [view: string, quipuId?: string, highlightIds?: string[]] }>()

const referenceCords = computed(() => props.artifact.huanuco_reference.cords ?? [])

function referenceBlockIds(orders: number[]): string[] {
  return referenceCords.value
    .filter(
      (cord: Cord) =>
        !cord.parent_cord_id &&
        (cord.okr_level ?? 1) === 1 &&
        orders.includes(cord.recorded_order ?? -1),
    )
    .map((cord) => cord.cord_id)
}

const stateIds = computed(() => referenceBlockIds([1, 2, 3, 4, 5, 6, 25]))
const localIds = computed(() => referenceBlockIds([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 26]))

const topCandidate = computed(() => props.artifact.ranking[0] ?? null)
const topValidation = computed(() =>
  topCandidate.value ? props.artifact.validation[topCandidate.value.quipu_id] ?? null : null,
)

const toc = [
  ['m-datos', 'Datos'],
  ['m-unidades', 'Unidades y orden'],
  ['m-busqueda', 'Búsqueda de segmentos'],
  ['m-puntuacion', 'Puntuación'],
  ['m-elegibilidad', 'Elegibilidad'],
  ['m-permutacion', 'Permutación'],
  ['m-correccion', 'Comparaciones múltiples'],
  ['m-ponderacion', 'Ponderación y ranking'],
  ['m-limites', 'Límites'],
  ['m-reproduccion', 'Reproducción'],
  ['m-referencias', 'Referencias'],
] as const

const codeCoverage = `valid = np.isfinite(values)
numeric = np.where(valid, values, 0)
value_sums = np.concatenate(([0.0], np.cumsum(numeric)))
missing_sums = np.concatenate(([0], np.cumsum(~valid)))`

const codeNumericScore = `numeric_scores.append(
    np.exp(-5 * np.abs(group_values - expected) / max(abs(expected), 1))
)`

const codeEligibility = `eligible = (
    cord_count >= MIN_PRIMARY_CORDS and coverage >= MIN_VALUE_COVERAGE
)`

const codePermutation = `order = rng.permutation(cord_count)
permuted = SequenceData(
    values=sequence.values[order],
    colors=sequence.colors[order],
    orders=sequence.orders,
    subsidiary_counts=sequence.subsidiary_counts[order],
)
shuffled = score_sequence(permuted, color_signatures)`

const codePValue = `p_emp = (1 + np.count_nonzero(null >= observed)) / (len(null) + 1)`

const codeBH = `adjusted = min(
    adjusted,
    ordered[index]["p_empirical"] * count / (index + 1),
)`

const scoreWeightRows = [
  {
    label: 'Numérica',
    weight: '0,55',
    why: 'Los subtotales son la firma cuantitativa del modelo: los bloques estatal y local están definidos por sumas de 2.000 y 1.880. Es el componente con mayor peso y también el más depurable, porque cada subtotal se puede recomprobar a mano.',
  },
  {
    label: 'Posicional',
    weight: '0,20',
    why: 'El ordinal da plausibilidad a los límites de los grupos, pero no debe dominar: los saltos y huecos en los ordinales registrados son habituales y no implican una estructura distinta.',
  },
  {
    label: 'Cromática',
    weight: '0,15',
    why: 'Se comparan repeticiones y contrastes dentro de cada grupo, no significados. Un peso moderado evita premiar coincidencias cromáticas que pueden ser convenciones de registro.',
  },
  {
    label: 'Estructural',
    weight: '0,10',
    why: 'La densidad de subsidiarias de la referencia (2 de 28 cuerdas) es una señal débil; sirve como desempate suave, no como criterio principal.',
  },
]

const rankingWeightRows = [
  {
    label: 'Similitud estructural',
    weight: '0,60',
    why: 'La pregunta guía pide compatibilidad con el género del modelo; la similitud es la medida directa de esa compatibilidad.',
  },
  {
    label: 'Evidencia ajustada',
    weight: '0,30',
    why: 'Se usa 1 − p ajustado, nunca el p crudo: un p pequeño no es la probabilidad de que la hipótesis sea verdadera y no debe sumarse sin transformar.',
  },
  {
    label: 'Estabilidad',
    weight: '0,10',
    why: 'Cuenta en cuántos escenarios de pesos el candidato permanece entre los diez primeros. Es criterio de confianza y desempate, no de mérito.',
  },
]
</script>

<template>
  <article class="paper">
    <header class="paper-head">
      <h1>Cómo se construye el ranking</h1>
      <p class="lede">
        Todas las reglas se declaran antes de inspeccionar los resultados: qué se compara, con qué
        tolerancias, contra qué azar y con qué corrección. Esta página documenta cada decisión y
        señala el código exacto que la ejecuta.
      </p>
    </header>

    <nav class="paper-toc" aria-label="Secciones del método">
      <a v-for="[id, label] in toc" :key="id" :href="`#${id}`">{{ label }}</a>
    </nav>

    <section id="m-datos" class="paper-section">
      <h2><span class="sec-num">1</span> Datos</h2>
      <p>
        El análisis usa la edición <strong>Medium</strong> del corpus Open Quipu: 600 fichas
        arqueológicas y {{ artifact.summary.cord_count.toLocaleString('es') }} cuerdas, de las cuales
        {{ artifact.summary.primary_cord_count.toLocaleString('es') }} son colgantes de nivel 1.
        <InfoTip
          text="Se elige Medium porque incluye subsidiarias y vínculos, necesarios para reconstruir jerarquías por ficha."
          :link="{ href: 'https://github.com/open-quipu/quipus', label: 'Repositorio Open Quipu' }"
        />
        La ficha moderna QU1001 se carga desde la base de Huánuco y queda excluida de la búsqueda:
        es la referencia, no una candidata.
      </p>
      <div class="method-link-card">
        <div class="method-link-copy">
          <b>Figura 1 · La ficha de referencia</b>
          <p>
            QU1001 organiza 28 cuerdas; las cuerdas 3 y 4 arrastran subsidiarias (3.1 y 4.1) y los
            nudos se dibujan por posición decimal: unidades abajo, decenas, centenas y millares
            hacia arriba. Los códigos de color se muestran tal como están registrados.
          </p>
        </div>
        <button
          class="btn ghost"
          type="button"
          @click="emit('navigate', 'visualizer', 'QU1001')"
        >
          Abrir la referencia en el visualizador
        </button>
      </div>
    </section>

    <section id="m-unidades" class="paper-section">
      <h2><span class="sec-num">2</span> Unidades y orden</h2>
      <p>
        Cada ficha se representa como una secuencia ordenada de cuerdas de nivel 1, con sus
        subsidiarias colgando de la cuerda correspondiente. La unidad de análisis es la
        <strong>cuerda completa</strong>: valor, color, estados y ramas viajan siempre juntos.
        Durante la aleatorización, la unidad de permutación es la cuerda principal con todo su
        subárbol; nunca se barajan columnas por separado ni cuerdas entre fichas distintas.
      </p>
      <p>
        El orden es el <em>ordinal</em> registrado (<code>recorded_order</code>), no una distancia
        física. Los huecos y repeticiones se conservan tal cual y se documentan; el espaciado
        ilustrativo del modelo no se usa como medida arqueológica.
      </p>
      <div v-if="topCandidate" class="method-link-card">
        <div class="method-link-copy">
          <b>Figura 2 · El candidato con mejor puntuación, {{ topCandidate.quipu_id }}</b>
          <p>
            Ábrelo en el visualizador para inspeccionar sus subsidiarias y su secuencia completa.
            En fichas largas las subsidiarias se ocultan por defecto para no perder detalle;
            actívalas con el control «Subsidiarias» y arrastra o acerca para examinar cualquier
            cuerda.
          </p>
        </div>
        <button
          class="btn ghost"
          type="button"
          @click="emit('navigate', 'visualizer', topCandidate.quipu_id)"
        >
          Abrir {{ topCandidate.quipu_id }} en el visualizador
        </button>
      </div>
    </section>

    <section id="m-busqueda" class="paper-section">
      <h2><span class="sec-num">3</span> Búsqueda de segmentos</h2>
      <p>
        El modelo define bloques como grupos contiguos de longitudes fijas: el bloque estatal son
        grupos de 2, 4 y 1 cuerdas (800 + 700 + 500 = 2.000) y el local de 6, 9 y 1 (800 + 580 +
        500 = 1.880). En cada ficha se desliza una ventana de esa longitud total y se evalúan todas
        las posiciones posibles; no hay búsqueda libre de segmentos.
      </p>
      <p>
        Las sumas por grupo se calculan con sumas acumuladas sobre los valores observados, y la
        disponibilidad de datos se controla por separado: un valor ausente nunca se suma como cero.
        Un segmento con cobertura insuficiente queda marcado como no evaluable en lugar de recibir
        una puntuación.
      </p>
      <CodeBlock
        :code="codeCoverage"
        caption="Sumas acumuladas y conteo de faltantes por segmento · pipeline/quipu_rank/pipeline.py"
      />
      <div class="figure-pair">
        <div class="method-link-card">
          <div class="method-link-copy">
            <b>Figura 3a · Bloque estatal</b>
            <p>Grupos estatales de la referencia: cuerdas 1–6 y 25, con subtotales 800, 700 y 500.</p>
          </div>
          <button
            class="btn ghost"
            type="button"
            @click="emit('navigate', 'visualizer', 'QU1001', stateIds)"
          >
            Ver el bloque estatal
          </button>
        </div>
        <div class="method-link-card">
          <div class="method-link-copy">
            <b>Figura 3b · Bloque local</b>
            <p>Grupos locales de la referencia: cuerdas 7–21 y 26, con subtotales 800, 580 y 500.</p>
          </div>
          <button
            class="btn ghost"
            type="button"
            @click="emit('navigate', 'visualizer', 'QU1001', localIds)"
          >
            Ver el bloque local
          </button>
        </div>
      </div>
    </section>

    <section id="m-puntuacion" class="paper-section">
      <h2><span class="sec-num">4</span> Puntuación</h2>
      <p>
        Cada segmento candidato recibe cuatro subpuntuaciones normalizadas entre 0 y 1, todas
        guardadas en el artefacto para poder auditar cualquier fila del ranking:
      </p>
      <table class="paper-table">
        <thead>
          <tr><th>Componente</th><th>Definición</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Numérica</td>
            <td>
              Error relativo de cada subtotal frente al esperado, transformado con
              <code>exp(−5·|obs−esp|/máx(|esp|,1))</code>.
              <InfoTip text="El factor 5 y el denominador son hiperparámetros declarados: controlan cuán rápido decae la puntuación ante discrepancias y protegen el caso de subtotales esperados muy pequeños." />
            </td>
          </tr>
          <tr>
            <td>Posicional</td>
            <td>Proporción de ordinales consecutivos dentro de cada grupo encontrado.</td>
          </tr>
          <tr>
            <td>Cromática</td>
            <td>
              Coincidencia del patrón de repeticiones de color dentro del grupo frente al patrón del
              mismo grupo en la referencia. No compara significados.
            </td>
          </tr>
          <tr>
            <td>Estructural</td>
            <td>Densidad de subsidiarias del segmento frente a la de la referencia (2 de 28).</td>
          </tr>
        </tbody>
      </table>
      <CodeBlock
        :code="codeNumericScore"
        caption="Subpuntuación numérica por grupo · pipeline/quipu_rank/pipeline.py"
      />
    </section>

    <section id="m-elegibilidad" class="paper-section">
      <h2><span class="sec-num">5</span> Elegibilidad</h2>
      <p>
        Antes de mirar el ranking se fija una regla de entrada: al menos 16 cuerdas principales (la
        ventana local más larga del modelo) y una cobertura de valores de al menos
        {{ percent(artifact.parameters.min_value_coverage) }}. Las fichas que no cumplen quedan
        identificadas como no elegibles, no con puntuación cero.
      </p>
      <CodeBlock
        :code="codeEligibility"
        caption="Regla de elegibilidad · pipeline/quipu_rank/pipeline.py"
      />
    </section>

    <section id="m-permutacion" class="paper-section">
      <h2><span class="sec-num">6</span> Validación por permutación</h2>
      <p>
        La hipótesis nula operativa: condicionados a los atributos de una ficha, el orden original
        de las cuerdas no produce una puntuación mayor que órdenes aleatorios admisibles. Se
        ejecuta exactamente la misma búsqueda sobre el orden observado y sobre
        {{ artifact.parameters.permutations.toLocaleString('es') }} permutaciones por ficha, con
        semilla {{ artifact.parameters.random_seed }}.
        <InfoTip
          text="La semilla fija la secuencia de aleatorización; con los mismos datos y la misma semilla, los resultados son idénticos."
        />
      </p>
      <CodeBlock
        :code="codePermutation"
        caption="Permutación dentro de la ficha, conservando cada cuerda con sus atributos · pipeline/quipu_rank/pipeline.py"
      />
      <p>
        El valor p empírico cuenta cuántas permutaciones igualan o superan la puntuación
        observada:
      </p>
      <p class="formula">p<sub>emp</sub> = (1 + #{null ≥ observado}) / (B + 1)</p>
      <CodeBlock :code="codePValue" caption="Valor p empírico · pipeline/quipu_rank/pipeline.py" />
      <figure v-if="topValidation && topCandidate" class="figure">
        <NullPlot :observed="topValidation.observed_score" :values="topValidation.null_distribution" />
        <figcaption>
          Figura 4. Distribución nula de {{ topCandidate.quipu_id }}: puntuaciones de
          {{ topValidation.permutations.toLocaleString('es') }} permutaciones frente a la línea de
          su puntuación observada.
        </figcaption>
      </figure>
    </section>

    <section id="m-correccion" class="paper-section">
      <h2><span class="sec-num">7</span> Comparaciones múltiples</h2>
      <p>
        Se prueban muchas fichas y muchos segmentos, así que los p individuales exageran la
        evidencia. Como control primario se aplica Benjamini–Hochberg
        <InfoTip
          text="Controla la tasa de descubrimientos falsos: la proporción esperada de candidatos declarados significativos que en realidad no lo son."
          :link="{ href: 'https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html', label: 'multipletests en statsmodels' }"
        />
        sobre los p empíricos de todas las fichas elegibles.
      </p>
      <CodeBlock
        :code="codeBH"
        caption="Ajuste de Benjamini–Hochberg · pipeline/quipu_rank/pipeline.py"
      />
      <p>
        El procedimiento más estricto recomendado por la especificación (permutaciones globales con
        estadística máxima, maxT) no se ejecuta en esta versión; se declara como trabajo futuro
        antes de presentar resultados como concluyentes.
      </p>
    </section>

    <section id="m-ponderacion" class="paper-section">
      <h2><span class="sec-num">8</span> Ponderación y ranking</h2>
      <p>
        La similitud total combina las subpuntuaciones con pesos heurísticos declarados; no son
        coeficientes entrenados ni verdades naturales:
      </p>
      <table class="paper-table weights">
        <thead>
          <tr><th>Subpuntuación</th><th>Peso</th><th>Justificación</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in scoreWeightRows" :key="row.label">
            <td>{{ row.label }}</td>
            <td class="num-cell">{{ row.weight }}</td>
            <td>{{ row.why }}</td>
          </tr>
        </tbody>
      </table>
      <p>
        El orden final combina similitud, evidencia y estabilidad. El p crudo nunca se suma
        directamente a una puntuación 0–1:
      </p>
      <table class="paper-table weights">
        <thead>
          <tr><th>Criterio</th><th>Peso</th><th>Justificación</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rankingWeightRows" :key="row.label">
            <td>{{ row.label }}</td>
            <td class="num-cell">{{ row.weight }}</td>
            <td>{{ row.why }}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Como análisis de sensibilidad, el ranking se recalcula con dos escenarios alternativos de
        pesos (0,45/0,25/0,15/0,15 y 0,65/0,15/0,10/0,10) sin tocar el estadístico de permutación.
        La estabilidad de cada candidato es su presencia entre los diez primeros en esos
        escenarios; se muestra en la tabla de candidatos para que el lector vea qué tan sensible
        es cada puesto a las ponderaciones.
      </p>
    </section>

    <section id="m-limites" class="paper-section">
      <h2><span class="sec-num">9</span> Límites</h2>
      <ul class="limits-list">
        <li>
          Una puntuación alta indica compatibilidad con esta regla de búsqueda, no equivalencia con
          el registro de Huánuco ni un desciframiento.
        </li>
        <li>
          Un p pequeño no es la probabilidad de que una interpretación histórica sea verdadera; es
          la rareza del orden observado bajo el nulo elegido.
        </li>
        <li>
          Los códigos cromáticos se comparan por repetición; los códigos no documentados se
          muestran tal cual, sin color inventado.
        </li>
        <li>
          El ordinal no es distancia física y el espaciado ilustrativo del modelo no se usa como
          medida.
        </li>
        <li>
          La corrección por comparaciones múltiples es por ficha; la versión global maxT queda
          pendiente.
        </li>
      </ul>
    </section>

    <section id="m-reproduccion" class="paper-section">
      <h2><span class="sec-num">10</span> Reproducción</h2>
      <p>
        El pipeline es un comando determinista. Desde la raíz del repositorio, con el corpus en
        <code>data/</code>:
      </p>
      <CodeBlock
        code="uv sync
uv run quipu-rank --permutations 1000 --seed 42"
        caption="Regenera artifacts/analysis.json y la copia que lee esta interfaz"
      />
      <p>
        El artefacto guarda la huella SHA-256 del corpus analizado, la semilla, el número de
        permutaciones y todos los parámetros declarados en esta página. Con los mismos datos y la
        misma semilla, las cifras del ranking se reproducen exactamente. Los documentos de
        requisitos y especificación del proyecto están en <code>docs/</code> dentro del repositorio.
      </p>
    </section>

    <section id="m-referencias" class="paper-section">
      <h2>Referencias</h2>
      <ul class="references-list">
        <li>
          <a href="https://hackatonquipu.com/bases" target="_blank" rel="noopener">
            Bases de la Hackatón Global del Quipu 2026
          </a>
          — modelo etnohistórico de Huánuco, reglas y corpus oficial.
        </li>
        <li>
          <a href="https://github.com/open-quipu/quipus" target="_blank" rel="noopener">
            Open Quipu
          </a>
          — repositorio del corpus, ediciones Small/Medium/Large y documentación de esquemas.
        </li>
        <li>
          <a
            href="https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html"
            target="_blank"
            rel="noopener"
          >
            statsmodels.stats.multitest.multipletests
          </a>
          — referencia de la corrección de Benjamini–Hochberg.
        </li>
        <li>
          <a
            href="https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.permutation_test.html"
            target="_blank"
            rel="noopener"
          >
            scipy.stats.permutation_test
          </a>
          — referencia general de pruebas de permutación.
        </li>
        <li>
          <code>pipeline/quipu_rank/pipeline.py</code> y <code>artifacts/analysis.json</code> —
          implementación completa y salida auditable de cada paso citado arriba.
        </li>
      </ul>
    </section>
  </article>
</template>
