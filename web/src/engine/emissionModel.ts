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

const FACTORS: FactorsConfig = rawFactors

const round1 = (n: number): number => Math.round(n * 10) / 10

export function pm25ToCpcbAqi(
  pm25: number,
  factors: FactorsConfig = FACTORS,
): { aqi: number; category: string; category_hi: string } {
  const clamped = Math.max(0, pm25)
  for (const bp of factors.aqi_breakpoints_pm25_cpcb) {
    if (clamped <= bp.pm25_max) {
      const pLo = bp.pm25_min
      const pHi = bp.pm25_max
      const iLo = bp.aqi_min
      const iHi = bp.aqi_max
      if (pHi <= pLo) {
        return { aqi: Math.round(iHi), category: bp.category, category_hi: bp.category_hi }
      }
      const ratio = Math.max(0, (clamped - pLo) / (pHi - pLo))
      return {
        aqi: Math.round(iLo + ratio * (iHi - iLo)),
        category: bp.category,
        category_hi: bp.category_hi,
      }
    }
  }
  const severe = factors.aqi_breakpoints_pm25_cpcb[factors.aqi_breakpoints_pm25_cpcb.length - 1]
  return {
    aqi: Math.round(Math.min(999, 500 + (clamped - 500) * 0.6)),
    category: severe.category,
    category_hi: severe.category_hi,
  }
}

function communityScaleFactor(flatsCount: number): number {
  return Math.max(0.35, Math.min(2.2, 30 / Math.max(flatsCount, 5)))
}

type Band = [number, number, number]

function computeRawBands(
  scenario: ScenarioInput,
  baseline: AirBaselineInfo,
  factors: FactorsConfig,
) {
  const sourcesCfg = factors.sources
  const expCfg = factors.exposure_weighting

  const scale = communityScaleFactor(scenario.flats_count)
  const families = Math.max(scenario.families_count, 1)

  const sealBonus = 0.012 * Math.max(0, scenario.window_sealing_hours - 6)
  const infLow = Math.max(0.35, expCfg.ambient_infiltration_ratio_low - sealBonus)
  const infHigh = Math.max(infLow + 0.08, expCfg.ambient_infiltration_ratio_high - sealBonus)
  const infMid = (infLow + infHigh) / 2

  const inW = expCfg.indoor_hours_per_day / 24
  const outW = expCfg.outdoor_hours_per_day / 24

  const vehUnits =
    (scenario.cars_count + 0.45 * scenario.two_wheelers_count) *
    (scenario.idling_minutes_per_vehicle / 8)
  const vehOut: Band = [
    vehUnits * sourcesCfg.vehicles.low * scale,
    vehUnits * sourcesCfg.vehicles.value * scale,
    vehUnits * sourcesCfg.vehicles.high * scale,
  ]

  const dgUnits = scenario.dg_sets_count * (scenario.dg_hours_per_day / 3.5)
  const dgOut: Band = [
    dgUnits * sourcesCfg.dg_sets.low * scale,
    dgUnits * sourcesCfg.dg_sets.value * scale,
    dgUnits * sourcesCfg.dg_sets.high * scale,
  ]

  const bioOut: Band = [
    scenario.biomass_heating_homes * sourcesCfg.biomass_heating.low * scale,
    scenario.biomass_heating_homes * sourcesCfg.biomass_heating.value * scale,
    scenario.biomass_heating_homes * sourcesCfg.biomass_heating.high * scale,
  ]

  let conMult = 0
  if (
    scenario.construction_intensity === 'moderate' ||
    (scenario.construction_nearby && scenario.construction_intensity === 'none')
  ) {
    conMult = 1
  } else if (scenario.construction_intensity === 'heavy') {
    conMult = 1.6
  }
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

  const outdoorLow = regOut[0] + vehOut[0] + dgOut[0] + bioOut[0] + conOut[0]
  const outdoorMid = regOut[1] + vehOut[1] + dgOut[1] + bioOut[1] + conOut[1]
  const outdoorHigh = regOut[2] + vehOut[2] + dgOut[2] + bioOut[2] + conOut[2]

  const indoorLow = outdoorLow * infLow + smkIn[0]
  const indoorMid = outdoorMid * infMid + smkIn[1]
  const indoorHigh = outdoorHigh * infHigh + smkIn[2]

  const combinedLow = inW * indoorLow + outW * outdoorLow
  const combinedMid = inW * indoorMid + outW * outdoorMid
  const combinedHigh = inW * indoorHigh + outW * outdoorHigh

  const outToComb = (b: Band): Band => [
    b[0] * (inW * infLow + outW),
    b[1] * (inW * infMid + outW),
    b[2] * (inW * infHigh + outW),
  ]

  const perSourceCombined: Record<keyof FactorsConfig['sources'], Band> = {
    vehicles: outToComb(vehOut),
    dg_sets: outToComb(dgOut),
    indoor_smoking: [smkIn[0] * inW, smkIn[1] * inW, smkIn[2] * inW],
    biomass_heating: outToComb(bioOut),
    construction_dust: outToComb(conOut),
    regional_baseline: outToComb(regOut),
  }

  return {
    indoor: [indoorLow, indoorMid, indoorHigh] as Band,
    outdoor: [outdoorLow, outdoorMid, outdoorHigh] as Band,
    combined: [combinedLow, combinedMid, combinedHigh] as Band,
    perSourceCombined,
  }
}

export function runSimulationBrowser(
  scenario: ScenarioInput,
  baseline: AirBaselineInfo,
): DeterministicSimulationResult {
  const cfg = FACTORS
  const sourcesCfg = cfg.sources
  const cigDivisor = cfg.cigarette_equivalence.pm25_ug_m3_per_cigarette

  const raw = computeRawBands(scenario, baseline, cfg)
  const [inLow, inMid, inHigh] = raw.indoor
  const [outLow, outMid, outHigh] = raw.outdoor
  const [combLow, combMid, combHigh] = raw.combined
  const perSource = raw.perSourceCombined

  const sourceIds = (Object.keys(perSource) as Array<keyof typeof perSource>).sort(
    (a, b) => perSource[b][1] - perSource[a][1],
  )
  const totalMid = Math.max(
    sourceIds.reduce((sum, sid) => sum + perSource[sid][1], 0),
    1e-6,
  )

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

  const aqiLo = pm25ToCpcbAqi(combLow, cfg)
  const aqiMid = pm25ToCpcbAqi(combMid, cfg)
  const aqiHi = pm25ToCpcbAqi(combHigh, cfg)

  const cigLow = round1(combLow / cigDivisor)
  const cigMid = round1(combMid / cigDivisor)
  const cigHigh = round1(combHigh / cigDivisor)

  const leverCandidates: AvoidableLever[] = []
  let totalAvoidLow = 0
  let totalAvoidMid = 0
  let totalAvoidHigh = 0

  for (const sid of sourceIds) {
    const [sLow, sMid, sHigh] = perSource[sid]
    if (sMid <= 0.1) continue
    const meta = sourcesCfg[sid]
    const frac = meta.avoidable_fraction
    const redLow = sLow * frac
    const redMid = sMid * frac
    const redHigh = sHigh * frac
    totalAvoidLow += redLow
    totalAvoidMid += redMid
    totalAvoidHigh += redHigh
    leverCandidates.push({
      source_id: sid,
      title_en: meta.label_en,
      title_hi: meta.label_hi,
      action_en: meta.lever_en,
      action_hi: meta.lever_hi,
      reduction_pm25_low: round1(redLow),
      reduction_pm25_high: round1(redHigh),
      reduction_percent_of_total: round1((redMid / totalMid) * 100),
      assumption: meta.assumption,
    })
  }

  leverCandidates.sort((a, b) => b.reduction_percent_of_total - a.reduction_percent_of_total)
  const topLevers = leverCandidates.slice(0, 3)

  const rawPctLow = (totalAvoidLow / Math.max(combLow, 1e-6)) * 100
  const rawPctMid = (totalAvoidMid / Math.max(combMid, 1e-6)) * 100
  const rawPctHigh = (totalAvoidHigh / Math.max(combHigh, 1e-6)) * 100
  const avoidPctMid = round1(Math.min(90, rawPctMid))
  const avoidPctLow = round1(Math.min(avoidPctMid, Math.max(0, Math.min(rawPctLow, rawPctHigh))))
  const avoidPctHigh = round1(Math.min(92, Math.max(avoidPctMid, rawPctLow, rawPctHigh)))

  const worseningSpecs: Array<{
    id: string
    title_en: string
    title_hi: string
    scen: ScenarioInput
  }> = [
    {
      id: 'add_cars',
      title_en: '+10 idling cars at peak morning/evening',
      title_hi: '+10 आइडलिंग कारें (सुबह/शाम पीक आवर)',
      scen: { ...scenario, cars_count: scenario.cars_count + 10 },
    },
    {
      id: 'add_dg',
      title_en: '+1 additional DG set (4h winter backup)',
      title_hi: '+1 अतिरिक्त DG सेट (4 घंटे बैकअप)',
      scen: { ...scenario, dg_sets_count: scenario.dg_sets_count + 1 },
    },
    {
      id: 'add_biomass',
      title_en: '+3 open wood/coal bonfires at night',
      title_hi: '+3 रात की खुली लकड़ी/कोयले की आग',
      scen: { ...scenario, biomass_heating_homes: scenario.biomass_heating_homes + 3 },
    },
  ]

  const worsening: WorseningScenario[] = worseningSpecs.map((spec) => {
    const wRaw = computeRawBands(spec.scen, baseline, cfg)
    const [wLow, wMid, wHigh] = wRaw.combined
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

  const vpThreshold = 120
  const sevThreshold = 250
  const tippingPoints: TippingPoint[] = [
    {
      from_category: 'Poor',
      to_category: 'Very Poor',
      to_category_hi: 'बहुत खराब',
      threshold_pm25: vpThreshold,
      gap_to_threshold_pm25: round1(Math.max(0, vpThreshold - combMid)),
      already_crossed: combMid > vpThreshold,
      trigger_en:
        combMid > vpThreshold
          ? 'Already above 120 µg/m³ Very Poor threshold during winter inversion.'
          : `Only +${round1(vpThreshold - combMid)} µg/m³ needed (e.g., 1 extra DG set or 2 bonfires) to push air from Poor into Very Poor.`,
      trigger_hi:
        combMid > vpThreshold
          ? 'सर्दियों के स्मॉग में यह पहले ही 120 µg/m³ (बहुत खराब) सीमा पार कर चुका है।'
          : `खराब से बहुत खराब श्रेणी में जाने के लिए केवल +${round1(vpThreshold - combMid)} µg/m³ (जैसे 1 अतिरिक्त DG सेट या 2 अलाव) बाकी हैं।`,
    },
    {
      from_category: 'Very Poor',
      to_category: 'Severe',
      to_category_hi: 'गंभीर',
      threshold_pm25: sevThreshold,
      gap_to_threshold_pm25: round1(Math.max(0, sevThreshold - combMid)),
      already_crossed: combMid > sevThreshold,
      trigger_en:
        combMid > sevThreshold
          ? 'Severe (>250 µg/m³) emergency zone breached — outdoor exposure poses acute respiratory stress.'
          : `A +${round1(sevThreshold - combMid)} µg/m³ regional smog spike or stagnant weekend inversion tips the community into Severe (>250 µg/m³).`,
      trigger_hi:
        combMid > sevThreshold
          ? 'गंभीर (>250 µg/m³) आपातकालीन स्तर पार हो चुका है — बाहर की हवा में सांस लेना तुरंत जोखिम भरा है।'
          : `+${round1(sevThreshold - combMid)} µg/m³ का क्षेत्रीय स्मॉग उछाल समुदाय को गंभीर (>250 µg/m³) स्तर में धकेल देगा।`,
    },
  ]

  const top3RedLow = topLevers.reduce((sum, lv) => sum + lv.reduction_pm25_low, 0)
  const top3RedHigh = topLevers.reduce((sum, lv) => sum + lv.reduction_pm25_high, 0)
  const top3RedMid = (top3RedLow + top3RedHigh) / 2

  const avoidCombLow = Math.max(15, combLow - top3RedLow)
  const avoidCombMid = Math.max(18, combMid - top3RedMid)
  const avoidCombHigh = Math.max(avoidCombLow + 8, combHigh - top3RedHigh)

  const timeline: TimelinePoint[] = []
  let cumCigDo = 0
  let cumCigAvoid = 0
  let severeDaysDo = 0
  let severeDaysBetter = 0

  for (let day = 1; day <= 30; day++) {
    const inversionWave = 1 + 0.14 * Math.sin(day * 0.45) + 0.004 * day
    const doLow = combLow * inversionWave
    const doMid = combMid * inversionWave
    const doHigh = combHigh * inversionWave

    const avWave = 1 + 0.09 * Math.sin(day * 0.45)
    const avLow = avoidCombLow * avWave
    const avMid = avoidCombMid * avWave
    const avHigh = avoidCombHigh * avWave

    if (doMid > 250) severeDaysDo += 1
    if (avMid > 250) severeDaysBetter += 1

    cumCigDo += doMid / cigDivisor
    cumCigAvoid += avMid / cigDivisor

    timeline.push({
      day,
      do_nothing_pm25_low: round1(doLow),
      do_nothing_pm25_mid: round1(doMid),
      do_nothing_pm25_high: round1(doHigh),
      avoidable_pm25_low: round1(avLow),
      avoidable_pm25_mid: round1(avMid),
      avoidable_pm25_high: round1(avHigh),
      cumulative_cigarettes_do_nothing: round1(cumCigDo),
      cumulative_cigarettes_avoidable: round1(cumCigAvoid),
    })
  }

  const avAqiLo = pm25ToCpcbAqi(avoidCombLow, cfg)
  const avAqiMid = pm25ToCpcbAqi(avoidCombMid, cfg)
  const avAqiHi = pm25ToCpcbAqi(avoidCombHigh, cfg)

  const yourSnapshot: ComparisonSnapshot = {
    label_en: 'Your Society (Do-Nothing)',
    label_hi: 'आपकी सोसाइटी (बिना बदलाव)',
    pm25_low: round1(combLow),
    pm25_high: round1(combHigh),
    aqi_low: aqiLo.aqi,
    aqi_high: aqiHi.aqi,
    category: aqiMid.category,
    category_hi: aqiMid.category_hi,
    cigarettes_per_day_low: cigLow,
    cigarettes_per_day_high: cigHigh,
    days_in_severe_out_of_30: severeDaysDo,
  }

  const betterSnapshot: ComparisonSnapshot = {
    label_en: 'Same Size, Better Habits',
    label_hi: 'समान आकार, बेहतर आदतें',
    pm25_low: round1(avoidCombLow),
    pm25_high: round1(avoidCombHigh),
    aqi_low: avAqiLo.aqi,
    aqi_high: avAqiHi.aqi,
    category: avAqiMid.category,
    category_hi: avAqiMid.category_hi,
    cigarettes_per_day_low: round1(avoidCombLow / cigDivisor),
    cigarettes_per_day_high: round1(avoidCombHigh / cigDivisor),
    days_in_severe_out_of_30: severeDaysBetter,
  }

  const hasAssumptions =
    breakdown.some((item) => item.assumption) || baseline.source_mode === 'regional_fallback'

  return {
    indoor_pm25: { low: round1(inLow), mid: round1(inMid), high: round1(inHigh), unit: 'µg/m³' },
    outdoor_pm25: { low: round1(outLow), mid: round1(outMid), high: round1(outHigh), unit: 'µg/m³' },
    combined_pm25: {
      low: round1(combLow),
      mid: round1(combMid),
      high: round1(combHigh),
      unit: 'µg/m³',
    },
    aqi_range: [aqiLo.aqi, aqiHi.aqi],
    aqi_category: aqiMid.category,
    aqi_category_hi: aqiMid.category_hi,
    cigarette_equivalent_per_day: {
      low: cigLow,
      mid: cigMid,
      high: cigHigh,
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
    comparison: [yourSnapshot, betterSnapshot],
    has_assumptions: hasAssumptions,
    disclaimer_en:
      'Estimates only — community-level PM2.5 simulation using documented dispersion assumptions and ~22 µg/m³ ≈ 1 cigarette approximation. Not medical advice.',
    disclaimer_hi:
      'केवल अनुमान — ये समुदाय-स्तरीय PM2.5 सिमुलेशन और ~22 µg/m³ ≈ 1 सिगरेट का अनुमान हैं। यह चिकित्सकीय सलाह नहीं है।',
  }
}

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
    note_en: `Using illustrative North Indian winter baseline (${fb.low}–${fb.high} µg/m³). Add optional Google Maps/Air Quality API key for live local readings.`,
    note_hi: `उत्तर भारत की सर्दियों का अनुमानित बेसलाइन (${fb.low}–${fb.high} µg/m³) उपयोग किया गया है। लाइव डेटा के लिए Google Maps/Air Quality कुंजी जोड़ें।`,
  }
}
