import type {
  HealthStatus,
  LanguageCode,
  PlaceSuggestion,
  ScenarioInput,
  SimulateResponse,
} from '../types/simulation'

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health')
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`)
  }
  return res.json() as Promise<HealthStatus>
}

export async function fetchPlaceSuggestions(query: string): Promise<PlaceSuggestion[]> {
  if (query.trim().length < 2) return []
  const res = await fetch(`/api/places/autocomplete?q=${encodeURIComponent(query)}`)
  if (!res.ok) return []
  const data = (await res.json()) as { suggestions?: PlaceSuggestion[] }
  return data.suggestions ?? []
}

export async function runSimulationApi(params: {
  rawText: string
  locationQuery: string
  language: LanguageCode
  scenarioOverride?: ScenarioInput | null
}): Promise<SimulateResponse> {
  const res = await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      raw_text: params.rawText,
      location_query: params.locationQuery || null,
      language: params.language,
      scenario_override: params.scenarioOverride ?? null,
    }),
  })
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg = (errBody as { detail?: string }).detail ?? `Simulation failed (${res.status})`
    throw new Error(msg)
  }
  return res.json() as Promise<SimulateResponse>
}
