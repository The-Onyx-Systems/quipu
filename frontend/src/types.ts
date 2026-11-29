export interface ScoreComponents {
  score_num: number
  score_pos: number
  score_color: number
  score_structure: number
  coverage: number
}

export interface Candidate {
  rank?: number
  quipu_id: string
  alias: string | null
  eligible: boolean
  primary_cord_count: number
  coverage: number
  structural_score: number | null
  sub_score: ScoreComponents | null
  p_empirical: number | null
  p_adjusted: number | null
  effect_size: number | null
  robustness: number | null
  ranking_score: number | null
  pattern: string | null
  explanation: string[]
  matched_segment: {
    start_order: number
    end_order: number
    cord_ids: string[]
    group_totals: (number | null)[]
    group_coverage: number[]
  } | null
  null_summary: { mean: number; sd: number; permutations: number } | null
}

export interface Cord {
  cord_id: string
  recorded_order: number | null
  record_index: number
  total_value: number | null
  color_pattern: string | null
  value_status: string
  color_status: string
  subsidiary_count: number
}

export interface AnalysisArtifact {
  schema_version: string
  dataset_version: string
  run_id: string
  generated_at: string
  algorithm_version: string
  summary: {
    quipu_count: number
    cord_count: number
    primary_cord_count: number
    value_coverage: number
    color_coverage: number
    parent_child_links: number
  }
  parameters: {
    permutations: number
    random_seed: number
    null_model: string
    permutation_unit: string
    min_value_coverage: number
    multiple_testing: string
    score_weights: Record<string, number>
    ranking_weights: Record<string, number>
  }
  huanuco_reference: {
    reference_id: string
    blocks: Record<
      string,
      { groups: number[][]; expected_group_totals: number[]; expected_total: number }
    >
    notes: string[]
  }
  ranking: Candidate[]
  candidates: Candidate[]
  details: Record<string, { quipu_id: string; alias: string | null; cords: Cord[] }>
  validation: Record<
    string,
    { observed_score: number; null_distribution: number[]; permutations: number }
  >
}
