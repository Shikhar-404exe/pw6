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
            p_lo = float(bp["pm25_min"])
            p_hi = float(bp["pm25_max"])
            i_lo = float(bp["aqi_min"])
            i_hi = float(bp["aqi_max"])
            if p_hi <= p_lo:
                return int(round(i_hi)), bp["category"], bp["category_hi"]
            ratio = max(0.0, (clamped - p_lo) / (p_hi - p_lo))
            aqi = int(round(i_lo + ratio * (i_hi - i_lo)))
            return aqi, bp["category"], bp["category_hi"]
    # Above 500 µg/m³ stays Severe and scales monotonically past 500 AQI cap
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

    # Effective indoor infiltration ratio (reduced modestly by sealing windows)
    seal_bonus = 0.012 * max(0.0, scenario.window_sealing_hours - 6.0)
    inf_low = max(0.35, float(exp_cfg["ambient_infiltration_ratio_low"]) - seal_bonus)
    inf_high = max(inf_low + 0.08, float(exp_cfg["ambient_infiltration_ratio_high"]) - seal_bonus)
    inf_mid = (inf_low + inf_high) / 2.0

    in_w = float(exp_cfg["indoor_hours_per_day"]) / 24.0
    out_w = float(exp_cfg["outdoor_hours_per_day"]) / 24.0

    # 1. Vehicles & idling (outdoor)
    veh_cfg = sources_cfg["vehicles"]
    veh_units = (scenario.cars_count + 0.45 * scenario.two_wheelers_count) * (
        scenario.idling_minutes_per_vehicle / 8.0
    )
    veh_out = (
        veh_units * float(veh_cfg["low"]) * scale,
        veh_units * float(veh_cfg["value"]) * scale,
        veh_units * float(veh_cfg["high"]) * scale,
    )

    # 2. DG sets (outdoor)
    dg_cfg = sources_cfg["dg_sets"]
    dg_units = scenario.dg_sets_count * (scenario.dg_hours_per_day / 3.5)
    dg_out = (
        dg_units * float(dg_cfg["low"]) * scale,
        dg_units * float(dg_cfg["value"]) * scale,
        dg_units * float(dg_cfg["high"]) * scale,
    )

    # 3. Biomass / wood / coal heating (outdoor courtyard + infiltration)
    bio_cfg = sources_cfg["biomass_heating"]
    bio_out = (
        scenario.biomass_heating_homes * float(bio_cfg["low"]) * scale,
        scenario.biomass_heating_homes * float(bio_cfg["value"]) * scale,
        scenario.biomass_heating_homes * float(bio_cfg["high"]) * scale,
    )

    # 4. Construction dust (outdoor)
    con_cfg = sources_cfg["construction_dust"]
    con_mult = 0.0
    if scenario.construction_intensity == "moderate" or (
        scenario.construction_nearby and scenario.construction_intensity == "none"
    ):
        con_mult = 1.0
    elif scenario.construction_intensity == "heavy":
        con_mult = 1.6
    con_out = (
        con_mult * float(con_cfg["low"]),
        con_mult * float(con_cfg["value"]),
        con_mult * float(con_cfg["high"]),
    )

    # 5. Regional baseline (outdoor ambient)
    reg_cfg = sources_cfg["regional_baseline"]
    reg_out = (
        baseline.ambient_pm25_low * float(reg_cfg["low"]),
        baseline.ambient_pm25_mid * float(reg_cfg["value"]),
        baseline.ambient_pm25_high * float(reg_cfg["high"]),
    )

    # 6. Indoor smoking (community-averaged indoor increment; never targets a household)
    smk_cfg = sources_cfg["indoor_smoking"]
    smoking_prevalence = min(1.0, scenario.indoor_smoking_homes / families)
    cook_extra = (8.0, 14.0, 22.0) if not scenario.cooking_clean_fuel else (0.0, 0.0, 0.0)
    smk_in = (
        smoking_prevalence * float(smk_cfg["low"]) + cook_extra[0],
        smoking_prevalence * float(smk_cfg["value"]) + cook_extra[1],
        smoking_prevalence * float(smk_cfg["high"]) + cook_extra[2],
    )

    outdoor_low = reg_out[0] + veh_out[0] + dg_out[0] + bio_out[0] + con_out[0]
    outdoor_mid = reg_out[1] + veh_out[1] + dg_out[1] + bio_out[1] + con_out[1]
    outdoor_high = reg_out[2] + veh_out[2] + dg_out[2] + bio_out[2] + con_out[2]

    indoor_low = outdoor_low * inf_low + smk_in[0]
    indoor_mid = outdoor_mid * inf_mid + smk_in[1]
    indoor_high = outdoor_high * inf_high + smk_in[2]

    combined_low = in_w * indoor_low + out_w * outdoor_low
    combined_mid = in_w * indoor_mid + out_w * outdoor_mid
    combined_high = in_w * indoor_high + out_w * outdoor_high

    # Effective 24h combined contribution per source so source shares sum cleanly to 100%
    def out_to_comb(band: tuple[float, float, float]) -> tuple[float, float, float]:
        return (
            band[0] * (in_w * inf_low + out_w),
            band[1] * (in_w * inf_mid + out_w),
            band[2] * (in_w * inf_high + out_w),
        )

    per_source_combined = {
        "vehicles": out_to_comb(veh_out),
        "dg_sets": out_to_comb(dg_out),
        "indoor_smoking": (smk_in[0] * in_w, smk_in[1] * in_w, smk_in[2] * in_w),
        "biomass_heating": out_to_comb(bio_out),
        "construction_dust": out_to_comb(con_out),
        "regional_baseline": out_to_comb(reg_out),
    }

    return {
        "indoor": (indoor_low, indoor_mid, indoor_high),
        "outdoor": (outdoor_low, outdoor_mid, outdoor_high),
        "combined": (combined_low, combined_mid, combined_high),
        "per_source_combined": per_source_combined,
    }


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
    in_low, in_mid, in_high = raw["indoor"]
    out_low, out_mid, out_high = raw["outdoor"]
    comb_low, comb_mid, comb_high = raw["combined"]
    per_source = raw["per_source_combined"]

    # Source breakdown sorted descending by mid contribution
    total_mid = max(sum(v[1] for v in per_source.values()), 1e-6)
    breakdown: list[SourceContribution] = []
    raw_shares: list[float] = []
    ordered_ids = sorted(per_source.keys(), key=lambda sid: per_source[sid][1], reverse=True)
    for sid in ordered_ids:
        s_low, s_mid, s_high = per_source[sid]
        meta = sources_cfg[sid]
        share = (s_mid / total_mid) * 100.0
        raw_shares.append(share)
        breakdown.append(
            SourceContribution(
                id=sid,
                label_en=meta["label_en"],
                label_hi=meta["label_hi"],
                pm25_low=round(s_low, 1),
                pm25_mid=round(s_mid, 1),
                pm25_high=round(s_high, 1),
                share_percent=round(share, 1),
                avoidable_share_of_source_percent=round(float(meta["avoidable_fraction"]) * 100.0, 1),
                citation=meta["citation"],
                assumption=bool(meta["assumption"]),
            )
        )

    # Ensure rounded share percentages reconcile cleanly to 100.0%
    if breakdown:
        diff = round(100.0 - sum(item.share_percent for item in breakdown), 1)
        breakdown[0].share_percent = round(breakdown[0].share_percent + diff, 1)

    # AQI & Category
    aqi_low, _, _ = pm25_to_cpcb_aqi(comb_low, cfg)
    _, cat_mid, cat_mid_hi = pm25_to_cpcb_aqi(comb_mid, cfg)
    aqi_high, _, _ = pm25_to_cpcb_aqi(comb_high, cfg)

    # Cigarette equivalence
    cig_low = round(comb_low / cig_divisor, 1)
    cig_mid = round(comb_mid / cig_divisor, 1)
    cig_high = round(comb_high / cig_divisor, 1)

    # Avoidable share & top 3 levers
    lever_candidates: list[AvoidableLever] = []
    total_avoid_low = 0.0
    total_avoid_mid = 0.0
    total_avoid_high = 0.0

    for sid, (s_low, s_mid, s_high) in per_source.items():
        if s_mid <= 0.1:
            continue
        meta = sources_cfg[sid]
        frac = float(meta["avoidable_fraction"])
        red_low = s_low * frac
        red_mid = s_mid * frac
        red_high = s_high * frac
        total_avoid_low += red_low
        total_avoid_mid += red_mid
        total_avoid_high += red_high
        lever_candidates.append(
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

    lever_candidates.sort(key=lambda lv: lv.reduction_percent_of_total, reverse=True)
    top_levers = lever_candidates[:3]

    raw_pct_low = (total_avoid_low / max(comb_low, 1e-6)) * 100.0
    raw_pct_mid = (total_avoid_mid / max(comb_mid, 1e-6)) * 100.0
    raw_pct_high = (total_avoid_high / max(comb_high, 1e-6)) * 100.0
    avoid_pct_mid = round(min(90.0, raw_pct_mid), 1)
    avoid_pct_low = round(min(avoid_pct_mid, max(0.0, min(raw_pct_low, raw_pct_high))), 1)
    avoid_pct_high = round(min(92.0, max(avoid_pct_mid, raw_pct_low, raw_pct_high)), 1)

    # Worsening counterfactuals
    worsening_specs = [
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
    worsening: list[WorseningScenario] = []
    for wid, w_en, w_hi, w_scen in worsening_specs:
        w_raw = _compute_raw_bands(w_scen, baseline, cfg)
        w_low, w_mid, w_high = w_raw["combined"]
        _, w_cat, w_cat_hi = pm25_to_cpcb_aqi(w_mid, cfg)
        worsening.append(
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

    # Tipping points (Poor -> Very Poor >120, Very Poor -> Severe >250)
    tipping_points: list[TippingPoint] = []
    vp_threshold = 120.0
    sev_threshold = 250.0
    tipping_points.append(
        TippingPoint(
            from_category="Poor",
            to_category="Very Poor",
            to_category_hi="बहुत खराब",
            threshold_pm25=vp_threshold,
            gap_to_threshold_pm25=round(max(0.0, vp_threshold - comb_mid), 1),
            already_crossed=comb_mid > vp_threshold,
            trigger_en=(
                "Already above 120 µg/m³ Very Poor threshold during winter inversion."
                if comb_mid > vp_threshold
                else f"Only +{round(vp_threshold - comb_mid, 1)} µg/m³ needed (e.g., 1 extra DG set or 2 bonfires) to push air from Poor into Very Poor."
            ),
            trigger_hi=(
                "सर्दियों के स्मॉग में यह पहले ही 120 µg/m³ (बहुत खराब) सीमा पार कर चुका है।"
                if comb_mid > vp_threshold
                else f"खराब से बहुत खराब श्रेणी में जाने के लिए केवल +{round(vp_threshold - comb_mid, 1)} µg/m³ (जैसे 1 अतिरिक्त DG सेट या 2 अलाव) बाकी हैं।"
            ),
        )
    )
    tipping_points.append(
        TippingPoint(
            from_category="Very Poor",
            to_category="Severe",
            to_category_hi="गंभीर",
            threshold_pm25=sev_threshold,
            gap_to_threshold_pm25=round(max(0.0, sev_threshold - comb_mid), 1),
            already_crossed=comb_mid > sev_threshold,
            trigger_en=(
                "Severe (>250 µg/m³) emergency zone breached — outdoor exposure poses acute respiratory stress."
                if comb_mid > sev_threshold
                else f"A +{round(sev_threshold - comb_mid, 1)} µg/m³ regional smog spike or stagnant weekend inversion tips the community into Severe (>250 µg/m³)."
            ),
            trigger_hi=(
                "गंभीर (>250 µg/m³) आपातकालीन स्तर पार हो चुका है — बाहर की हवा में सांस लेना तुरंत जोखिम भरा है।"
                if comb_mid > sev_threshold
                else f"+{round(sev_threshold - comb_mid, 1)} µg/m³ का क्षेत्रीय स्मॉग उछाल समुदाय को गंभीर (>250 µg/m³) स्तर में धकेल देगा।"
            ),
        )
    )

    # 30-day cumulative exposure timeline (do-nothing vs avoidable path)
    # Apply top 3 levers' band-aligned reductions for the avoidable trajectory
    top3_red_low = sum(lv.reduction_pm25_low for lv in top_levers)
    top3_red_high = sum(lv.reduction_pm25_high for lv in top_levers)
    top3_red_mid = (top3_red_low + top3_red_high) / 2.0

    avoid_comb_low = max(15.0, comb_low - top3_red_low)
    avoid_comb_mid = max(18.0, comb_mid - top3_red_mid)
    avoid_comb_high = max(avoid_comb_low + 8.0, comb_high - top3_red_high)

    timeline: list[TimelinePoint] = []
    cum_cig_do = 0.0
    cum_cig_avoid = 0.0
    severe_days_do_nothing = 0
    severe_days_better_habits = 0

    for day in range(1, 31):
        # Deterministic winter boundary-layer inversion wave (peaks around days 9-12 and 22-26)
        inversion_wave = 1.0 + 0.14 * math.sin(day * 0.45) + 0.004 * day
        do_low = comb_low * inversion_wave
        do_mid = comb_mid * inversion_wave
        do_high = comb_high * inversion_wave

        av_wave = 1.0 + 0.09 * math.sin(day * 0.45)
        av_low = avoid_comb_low * av_wave
        av_mid = avoid_comb_mid * av_wave
        av_high = avoid_comb_high * av_wave

        if do_mid > 250.0:
            severe_days_do_nothing += 1
        if av_mid > 250.0:
            severe_days_better_habits += 1

        cum_cig_do += do_mid / cig_divisor
        cum_cig_avoid += av_mid / cig_divisor

        timeline.append(
            TimelinePoint(
                day=day,
                do_nothing_pm25_low=round(do_low, 1),
                do_nothing_pm25_mid=round(do_mid, 1),
                do_nothing_pm25_high=round(do_high, 1),
                avoidable_pm25_low=round(av_low, 1),
                avoidable_pm25_mid=round(av_mid, 1),
                avoidable_pm25_high=round(av_high, 1),
                cumulative_cigarettes_do_nothing=round(cum_cig_do, 1),
                cumulative_cigarettes_avoidable=round(cum_cig_avoid, 1),
            )
        )

    # Side-by-side comparison: Your Society vs Same Size, Better Habits
    av_aqi_low, _, _ = pm25_to_cpcb_aqi(avoid_comb_low, cfg)
    _, av_cat, av_cat_hi = pm25_to_cpcb_aqi(avoid_comb_mid, cfg)
    av_aqi_high, _, _ = pm25_to_cpcb_aqi(avoid_comb_high, cfg)

    your_snapshot = ComparisonSnapshot(
        label_en="Your Society (Do-Nothing)",
        label_hi="आपकी सोसाइटी (बिना बदलाव)",
        pm25_low=round(comb_low, 1),
        pm25_high=round(comb_high, 1),
        aqi_low=aqi_low,
        aqi_high=aqi_high,
        category=cat_mid,
        category_hi=cat_mid_hi,
        cigarettes_per_day_low=cig_low,
        cigarettes_per_day_high=cig_high,
        days_in_severe_out_of_30=severe_days_do_nothing,
    )
    better_snapshot = ComparisonSnapshot(
        label_en="Same Size, Better Habits",
        label_hi="समान आकार, बेहतर आदतें",
        pm25_low=round(avoid_comb_low, 1),
        pm25_high=round(avoid_comb_high, 1),
        aqi_low=av_aqi_low,
        aqi_high=av_aqi_high,
        category=av_cat,
        category_hi=av_cat_hi,
        cigarettes_per_day_low=round(avoid_comb_low / cig_divisor, 1),
        cigarettes_per_day_high=round(avoid_comb_high / cig_divisor, 1),
        days_in_severe_out_of_30=severe_days_better_habits,
    )

    has_assumptions = any(item.assumption for item in breakdown) or baseline.source_mode == "regional_fallback"

    return DeterministicSimulationResult(
        indoor_pm25=RangeMetric(
            low=round(in_low, 1),
            mid=round(in_mid, 1),
            high=round(in_high, 1),
            unit="µg/m³",
        ),
        outdoor_pm25=RangeMetric(
            low=round(out_low, 1),
            mid=round(out_mid, 1),
            high=round(out_high, 1),
            unit="µg/m³",
        ),
        combined_pm25=RangeMetric(
            low=round(comb_low, 1),
            mid=round(comb_mid, 1),
            high=round(comb_high, 1),
            unit="µg/m³",
        ),
        aqi_range=(aqi_low, aqi_high),
        aqi_category=cat_mid,
        aqi_category_hi=cat_mid_hi,
        cigarette_equivalent_per_day=RangeMetric(
            low=cig_low,
            mid=cig_mid,
            high=cig_high,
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
        comparison=(your_snapshot, better_snapshot),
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
