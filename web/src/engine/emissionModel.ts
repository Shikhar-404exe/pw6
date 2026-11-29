import rawFactors from '../../../data/emission_factors.json'
import type {
  AirBaselineInfo,
  AvoidableLever,
  ComparisonSnapshot,
  DeterministicSimulationResult,
  ScenarioInput,
  SourceContribution,
  TimelinePoint,
  TippingPoint,
  WorseningScenario,
} from '../types/simulation'

type FactorsConfig = typeof rawFactors
type Band = [number, number, number]

const FACTORS: FactorsConfig = rawFactors
const round1 = (n: number): number => Math.round(n * 10) / 10

/** Map 24h PM2.5 (µg/m³) to India CPCB AQI and bilingual category label. */
export function pm25ToCpcbAqi(
  pm25: number,
  factors: FactorsConfig = FACTORS,
): { aqi: number; category: string; category_hi: string } {
  const clamped = Math.max(0, pm25)
  for (const bp of factors.aqi_breakpoints_pm25_cpcb) {
    if (clamped <= bp.pm25_max) {
      const { pm25_min: pLo, pm25_max: pHi, aqi_min: iLo, aqi_max: iHi } = bp
      if (pHi <= pLo) return { aqi: Math.round(iHi), category: bp.category, category_hi: bp.category_hi }
      const ratio = Math.max(0, (clamped - pLo) / (pHi - pLo))
      return { aqi: Math.round(iLo + ratio * (iHi - iLo)), category: bp.category, category_hi: bp.category_hi }
    }
  }
  const severe = factors.aqi_breakpoints_pm25_cpcb[factors.aqi_breakpoints_pm25_cpcb.length - 1]
  return {
    aqi: Math.round(Math.min(999, 500 + (clamped - 500) * 0.6)),
    category: severe.category,
    category_hi: severe.category_hi,
  }
}

function computeRawBands(scenario: ScenarioInput, baseline: AirBaselineInfo, factors: FactorsConfig) {
  const sourcesCfg = factors.sources
  const expCfg = factors.exposure_weighting
  const scale = Math.max(0.35, Math.min(2.2, 30 / Math.max(scenario.flats_count, 5)))
  const families = Math.max(scenario.families_count, 1)

  const sealBonus = 0.012 * Math.max(0, scenario.window_sealing_hours - 6)
  const infLow = Math.max(0.35, expCfg.ambient_infiltration_ratio_low - sealBonus)
  const infHigh = Math.max(infLow + 0.08, expCfg.ambient_infiltration_ratio_high - sealBonus)
  const infTuple: Band = [infLow, (infLow + infHigh) / 2, infHigh]
  const inW = expCfg.indoor_hours_per_day / 24
  const outW = expCfg.outdoor_hours_per_day / 24

  const scaledOut = (cfg: { low: number; value: number; high: number }, units: number): Band => [
    units * cfg.low * scale,
    units * cfg.value * scale,
    units * cfg.high * scale,
  ]

  const vehUnits = (scenario.cars_count + 0.45 * scenario.two_wheelers_count) * (scenario.idling_minutes_per_vehicle / 8)
  const vehOut = scaledOut(sourcesCfg.vehicles, vehUnits)
  const dgOut = scaledOut(sourcesCfg.dg_sets, scenario.dg_sets_count * (scenario.dg_hours_per_day / 3.5))
  const bioOut = scaledOut(sourcesCfg.biomass_heating, scenario.biomass_heating_homes)

  const conMult = scenario.construction_intensity === 'heavy'
    ? 1.6
    : scenario.construction_intensity === 'moderate' || scenario.construction_nearby
      ? 1
      : 0
  const conOut: Band = [
    conMult * sourcesCfg.construction_dust.low,
    conMult * sourcesCfg.construction_dust.value,
    conMult * sourcesCfg.construction_dust.high,
  ]

  const regOut: Band = [
    baseline.ambient_pm25_low * sourcesCfg.regional_baseline.low,
    baseline.ambient_pm25_mid * sourcesCfg.regional_baseline.value,
    baseline.ambient_pm25_high * sourcesCfg.regional_baseline.high,
  ]

  const smokingPrev = Math.min(1, scenario.indoor_smoking_homes / families)
  const cookExtra: Band = scenario.cooking_clean_fuel ? [0, 0, 0] : [8, 14, 22]
  const smkIn: Band = [
    smokingPrev * sourcesCfg.indoor_smoking.low + cookExtra[0],
    smokingPrev * sourcesCfg.indoor_smoking.value + cookExtra[1],
    smokingPrev * sourcesCfg.indoor_smoking.high + cookExtra[2],
  ]

  const outdoor: Band = [0, 1, 2].map((i) => regOut[i] + vehOut[i] + dgOut[i] + bioOut[i] + conOut[i]) as Band
  const indoor: Band = [0, 1, 2].map((i) => outdoor[i] * infTuple[i] + smkIn[i]) as Band
  const combined: Band = [0, 1, 2].map((i) => inW * indoor[i] + outW * outdoor[i]) as Band
  const outToComb = (b: Band): Band => [0, 1, 2].map((i) => b[i] * (inW * infTuple[i] + outW)) as Band

  return {
    indoor,
    outdoor,
    combined,
    perSourceCombined: {
      vehicles: outToComb(vehOut),
      dg_sets: outToComb(dgOut),
      indoor_smoking: [smkIn[0] * inW, smkIn[1] * inW, smkIn[2] * inW] as Band,
      biomass_heating: outToComb(bioOut),
      construction_dust: outToComb(conOut),
      regional_baseline: outToComb(regOut),
    },
  }
}

function buildSourceBreakdown(
  perSource: Record<keyof FactorsConfig['sources'], Band>,
  sourcesCfg: FactorsConfig['sources'],
) {
  const sourceIds = (Object.keys(perSource) as Array<keyof typeof perSource>).sort(
    (a, b) => perSource[b][1] - perSource[a][1],
  )
  const totalMid = Math.max(sourceIds.reduce((sum, sid) => sum + perSource[sid][1], 0), 1e-6)
  const breakdown: SourceContribution[] = sourceIds.map((sid) => {
    const [sLow, sMid, sHigh] = perSource[sid]
    const meta = sourcesCfg[sid]
    return {
      id: sid,
      label_en: meta.label_en,
      label_hi: meta.label_hi,
      pm25_low: round1(sLow),
      pm25_mid: round1(sMid),
      pm25_high: round1(sHigh),
      share_percent: round1((sMid / totalMid) * 100),
      avoidable_share_of_source_percent: round1(meta.avoidable_fraction * 100),
      citation: meta.citation,
      assumption: meta.assumption,
    }
  })
  if (breakdown.length > 0) {
    const sumShares = breakdown.reduce((acc, item) => acc + item.share_percent, 0)
    breakdown[0].share_percent = round1(breakdown[0].share_percent + (100 - sumShares))
  }
  return { breakdown, sourceIds, totalMid }
}

function computeAvoidableLevers(
  perSource: Record<keyof FactorsConfig['sources'], Band>,
  sourceIds: Array<keyof FactorsConfig['sources']>,
  sourcesCfg: FactorsConfig['sources'],
  combined: Band,
  totalMid: number,
) {
  const candidates: AvoidableLever[] = []
  let avoidLow = 0
  let avoidMid = 0
  let avoidHigh = 0

  for (const sid of sourceIds) {
    const [sLow, sMid, sHigh] = perSource[sid]
    if (sMid <= 0.1) continue
    const meta = sourcesCfg[sid]
    const frac = meta.avoidable_fraction
    avoidLow += sLow * frac
    avoidMid += sMid * frac
    avoidHigh += sHigh * frac
    candidates.push({
      source_id: sid,
      title_en: meta.label_en,
      title_hi: meta.label_hi,
      action_en: meta.lever_en,
      action_hi: meta.lever_hi,
      reduction_pm25_low: round1(sLow * frac),
      reduction_pm25_high: round1(sHigh * frac),
      reduction_percent_of_total: round1(((sMid * frac) / totalMid) * 100),
      assumption: meta.assumption,
    })
  }
  candidates.sort((a, b) => b.reduction_percent_of_total - a.reduction_percent_of_total)

  const [combLow, combMid, combHigh] = combined
  const rawLow = (avoidLow / Math.max(combLow, 1e-6)) * 100
  const rawMid = (avoidMid / Math.max(combMid, 1e-6)) * 100
  const rawHigh = (avoidHigh / Math.max(combHigh, 1e-6)) * 100
  const avoidPctMid = round1(Math.min(90, rawMid))
  const avoidPctLow = round1(Math.min(avoidPctMid, Math.max(0, Math.min(rawLow, rawHigh))))
  const avoidPctHigh = round1(Math.min(92, Math.max(avoidPctMid, rawLow, rawHigh)))
  return { topLevers: candidates.slice(0, 3), avoidPctLow, avoidPctMid, avoidPctHigh }
}

function buildWorseningAndTipping(
  scenario: ScenarioInput,
  baseline: AirBaselineInfo,
  cfg: FactorsConfig,
  combined: Band,
) {
  const [combLow, combMid, combHigh] = combined
  const specs = [
    { id: 'add_cars', title_en: '+10 idling cars at peak morning/evening', title_hi: '+10 आइडलिंग कारें (सुबह/शाम पीक आवर)', scen: { ...scenario, cars_count: scenario.cars_count + 10 } },
    { id: 'add_dg', title_en: '+1 additional DG set (4h winter backup)', title_hi: '+1 अतिरिक्त DG सेट (4 घंटे बैकअप)', scen: { ...scenario, dg_sets_count: scenario.dg_sets_count + 1 } },
    { id: 'add_biomass', title_en: '+3 open wood/coal bonfires at night', title_hi: '+3 रात की खुली लकड़ी/कोयले की आग', scen: { ...scenario, biomass_heating_homes: scenario.biomass_heating_homes + 3 } },
  ]
  const worsening: WorseningScenario[] = specs.map((spec) => {
    const [wLow, wMid, wHigh] = computeRawBands(spec.scen, baseline, cfg).combined
    const wCat = pm25ToCpcbAqi(wMid, cfg)
    return {
      id: spec.id,
      title_en: spec.title_en,
      title_hi: spec.title_hi,
      delta_pm25_low: round1(Math.max(0, wLow - combLow)),
      delta_pm25_high: round1(Math.max(0, wHigh - combHigh)),
      projected_pm25_low: round1(wLow),
      projected_pm25_high: round1(wHigh),
      new_category: wCat.category,
      new_category_hi: wCat.category_hi,
      crosses_severe: wMid > 250,
    }
  })

  const vpGap = round1(Math.max(0, 120 - combMid))
  const sevGap = round1(Math.max(0, 250 - combMid))
  const tippingPoints: TippingPoint[] = [
    {
      from_category: 'Poor',
      to_category: 'Very Poor',
      to_category_hi: 'बहुत खराब',
      threshold_pm25: 120,
      gap_to_threshold_pm25: vpGap,
      already_crossed: combMid > 120,
      trigger_en: combMid > 120
        ? 'Already above 120 µg/m³ Very Poor threshold during winter inversion.'
        : `Only +${vpGap} µg/m³ needed (e.g., 1 extra DG set or 2 bonfires) to push air from Poor into Very Poor.`,
      trigger_hi: combMid > 120
        ? 'सर्दियों के स्मॉग में यह पहले ही 120 µg/m³ (बहुत खराब) सीमा पार कर चुका है।'
        : `खराब से बहुत खराब श्रेणी में जाने के लिए केवल +${vpGap} µg/m³ (जैसे 1 अतिरिक्त DG सेट या 2 अलाव) बाकी हैं।`,
    },
    {
      from_category: 'Very Poor',
      to_category: 'Severe',
      to_category_hi: 'गंभीर',
      threshold_pm25: 250,
      gap_to_threshold_pm25: sevGap,
      already_crossed: combMid > 250,
      trigger_en: combMid > 250
        ? 'Severe (>250 µg/m³) emergency zone breached — outdoor exposure poses acute respiratory stress.'
        : `A +${sevGap} µg/m³ regional smog spike or stagnant weekend inversion tips the community into Severe (>250 µg/m³).`,
      trigger_hi: combMid > 250
        ? 'गंभीर (>250 µg/m³) आपातकालीन स्तर पार हो चुका है — बाहर की हवा में सांस लेना तुरंत जोखिम भरा है।'
        : `+${sevGap} µg/m³ का क्षेत्रीय स्मॉग उछाल समुदाय को गंभीर (>250 µg/m³) स्तर में धकेल देगा।`,
    },
  ]

  return { worsening, tippingPoints }
}

function buildTimelineAndComparison(
  combined: Band,
  topLevers: AvoidableLever[],
  cfg: FactorsConfig,
  cigDivisor: number,
  aqiRange: [number, number],
  catMid: { category: string; category_hi: string },
): { timeline: TimelinePoint[]; comparison: [ComparisonSnapshot, ComparisonSnapshot] } {
  const [combLow, combMid, combHigh] = combined
  const top3RedLow = topLevers.reduce((sum, lv) => sum + lv.reduction_pm25_low, 0)
  const top3RedHigh = topLevers.reduce((sum, lv) => sum + lv.reduction_pm25_high, 0)
  const avoidLow = Math.max(15, combLow - top3RedLow)
  const avoidMid = Math.max(18, combMid - (top3RedLow + top3RedHigh) / 2)
  const avoidHigh = Math.max(avoidLow + 8, combHigh - top3RedHigh)

  const timeline: TimelinePoint[] = []
  let cumCigDo = 0
  let cumCigAvoid = 0
  let severeDaysDo = 0
  let severeDaysBetter = 0

  for (let day = 1; day <= 30; day++) {
    const invWave = 1 + 0.14 * Math.sin(day * 0.45) + 0.004 * day
    const avWave = 1 + 0.09 * Math.sin(day * 0.45)
    const doMid = combMid * invWave
    const avMid = avoidMid * avWave
    if (doMid > 250) severeDaysDo += 1
    if (avMid > 250) severeDaysBetter += 1
    cumCigDo += doMid / cigDivisor
    cumCigAvoid += avMid / cigDivisor
    timeline.push({
      day,
      do_nothing_pm25_low: round1(combLow * invWave),
      do_nothing_pm25_mid: round1(doMid),
      do_nothing_pm25_high: round1(combHigh * invWave),
      avoidable_pm25_low: round1(avoidLow * avWave),
      avoidable_pm25_mid: round1(avMid),
      avoidable_pm25_high: round1(avoidHigh * avWave),
      cumulative_cigarettes_do_nothing: round1(cumCigDo),
      cumulative_cigarettes_avoidable: round1(cumCigAvoid),
    })
  }

  const avAqiLo = pm25ToCpcbAqi(avoidLow, cfg)
  const avAqiMid = pm25ToCpcbAqi(avoidMid, cfg)
  const avAqiHi = pm25ToCpcbAqi(avoidHigh, cfg)

  return {
    timeline,
    comparison: [
      {
        label_en: 'Your Society (Do-Nothing)',
        label_hi: 'आपकी सोसाइटी (बिना बदलाव)',
        pm25_low: round1(combLow),
        pm25_high: round1(combHigh),
        aqi_low: aqiRange[0],
        aqi_high: aqiRange[1],
        category: catMid.category,
        category_hi: catMid.category_hi,
        cigarettes_per_day_low: round1(combLow / cigDivisor),
        cigarettes_per_day_high: round1(combHigh / cigDivisor),
        days_in_severe_out_of_30: severeDaysDo,
      },
      {
        label_en: 'Same Size, Better Habits',
        label_hi: 'समान आकार, बेहतर आदतें',
        pm25_low: round1(avoidLow),
        pm25_high: round1(avoidHigh),
        aqi_low: avAqiLo.aqi,
        aqi_high: avAqiHi.aqi,
        category: avAqiMid.category,
        category_hi: avAqiMid.category_hi,
        cigarettes_per_day_low: round1(avoidLow / cigDivisor),
        cigarettes_per_day_high: round1(avoidHigh / cigDivisor),
        days_in_severe_out_of_30: severeDaysBetter,
      },
    ],
  }
}

/** Execute the full deterministic community PM2.5 pre-mortem simulation. */
export function runSimulationBrowser(
  scenario: ScenarioInput,
  baseline: AirBaselineInfo,
): DeterministicSimulationResult {
  const cfg = FACTORS
  const cigDivisor = cfg.cigarette_equivalence.pm25_ug_m3_per_cigarette
  const raw = computeRawBands(scenario, baseline, cfg)
  const { breakdown, sourceIds, totalMid } = buildSourceBreakdown(raw.perSourceCombined, cfg.sources)
  const { topLevers, avoidPctLow, avoidPctMid, avoidPctHigh } = computeAvoidableLevers(
    raw.perSourceCombined,
    sourceIds,
    cfg.sources,
    raw.combined,
    totalMid,
  )

  const aqiLo = pm25ToCpcbAqi(raw.combined[0], cfg)
  const aqiMid = pm25ToCpcbAqi(raw.combined[1], cfg)
  const aqiHi = pm25ToCpcbAqi(raw.combined[2], cfg)
  const { worsening, tippingPoints } = buildWorseningAndTipping(scenario, baseline, cfg, raw.combined)
  const { timeline, comparison } = buildTimelineAndComparison(
    raw.combined,
    topLevers,
    cfg,
    cigDivisor,
    [aqiLo.aqi, aqiHi.aqi],
    aqiMid,
  )

  return {
    indoor_pm25: { low: round1(raw.indoor[0]), mid: round1(raw.indoor[1]), high: round1(raw.indoor[2]), unit: 'µg/m³' },
    outdoor_pm25: { low: round1(raw.outdoor[0]), mid: round1(raw.outdoor[1]), high: round1(raw.outdoor[2]), unit: 'µg/m³' },
    combined_pm25: { low: round1(raw.combined[0]), mid: round1(raw.combined[1]), high: round1(raw.combined[2]), unit: 'µg/m³' },
    aqi_range: [aqiLo.aqi, aqiHi.aqi],
    aqi_category: aqiMid.category,
    aqi_category_hi: aqiMid.category_hi,
    cigarette_equivalent_per_day: {
      low: round1(raw.combined[0] / cigDivisor),
      mid: round1(raw.combined[1] / cigDivisor),
      high: round1(raw.combined[2] / cigDivisor),
      unit: 'cigarettes/day (approx.)',
    },
    cigarette_note: cfg.cigarette_equivalence.label,
    source_breakdown: breakdown,
    worsening_scenarios: worsening,
    tipping_points: tippingPoints,
    timeline_30d: timeline,
    avoidable_share_percent_low: avoidPctLow,
    avoidable_share_percent_high: avoidPctHigh,
    avoidable_share_percent_mid: avoidPctMid,
    top_levers: topLevers,
    comparison,
    has_assumptions: breakdown.some((item) => item.assumption) || baseline.source_mode === 'regional_fallback',
    disclaimer_en:
      'Estimates only — community-level PM2.5 simulation using documented dispersion assumptions and ~22 µg/m³ ≈ 1 cigarette approximation. Not medical advice.',
    disclaimer_hi:
      'केवल अनुमान — ये समुदाय-स्तरीय PM2.5 सिमुलेशन और ~22 µg/m³ ≈ 1 सिगरेट का अनुमान हैं। यह चिकित्सकीय सलाह नहीं है।',
  }
}

/** Return the honest regional winter baseline when live Google Air Quality data is absent. */
export function getFallbackBaselineBrowser(locationQuery?: string | null): AirBaselineInfo {
  const fb = FACTORS.fallback_regional_baseline
  const label = locationQuery?.trim() || 'North India Urban Winter (Fallback)'
  return {
    location_label: label,
    latitude: null,
    longitude: null,
    ambient_pm25_low: fb.low,
    ambient_pm25_mid: fb.value,
    ambient_pm25_high: fb.high,
    live_aqi: null,
    source_mode: 'regional_fallback',
    note_en: `Using illustrative North Indian winter baseline (${fb.low}–${fb.high} µg/m³).`,
    note_hi: `उत्तर भारत की सर्दियों का अनुमानित बेसलाइन (${fb.low}–${fb.high} µg/m³) उपयोग किया गया है।`,
  }
}
