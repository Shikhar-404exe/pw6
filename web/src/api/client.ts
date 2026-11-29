import {
  placeSuggestionsBrowser,
  runSimulationBrowserPipeline,
} from '../engine/browserServices'
import type {
  HealthStatus,
  LanguageCode,
  PlaceSuggestion,
  ScenarioInput,
  SimulateResponse,
} from '../types/simulation'

let backendAvailableCache: boolean | null = null

async function isJsonBackendAvailable(): Promise<boolean> {
  if (backendAvailableCache !== null) return backendAvailableCache
  try {
    const res = await fetch('/api/health')
    const ct = res.headers.get('content-type') || ''
    backendAvailableCache = res.ok && ct.includes('application/json')
    return backendAvailableCache
  } catch {
    backendAvailableCache = false
    return false
  }
}

export async function fetchHealth(): Promise<HealthStatus> {
  if (await isJsonBackendAvailable()) {
    const res = await fetch('/api/health')
    if (res.ok) return res.json() as Promise<HealthStatus>
  }
  return {
    status: 'nominal',
    service: 'worst-case-air-demo',
    gemini_configured: false,
    maps_air_configured: false,
    firestore_enabled: false,
    models: {
      parser: 'gemini-2.5-flash',
      narrator: 'gemini-2.5-pro',
    },
  }
}

export async function fetchPlaceSuggestions(query: string): Promise<PlaceSuggestion[]> {
  if (query.trim().length < 2) return []
  if (await isJsonBackendAvailable()) {
    try {
      const res = await fetch(`/api/places/autocomplete?q=${encodeURIComponent(query)}`)
      const ct = res.headers.get('content-type') || ''
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as { suggestions?: PlaceSuggestion[] }
        return data.suggestions ?? []
      }
    } catch {
      // Fall back cleanly to static suggestions
    }
  }
  return placeSuggestionsBrowser(query)
}

export async function runSimulationApi(params: {
  rawText: string
  locationQuery: string
  language: LanguageCode
  scenarioOverride?: ScenarioInput | null
}): Promise<SimulateResponse> {
  if (await isJsonBackendAvailable()) {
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
    const ct = res.headers.get('content-type') || ''
    if (res.ok && ct.includes('application/json')) {
      return res.json() as Promise<SimulateResponse>
    }
    if (ct.includes('application/json')) {
      const errBody = await res.json().catch(() => ({}))
      const msg = (errBody as { detail?: string }).detail ?? `Simulation failed (${res.status})`
      throw new Error(msg)
    }
  }

  return runSimulationBrowserPipeline(params)
}
