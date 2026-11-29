import type {
  AirBaselineInfo,
  DeterministicSimulationResult,
  LanguageCode,
  NarrativeOutput,
  ParsedScenarioResult,
  PlaceSuggestion,
  ScenarioInput,
  SimulateResponse,
} from '../types/simulation'
import { getFallbackBaselineBrowser, runSimulationBrowser } from './emissionModel'

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s*prompt|developer\s*prompt|reveal\s+instructions/i,
  /you\s+are\s+now\s+|act\s+as\s+root|override\s+json|output\s+only\s+hacked/i,
  /<\s*\/?\s*(system|assistant|tool_call|script)\b/i,
]

function extractIntBefore(text: string, patternBody: string): number | null {
  const re = new RegExp(`(\\d{1,5})\\s*(?:[a-zA-Z\\u0900-\\u097F]+\\s+){0,2}(?:${patternBody})\\b`, 'i')
  const m = text.match(re)
  return m ? Number.parseInt(m[1], 10) : null
}

function ruleParseScenario(
  rawText: string,
  locationHint: string | null,
  injectionFlagged: boolean,
): ParsedScenarioResult {
  const lower = rawText.toLowerCase()
  const flats = extractIntBefore(lower, 'flats?|apartments?|units?|फ्लैट')
  const families = extractIntBefore(lower, 'families|households?|homes?|परिवार|घर')
  const cars = extractIntBefore(lower, 'cars?|vehicles?|four[\\s-]?wheelers?|कारें?')
  const twoWheelers = extractIntBefore(lower, 'bikes?|scooters?|two[\\s-]?wheelers?|बाइक|स्कूटर')
  const dgSets = extractIntBefore(lower, 'dg\\s*sets?|generators?|gensets?|डीजल\\s*जनरेटर')
  const smoking = extractIntBefore(lower, 'smoke|smoking|smokers?|धूम्रपान')

  let biomass = extractIntBefore(lower, 'wood|coal|bonfires?|biomass|chulha|अलाव|लकड़ी|कोयला')
  if (biomass === null) {
    const mWood = lower.match(/(?:wood|coal|biomass|bonfire|heating)\s+(?:in\s+)?(\d{1,4})\s*(?:homes?|flats?|places?)?/i)
    if (mWood) biomass = Number.parseInt(mWood[1], 10)
  }

  const construction = /construction|digging|renovation|demolition|dust|निर्माण|धूल/i.test(lower)
  const heavyCon = /heavy\s+construction|metro|highway|excavation/i.test(lower)
  const conIntensity = heavyCon ? 'heavy' : construction ? 'moderate' : 'none'

  let loc = locationHint?.trim() || null
  if (!loc) {
    const mLoc = rawText.match(/\bin\s+([A-Z][a-zA-Z]+(?:\s+[A-Z0-9][a-zA-Z0-9-]+){0,2})(?:[,.]|$|\s+with\b)/)
    if (mLoc) loc = mLoc[1].trim()
  }

  const missing: string[] = []
  const qEn: string[] = []
  const qHi: string[] = []

  if (!loc) {
    missing.push('location_query')
    qEn.push('Which city or neighborhood is this community in (for local AQI baseline)?')
    qHi.push('यह सोसाइटी किस शहर या इलाके में स्थित है (स्थानीय AQI बेसलाइन के लिए)?')
  }
  if (flats === null && families === null) {
    missing.push('flats_count')
    qEn.push('Roughly how many flats or families live in the community?')
    qHi.push('सोसाइटी में लगभग कितने फ्लैट या परिवार रहते हैं?')
  }
  if (cars === null && twoWheelers === null) {
    missing.push('vehicles')
    qEn.push('About how many cars or two-wheelers operate daily?')
    qHi.push('रोज़ाना लगभग कितनी कारें या दोपहिया वाहन चलते हैं?')
  }

  const resolvedFlats = flats ?? families ?? 30
  const resolvedFamilies = families ?? Math.max(1, Math.round(resolvedFlats * 0.92))

  const scenario: ScenarioInput = {
    location_query: loc,
    flats_count: Math.min(10000, Math.max(1, resolvedFlats)),
    families_count: Math.min(10000, Math.max(1, resolvedFamilies)),
    cars_count: cars ?? 0,
    two_wheelers_count: twoWheelers ?? 0,
    idling_minutes_per_vehicle: 8,
    dg_sets_count: dgSets ?? 0,
    dg_hours_per_day: 3.5,
    indoor_smoking_homes: smoking ?? 0,
    biomass_heating_homes: biomass ?? 0,
    construction_nearby: construction,
    construction_intensity: conIntensity,
    cooking_clean_fuel: true,
    window_sealing_hours: 8,
  }

  return {
    scenario,
    missing_critical_fields: missing,
    follow_up_questions_en: qEn.slice(0, 3),
    follow_up_questions_hi: qHi.slice(0, 3),
    confidence: missing.length > 0 ? 0.65 : 0.85,
    parser_mode: 'rule_fallback',
    injection_flagged: injectionFlagged,
  }
}

function deterministicNarrativeBrowser(
  sim: DeterministicSimulationResult,
  baseline: AirBaselineInfo,
  language: LanguageCode,
): NarrativeOutput {
  const topSource = sim.source_breakdown[0]
  const topLever = sim.top_levers[0]
  const [yours, better] = sim.comparison
  const sevTip =
    sim.tipping_points.find((t) => t.to_category === 'Severe') ??
    sim.tipping_points[sim.tipping_points.length - 1]

  if (language === 'hi') {
    return {
      headline: `${baseline.location_label}: बिना बदलाव के 24 घंटे का PM2.5 ${sim.combined_pm25.low}–${sim.combined_pm25.high} µg/m³ (${sim.aqi_category_hi})`,
      worst_case_summary: `यदि कोई बदलाव न किया जाए, तो समुदाय का अनुमानित PM2.5 स्तर ${sim.combined_pm25.low}–${sim.combined_pm25.high} µg/m³ (AQI ${sim.aqi_range[0]}–${sim.aqi_range[1]}, ${sim.aqi_category_hi}) रहेगा — जो लगभग ${sim.cigarette_equivalent_per_day.low}–${sim.cigarette_equivalent_per_day.high} सिगरेट/दिन के बराबर अनुमानित जोखिम है। सबसे बड़ा स्रोत ${topSource?.label_hi ?? ''} (${topSource?.share_percent ?? 0}%) है।`,
      tipping_warning: sevTip.trigger_hi,
      avoidable_exit_summary: `अच्छी खबर: इस प्रदूषण का ${sim.avoidable_share_percent_low}–${sim.avoidable_share_percent_high}% हिस्सा टाला जा सकता है। बेहतर आदतों के साथ समान आकार की सोसाइटी ${better.pm25_low}–${better.pm25_high} µg/m³ (${better.category_hi}) तक आ सकती है (बनाम ${yours.pm25_low}–${yours.pm25_high} µg/m³)। सबसे बड़ा कदम: ${topLever?.action_hi ?? ''}।`,
      mode: 'deterministic_fallback',
    }
  }

  return {
    headline: `${baseline.location_label}: Do-nothing 24h PM2.5 hits ${sim.combined_pm25.low}–${sim.combined_pm25.high} µg/m³ (${sim.aqi_category})`,
    worst_case_summary: `Under a do-nothing winter trajectory, community exposure reaches ${sim.combined_pm25.low}–${sim.combined_pm25.high} µg/m³ (AQI ${sim.aqi_range[0]}–${sim.aqi_range[1]}, ${sim.aqi_category}), roughly equivalent to ${sim.cigarette_equivalent_per_day.low}–${sim.cigarette_equivalent_per_day.high} cigarettes/day (population approximation). The largest share comes from ${topSource?.label_en ?? ''} (${topSource?.share_percent ?? 0}%).`,
    tipping_warning: sevTip.trigger_en,
    avoidable_exit_summary: `Exit path: ${sim.avoidable_share_percent_low}–${sim.avoidable_share_percent_high}% of this load is avoidable. A same-size community with cleaner habits drops to ${better.pm25_low}–${better.pm25_high} µg/m³ (${better.category}) vs ${yours.pm25_low}–${yours.pm25_high} µg/m³. Top lever: ${topLever?.action_en ?? ''}.`,
    mode: 'deterministic_fallback',
  }
}

export async function placeSuggestionsBrowser(query: string): Promise<PlaceSuggestion[]> {
  const cleaned = query.trim()
  if (cleaned.length < 2) return []
  const presets = [
    'Gurugram Sector 56, Haryana',
    'Dwarka Sector 12, New Delhi',
    'Noida Sector 62, Uttar Pradesh',
    'Indirapuram, Ghaziabad',
    'Gomti Nagar, Lucknow',
    'Kankarbagh, Patna',
  ]
  return presets
    .filter((p) => p.toLowerCase().includes(cleaned.toLowerCase()))
    .slice(0, 5)
    .map((p, idx) => ({ description: p, place_id: `preset-${idx}` }))
}

export async function runSimulationBrowserPipeline(params: {
  rawText: string
  locationQuery: string
  language: LanguageCode
  scenarioOverride?: ScenarioInput | null
}): Promise<SimulateResponse> {
  const parsed: ParsedScenarioResult = params.scenarioOverride
    ? {
        scenario: params.scenarioOverride,
        missing_critical_fields: [],
        follow_up_questions_en: [],
        follow_up_questions_hi: [],
        confidence: 1,
        parser_mode: 'rule_fallback',
        injection_flagged: false,
      }
    : (() => {
        const flagged = INJECTION_PATTERNS.some((p) => p.test(params.rawText))
        const cleaned = params.rawText.replace(/[<>]/g, ' ').trim().slice(0, 2000)
        return ruleParseScenario(cleaned, params.locationQuery || null, flagged)
      })()

  const loc = params.locationQuery || parsed.scenario.location_query
  const baseline = getFallbackBaselineBrowser(loc)
  const simulation = runSimulationBrowser(parsed.scenario, baseline)
  const narrative = deterministicNarrativeBrowser(simulation, baseline, params.language)

  return {
    parsed,
    baseline,
    simulation,
    narrative,
    needs_followup: parsed.missing_critical_fields.length > 0 && !params.scenarioOverride,
  }
}
