import type { AnalysisArtifact } from '../types'

export async function loadAnalysis(): Promise<AnalysisArtifact> {
  const response = await fetch('/data/analysis.json')
  if (!response.ok) {
    throw new Error('No se encontró el archivo de análisis.')
  }
  return (await response.json()) as AnalysisArtifact
}
