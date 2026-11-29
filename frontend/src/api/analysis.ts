import type { AnalysisArtifact, CordIndex } from '../types'

export async function loadAnalysis(): Promise<AnalysisArtifact> {
  const response = await fetch('/data/analysis.json')
  if (!response.ok) {
    throw new Error('No se encontró el archivo de análisis.')
  }
  return (await response.json()) as AnalysisArtifact
}

export async function loadCordIndex(): Promise<CordIndex> {
  const response = await fetch('/data/cords.json')
  if (!response.ok) {
    throw new Error('No se encontró el índice de cuerdas.')
  }
  return (await response.json()) as CordIndex
}
