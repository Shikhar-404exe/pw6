export type LanguageCode = 'en' | 'hi'

export interface ScenarioInput {
  location_query: string | null
  flats_count: number
  families_count: number
  cars_count: number
  two_wheelers_count: number
  idling_minutes_per_vehicle: number
  dg_sets_count: number
  dg_hours_per_day: number
  indoor_smoking_homes: number
  biomass_heating_homes: number
  construction_nearby: boolean
  construction_intensity: 'none' | 'moderate' | 'heavy'
  cooking_clean_fuel: boolean
  window_sealing_hours: number
}

export interface ParsedScenarioResult {
  scenario: ScenarioInput
  missing_critical_fields: string[]
  follow_up_questions_en: string[]
  follow_up_questions_hi: string[]
  confidence: number
  parser_mode: 'gemini' | 'rule_fallback'
  injection_flagged: boolean
}

export interface RangeMetric {
  low: number
  mid: number
  high: number
  unit: string
}

export interface SourceContribution {
  id: string
  label_en: string
  label_hi: string
  pm25_low: number
  pm25_mid: number
  pm25_high: number
  share_percent: number
  avoidable_share_of_source_percent: number
  citation: string
  assumption: boolean
}

export interface WorseningScenario {
  id: string
  title_en: string
  title_hi: string
  delta_pm25_low: number
  delta_pm25_high: number
  projected_pm25_low: number
  projected_pm25_high: number
  new_category: string
  new_category_hi: string
  crosses_severe: boolean
}

export interface TippingPoint {
  from_category: string
  to_category: string
  to_category_hi: string
  threshold_pm25: number
  gap_to_threshold_pm25: number
  already_crossed: boolean
  trigger_en: string
  trigger_hi: string
}

export interface TimelinePoint {
  day: number
  do_nothing_pm25_low: number
  do_nothing_pm25_mid: number
  do_nothing_pm25_high: number
  avoidable_pm25_low: number
  avoidable_pm25_mid: number
  avoidable_pm25_high: number
  cumulative_cigarettes_do_nothing: number
  cumulative_cigarettes_avoidable: number
}

export interface AvoidableLever {
  source_id: string
  title_en: string
  title_hi: string
  action_en: string
  action_hi: string
  reduction_pm25_low: number
  reduction_pm25_high: number
  reduction_percent_of_total: number
  assumption: boolean
}

export interface ComparisonSnapshot {
  label_en: string
  label_hi: string
  pm25_low: number
  pm25_high: number
  aqi_low: number
  aqi_high: number
  category: string
  category_hi: string
  cigarettes_per_day_low: number
  cigarettes_per_day_high: number
  days_in_severe_out_of_30: number
}

export interface AirBaselineInfo {
  location_label: string
  latitude: number | null
  longitude: number | null
  ambient_pm25_low: number
  ambient_pm25_mid: number
  ambient_pm25_high: number
  live_aqi: number | null
  source_mode: 'google_air_quality' | 'regional_fallback'
  note_en: string
  note_hi: string
}

export interface DeterministicSimulationResult {
  indoor_pm25: RangeMetric
  outdoor_pm25: RangeMetric
  combined_pm25: RangeMetric
  aqi_range: [number, number]
  aqi_category: string
  aqi_category_hi: string
  cigarette_equivalent_per_day: RangeMetric
  cigarette_note: string
  source_breakdown: SourceContribution[]
  worsening_scenarios: WorseningScenario[]
  tipping_points: TippingPoint[]
  timeline_30d: TimelinePoint[]
  avoidable_share_percent_low: number
  avoidable_share_percent_high: number
  avoidable_share_percent_mid: number
  top_levers: AvoidableLever[]
  comparison: [ComparisonSnapshot, ComparisonSnapshot]
  has_assumptions: boolean
  disclaimer_en: string
  disclaimer_hi: string
}

export interface NarrativeOutput {
  headline: string
  worst_case_summary: string
  avoidable_exit_summary: string
  tipping_warning: string
  mode: 'gemini' | 'deterministic_fallback'
}

export interface SimulateResponse {
  parsed: ParsedScenarioResult
  baseline: AirBaselineInfo
  simulation: DeterministicSimulationResult
  narrative: NarrativeOutput
  needs_followup: boolean
}

export interface HealthStatus {
  status: string
  service: string
  gemini_configured: boolean
  maps_air_configured: boolean
  firestore_enabled: boolean
  models: {
    parser: string
    narrator: string
  }
}

export interface PlaceSuggestion {
  description: string
  place_id: string
}
