"""Deterministic urban community PM2.5 pre-mortem emission model.

All quantitative outputs (PM2.5 ranges, source shares, cigarette-equivalents,
AQI categories, tipping points, 30-day timelines, and avoidable lever deltas)
are computed exclusively in Python from /data/emission_factors.json.
"""

from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.config import DATA_DIR
from app.schemas import (
    AirBaselineInfo,
    AvoidableLever,
    ComparisonSnapshot,
    DeterministicSimulationResult,
    RangeMetric,
    ScenarioInput,
    SourceContribution,
    TimelinePoint,
    TippingPoint,
    WorseningScenario,
)

Band = tuple[float, float, float]


@lru_cache(maxsize=1)
def load_emission_factors(path: Path | None = None) -> dict[str, Any]:
    """Load and cache emission factors JSON."""
    target = path or (DATA_DIR / "emission_factors.json")
    with target.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def pm25_to_cpcb_aqi(pm25: float, factors: dict[str, Any]) -> tuple[int, str, str]:
    """Map 24h PM2.5 (µg/m³) to India CPCB AQI integer and category (EN/HI)."""
    clamped = max(0.0, pm25)
    breakpoints = factors["aqi_breakpoints_pm25_cpcb"]
    for bp in breakpoints:
        if clamped <= bp["pm25_max"]:
            p_lo, p_hi = float(bp["pm25_min"]), float(bp["pm25_max"])
            i_lo, i_hi = float(bp["aqi_min"]), float(bp["aqi_max"])
            if p_hi <= p_lo:
                return int(round(i_hi)), bp["category"], bp["category_hi"]
            ratio = max(0.0, (clamped - p_lo) / (p_hi - p_lo))
            return int(round(i_lo + ratio * (i_hi - i_lo))), bp["category"], bp["category_hi"]

    severe = breakpoints[-1]
    extra = int(round(min(999, 500 + (clamped - 500.0) * 0.6)))
    return extra, severe["category"], severe["category_hi"]


def _community_scale_factor(flats_count: int) -> float:
    """Normalize local courtyard dispersion relative to a 30-flat society."""
    return max(0.35, min(2.2, 30.0 / max(flats_count, 5)))


def _compute_raw_bands(
    scenario: ScenarioInput,
    baseline: AirBaselineInfo,
    factors: dict[str, Any],
) -> dict[str, Any]:
    """Compute low/mid/high µg/m³ bands for indoor, outdoor, combined, and per-source."""
    sources_cfg = factors["sources"]
    exp_cfg = factors["exposure_weighting"]
    scale = _community_scale_factor(scenario.flats_count)
    families = max(scenario.families_count, 1)

    seal_bonus = 0.012 * max(0.0, scenario.window_sealing_hours - 6.0)
    inf_low = max(0.35, float(exp_cfg["ambient_infiltration_ratio_low"]) - seal_bonus)
    inf_high = max(inf_low + 0.08, float(exp_cfg["ambient_infiltration_ratio_high"]) - seal_bonus)
    inf_mid = (inf_low + inf_high) / 2.0
    in_w = float(exp_cfg["indoor_hours_per_day"]) / 24.0
    out_w = float(exp_cfg["outdoor_hours_per_day"]) / 24.0

    def scaled_outdoor(cfg_key: str, units: float) -> Band:
        c = sources_cfg[cfg_key]
        return (units * float(c["low"]) * scale, units * float(c["value"]) * scale, units * float(c["high"]) * scale)

    veh_units = (scenario.cars_count + 0.45 * scenario.two_wheelers_count) * (scenario.idling_minutes_per_vehicle / 8.0)
    veh_out = scaled_outdoor("vehicles", veh_units)
    dg_out = scaled_outdoor("dg_sets", scenario.dg_sets_count * (scenario.dg_hours_per_day / 3.5))
    bio_out = scaled_outdoor("biomass_heating", float(scenario.biomass_heating_homes))

    con_mult = 1.6 if scenario.construction_intensity == "heavy" else (
        1.0 if scenario.construction_intensity == "moderate" or scenario.construction_nearby else 0.0
    )
    con_cfg = sources_cfg["construction_dust"]
    con_out: Band = (con_mult * float(con_cfg["low"]), con_mult * float(con_cfg["value"]), con_mult * float(con_cfg["high"]))

    reg_cfg = sources_cfg["regional_baseline"]
    reg_out: Band = (
        baseline.ambient_pm25_low * float(reg_cfg["low"]),
        baseline.ambient_pm25_mid * float(reg_cfg["value"]),
        baseline.ambient_pm25_high * float(reg_cfg["high"]),
    )

    smk_cfg = sources_cfg["indoor_smoking"]
    smoking_prev = min(1.0, scenario.indoor_smoking_homes / families)
    cook_extra = (0.0, 0.0, 0.0) if scenario.cooking_clean_fuel else (8.0, 14.0, 22.0)
    smk_in: Band = (
        smoking_prev * float(smk_cfg["low"]) + cook_extra[0],
        smoking_prev * float(smk_cfg["value"]) + cook_extra[1],
        smoking_prev * float(smk_cfg["high"]) + cook_extra[2],
    )

    outdoor_band: Band = tuple(reg_out[i] + veh_out[i] + dg_out[i] + bio_out[i] + con_out[i] for i in range(3))  # type: ignore[assignment]
    inf_tuple = (inf_low, inf_mid, inf_high)
    indoor_band: Band = tuple(outdoor_band[i] * inf_tuple[i] + smk_in[i] for i in range(3))  # type: ignore[assignment]
    combined_band: Band = tuple(in_w * indoor_band[i] + out_w * outdoor_band[i] for i in range(3))  # type: ignore[assignment]

    def out_to_comb(band: Band) -> Band:
        return tuple(band[i] * (in_w * inf_tuple[i] + out_w) for i in range(3))  # type: ignore[return-value]

    return {
        "indoor": indoor_band,
        "outdoor": outdoor_band,
        "combined": combined_band,
        "per_source_combined": {
            "vehicles": out_to_comb(veh_out),
            "dg_sets": out_to_comb(dg_out),
            "indoor_smoking": (smk_in[0] * in_w, smk_in[1] * in_w, smk_in[2] * in_w),
            "biomass_heating": out_to_comb(bio_out),
            "construction_dust": out_to_comb(con_out),
            "regional_baseline": out_to_comb(reg_out),
        },
    }


def _build_source_breakdown(
    per_source: dict[str, Band],
    sources_cfg: dict[str, Any],
) -> tuple[list[SourceContribution], float]:
    """Rank sources descending by mid contribution and reconcile share percentages to 100%."""
    total_mid = max(sum(v[1] for v in per_source.values()), 1e-6)
    ordered_ids = sorted(per_source.keys(), key=lambda sid: per_source[sid][1], reverse=True)
    breakdown: list[SourceContribution] = []
    for sid in ordered_ids:
        s_low, s_mid, s_high = per_source[sid]
        meta = sources_cfg[sid]
        breakdown.append(
            SourceContribution(
                id=sid,
                label_en=meta["label_en"],
                label_hi=meta["label_hi"],
                pm25_low=round(s_low, 1),
                pm25_mid=round(s_mid, 1),
                pm25_high=round(s_high, 1),
                share_percent=round((s_mid / total_mid) * 100.0, 1),
                avoidable_share_of_source_percent=round(float(meta["avoidable_fraction"]) * 100.0, 1),
                citation=meta["citation"],
                assumption=bool(meta["assumption"]),
            )
        )
    if breakdown:
        diff = round(100.0 - sum(item.share_percent for item in breakdown), 1)
        breakdown[0].share_percent = round(breakdown[0].share_percent + diff, 1)
    return breakdown, total_mid


def _compute_avoidable_levers(
    per_source: dict[str, Band],
    sources_cfg: dict[str, Any],
    combined: Band,
    total_mid: float,
) -> tuple[list[AvoidableLever], tuple[float, float, float]]:
    """Compute top 3 community intervention levers and avoidable percentage range."""
    candidates: list[AvoidableLever] = []
    avoid_low = avoid_mid = avoid_high = 0.0
    for sid, (s_low, s_mid, s_high) in per_source.items():
        if s_mid <= 0.1:
            continue
        meta = sources_cfg[sid]
        frac = float(meta["avoidable_fraction"])
        red_low, red_mid, red_high = s_low * frac, s_mid * frac, s_high * frac
        avoid_low += red_low
        avoid_mid += red_mid
        avoid_high += red_high
        candidates.append(
            AvoidableLever(
                source_id=sid,
                title_en=meta["label_en"],
                title_hi=meta["label_hi"],
                action_en=meta["lever_en"],
                action_hi=meta["lever_hi"],
                reduction_pm25_low=round(red_low, 1),
                reduction_pm25_high=round(red_high, 1),
                reduction_percent_of_total=round((red_mid / total_mid) * 100.0, 1),
                assumption=bool(meta["assumption"]),
            )
        )
    candidates.sort(key=lambda lv: lv.reduction_percent_of_total, reverse=True)

    comb_low, comb_mid, comb_high = combined
    raw_low = (avoid_low / max(comb_low, 1e-6)) * 100.0
    raw_mid = (avoid_mid / max(comb_mid, 1e-6)) * 100.0
    raw_high = (avoid_high / max(comb_high, 1e-6)) * 100.0
    pct_mid = round(min(90.0, raw_mid), 1)
    pct_low = round(min(pct_mid, max(0.0, min(raw_low, raw_high))), 1)
    pct_high = round(min(92.0, max(pct_mid, raw_low, raw_high)), 1)
    return candidates[:3], (pct_low, pct_mid, pct_high)


def _build_worsening_scenarios(
    scenario: ScenarioInput,
    baseline: AirBaselineInfo,
    cfg: dict[str, Any],
    combined: Band,
) -> list[WorseningScenario]:
    """Project PM2.5 impact of incremental winter community stressors."""
    comb_low, _, comb_high = combined
    specs = [
        (
            "add_cars",
            "+10 idling cars at peak morning/evening",
            "+10 आइडलिंग कारें (सुबह/शाम पीक आवर)",
            scenario.model_copy(update={"cars_count": scenario.cars_count + 10}),
        ),
        (
            "add_dg",
            "+1 additional DG set (4h winter backup)",
            "+1 अतिरिक्त DG सेट (4 घंटे बैकअप)",
            scenario.model_copy(update={"dg_sets_count": scenario.dg_sets_count + 1}),
        ),
        (
            "add_biomass",
            "+3 open wood/coal bonfires at night",
            "+3 रात की खुली लकड़ी/कोयले की आग",
            scenario.model_copy(update={"biomass_heating_homes": scenario.biomass_heating_homes + 3}),
        ),
    ]
    out: list[WorseningScenario] = []
    for wid, w_en, w_hi, w_scen in specs:
        w_low, w_mid, w_high = _compute_raw_bands(w_scen, baseline, cfg)["combined"]
        _, w_cat, w_cat_hi = pm25_to_cpcb_aqi(w_mid, cfg)
        out.append(
            WorseningScenario(
                id=wid,
                title_en=w_en,
                title_hi=w_hi,
                delta_pm25_low=round(max(0.0, w_low - comb_low), 1),
                delta_pm25_high=round(max(0.0, w_high - comb_high), 1),
                projected_pm25_low=round(w_low, 1),
                projected_pm25_high=round(w_high, 1),
                new_category=w_cat,
                new_category_hi=w_cat_hi,
                crosses_severe=w_mid > 250.0,
            )
        )
    return out


def _build_tipping_points(comb_mid: float) -> list[TippingPoint]:
    """Evaluate gaps to CPCB Very Poor (>120 µg/m³) and Severe (>250 µg/m³) thresholds."""
    vp_gap = round(max(0.0, 120.0 - comb_mid), 1)
    sev_gap = round(max(0.0, 250.0 - comb_mid), 1)
    return [
        TippingPoint(
            from_category="Poor",
            to_category="Very Poor",
            to_category_hi="बहुत खराब",
            threshold_pm25=120.0,
            gap_to_threshold_pm25=vp_gap,
            already_crossed=comb_mid > 120.0,
            trigger_en=(
                "Already above 120 µg/m³ Very Poor threshold during winter inversion."
                if comb_mid > 120.0
                else f"Only +{vp_gap} µg/m³ needed (e.g., 1 extra DG set or 2 bonfires) to push air from Poor into Very Poor."
            ),
            trigger_hi=(
                "सर्दियों के स्मॉग में यह पहले ही 120 µg/m³ (बहुत खराब) सीमा पार कर चुका है।"
                if comb_mid > 120.0
                else f"खराब से बहुत खराब श्रेणी में जाने के लिए केवल +{vp_gap} µg/m³ (जैसे 1 अतिरिक्त DG सेट या 2 अलाव) बाकी हैं।"
            ),
        ),
        TippingPoint(
            from_category="Very Poor",
            to_category="Severe",
            to_category_hi="गंभीर",
            threshold_pm25=250.0,
            gap_to_threshold_pm25=sev_gap,
            already_crossed=comb_mid > 250.0,
            trigger_en=(
                "Severe (>250 µg/m³) emergency zone breached — outdoor exposure poses acute respiratory stress."
                if comb_mid > 250.0
                else f"A +{sev_gap} µg/m³ regional smog spike or stagnant weekend inversion tips the community into Severe (>250 µg/m³)."
            ),
            trigger_hi=(
                "गंभीर (>250 µg/m³) आपातकालीन स्तर पार हो चुका है — बाहर की हवा में सांस लेना तुरंत जोखिम भरा है।"
                if comb_mid > 250.0
                else f"+{sev_gap} µg/m³ का क्षेत्रीय स्मॉग उछाल समुदाय को गंभीर (>250 µg/m³) स्तर में धकेल देगा।"
            ),
        ),
    ]


def _build_timeline_and_comparison(
    combined: Band,
    top_levers: list[AvoidableLever],
    cfg: dict[str, Any],
    cig_divisor: float,
    aqi_range: tuple[int, int],
    cat_mid: str,
    cat_mid_hi: str,
) -> tuple[list[TimelinePoint], tuple[ComparisonSnapshot, ComparisonSnapshot]]:
    """Compute 30-day winter inversion trajectory and side-by-side comparison."""
    comb_low, comb_mid, comb_high = combined
    top3_red_low = sum(lv.reduction_pm25_low for lv in top_levers)
    top3_red_high = sum(lv.reduction_pm25_high for lv in top_levers)
    top3_red_mid = (top3_red_low + top3_red_high) / 2.0

    avoid_low = max(15.0, comb_low - top3_red_low)
    avoid_mid = max(18.0, comb_mid - top3_red_mid)
    avoid_high = max(avoid_low + 8.0, comb_high - top3_red_high)

    timeline: list[TimelinePoint] = []
    cum_cig_do = cum_cig_avoid = 0.0
    severe_do = severe_better = 0

    for day in range(1, 31):
        inv_wave = 1.0 + 0.14 * math.sin(day * 0.45) + 0.004 * day
        av_wave = 1.0 + 0.09 * math.sin(day * 0.45)
        do_mid = comb_mid * inv_wave
        av_mid = avoid_mid * av_wave
        if do_mid > 250.0:
            severe_do += 1
        if av_mid > 250.0:
            severe_better += 1
        cum_cig_do += do_mid / cig_divisor
        cum_cig_avoid += av_mid / cig_divisor
        timeline.append(
            TimelinePoint(
                day=day,
                do_nothing_pm25_low=round(comb_low * inv_wave, 1),
                do_nothing_pm25_mid=round(do_mid, 1),
                do_nothing_pm25_high=round(comb_high * inv_wave, 1),
                avoidable_pm25_low=round(avoid_low * av_wave, 1),
                avoidable_pm25_mid=round(av_mid, 1),
                avoidable_pm25_high=round(avoid_high * av_wave, 1),
                cumulative_cigarettes_do_nothing=round(cum_cig_do, 1),
                cumulative_cigarettes_avoidable=round(cum_cig_avoid, 1),
            )
        )

    av_aqi_low, _, _ = pm25_to_cpcb_aqi(avoid_low, cfg)
    _, av_cat, av_cat_hi = pm25_to_cpcb_aqi(avoid_mid, cfg)
    av_aqi_high, _, _ = pm25_to_cpcb_aqi(avoid_high, cfg)

    your_snapshot = ComparisonSnapshot(
        label_en="Your Society (Do-Nothing)",
        label_hi="आपकी सोसाइटी (बिना बदलाव)",
        pm25_low=round(comb_low, 1),
        pm25_high=round(comb_high, 1),
        aqi_low=aqi_range[0],
        aqi_high=aqi_range[1],
        category=cat_mid,
        category_hi=cat_mid_hi,
        cigarettes_per_day_low=round(comb_low / cig_divisor, 1),
        cigarettes_per_day_high=round(comb_high / cig_divisor, 1),
        days_in_severe_out_of_30=severe_do,
    )
    better_snapshot = ComparisonSnapshot(
        label_en="Same Size, Better Habits",
        label_hi="समान आकार, बेहतर आदतें",
        pm25_low=round(avoid_low, 1),
        pm25_high=round(avoid_high, 1),
        aqi_low=av_aqi_low,
        aqi_high=av_aqi_high,
        category=av_cat,
        category_hi=av_cat_hi,
        cigarettes_per_day_low=round(avoid_low / cig_divisor, 1),
        cigarettes_per_day_high=round(avoid_high / cig_divisor, 1),
        days_in_severe_out_of_30=severe_better,
    )
    return timeline, (your_snapshot, better_snapshot)


def run_simulation(
    scenario: ScenarioInput,
    baseline: AirBaselineInfo,
    factors: dict[str, Any] | None = None,
) -> DeterministicSimulationResult:
    """Execute full deterministic pre-mortem air-quality simulation."""
    cfg = factors or load_emission_factors()
    sources_cfg = cfg["sources"]
    cig_divisor = float(cfg["cigarette_equivalence"]["pm25_ug_m3_per_cigarette"])

    raw = _compute_raw_bands(scenario, baseline, cfg)
    in_band: Band = raw["indoor"]
    out_band: Band = raw["outdoor"]
    comb_band: Band = raw["combined"]
    per_source: dict[str, Band] = raw["per_source_combined"]

    breakdown, total_mid = _build_source_breakdown(per_source, sources_cfg)
    top_levers, (avoid_pct_low, avoid_pct_mid, avoid_pct_high) = _compute_avoidable_levers(
        per_source, sources_cfg, comb_band, total_mid
    )

    aqi_low, _, _ = pm25_to_cpcb_aqi(comb_band[0], cfg)
    _, cat_mid, cat_mid_hi = pm25_to_cpcb_aqi(comb_band[1], cfg)
    aqi_high, _, _ = pm25_to_cpcb_aqi(comb_band[2], cfg)

    worsening = _build_worsening_scenarios(scenario, baseline, cfg, comb_band)
    tipping_points = _build_tipping_points(comb_band[1])
    timeline, comparison = _build_timeline_and_comparison(
        comb_band, top_levers, cfg, cig_divisor, (aqi_low, aqi_high), cat_mid, cat_mid_hi
    )

    has_assumptions = any(item.assumption for item in breakdown) or baseline.source_mode == "regional_fallback"

    return DeterministicSimulationResult(
        indoor_pm25=RangeMetric(low=round(in_band[0], 1), mid=round(in_band[1], 1), high=round(in_band[2], 1), unit="µg/m³"),
        outdoor_pm25=RangeMetric(low=round(out_band[0], 1), mid=round(out_band[1], 1), high=round(out_band[2], 1), unit="µg/m³"),
        combined_pm25=RangeMetric(low=round(comb_band[0], 1), mid=round(comb_band[1], 1), high=round(comb_band[2], 1), unit="µg/m³"),
        aqi_range=(aqi_low, aqi_high),
        aqi_category=cat_mid,
        aqi_category_hi=cat_mid_hi,
        cigarette_equivalent_per_day=RangeMetric(
            low=round(comb_band[0] / cig_divisor, 1),
            mid=round(comb_band[1] / cig_divisor, 1),
            high=round(comb_band[2] / cig_divisor, 1),
            unit="cigarettes/day (approx.)",
        ),
        cigarette_note=cfg["cigarette_equivalence"]["label"],
        source_breakdown=breakdown,
        worsening_scenarios=worsening,
        tipping_points=tipping_points,
        timeline_30d=timeline,
        avoidable_share_percent_low=avoid_pct_low,
        avoidable_share_percent_high=avoid_pct_high,
        avoidable_share_percent_mid=avoid_pct_mid,
        top_levers=top_levers,
        comparison=comparison,
        has_assumptions=has_assumptions,
        disclaimer_en=(
            "Estimates only — community-level PM2.5 simulation using documented dispersion assumptions "
            "and ~22 µg/m³ ≈ 1 cigarette approximation. Not medical advice."
        ),
        disclaimer_hi=(
            "केवल अनुमान — ये समुदाय-स्तरीय PM2.5 सिमुलेशन और ~22 µg/m³ ≈ 1 सिगरेट का अनुमान हैं। "
            "यह चिकित्सकीय सलाह नहीं है।"
        ),
    )
