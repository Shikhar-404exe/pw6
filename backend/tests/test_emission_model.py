"""Unit tests for the deterministic PM2.5 emission model."""

from __future__ import annotations

from app.schemas import AirBaselineInfo, ScenarioInput
from app.services.emission_model import load_emission_factors, pm25_to_cpcb_aqi, run_simulation


def _sample_baseline(mid: float = 115.0) -> AirBaselineInfo:
    return AirBaselineInfo(
        location_label="Delhi NCR (Fallback)",
        ambient_pm25_low=mid * 0.8,
        ambient_pm25_mid=mid,
        ambient_pm25_high=mid * 1.2,
        live_aqi=280,
        source_mode="regional_fallback",
        note_en="Test baseline",
        note_hi="परीक्षण बेसलाइन",
    )


def test_emission_factors_integrity() -> None:
    factors = load_emission_factors()
    assert "sources" in factors
    for sid, entry in factors["sources"].items():
        assert entry["low"] <= entry["value"] <= entry["high"], f"Invalid range on {sid}"
        assert isinstance(entry["assumption"], bool)
        assert entry["citation"]


def test_prompt_example_society_ranges_and_shares() -> None:
    """Example from brief: 30 flats, 45 cars, 28 families, 6 smoke, 2 DG, 3 wood, construction."""
    scenario = ScenarioInput(
        flats_count=30,
        cars_count=45,
        families_count=28,
        indoor_smoking_homes=6,
        dg_sets_count=2,
        biomass_heating_homes=3,
        construction_nearby=True,
        construction_intensity="moderate",
    )
    result = run_simulation(scenario, _sample_baseline(115.0))

    assert result.combined_pm25.low < result.combined_pm25.mid < result.combined_pm25.high
    assert result.indoor_pm25.low < result.indoor_pm25.high
    assert result.outdoor_pm25.low < result.outdoor_pm25.high

    share_sum = sum(s.share_percent for s in result.source_breakdown)
    assert abs(share_sum - 100.0) <= 0.2

    assert 0.0 < result.avoidable_share_percent_mid <= 90.0
    assert len(result.top_levers) == 3
    assert len(result.timeline_30d) == 30
    assert result.timeline_30d[-1].cumulative_cigarettes_do_nothing > result.timeline_30d[-1].cumulative_cigarettes_avoidable

    # Side-by-side comparison shows improvement under better habits
    yours, better = result.comparison
    assert better.pm25_high < yours.pm25_high
    assert result.has_assumptions is True


def test_clean_zero_source_society_still_shows_baseline_and_bounds() -> None:
    scenario = ScenarioInput(
        flats_count=40,
        families_count=38,
        cars_count=0,
        dg_sets_count=0,
        indoor_smoking_homes=0,
        biomass_heating_homes=0,
        construction_nearby=False,
    )
    result = run_simulation(scenario, _sample_baseline(65.0))
    assert result.source_breakdown[0].id == "regional_baseline"
    assert abs(sum(s.share_percent for s in result.source_breakdown) - 100.0) <= 0.2
    assert len(result.top_levers) >= 1


def test_cpcb_aqi_categories() -> None:
    factors = load_emission_factors()
    assert pm25_to_cpcb_aqi(20.0, factors)[1] == "Good"
    assert pm25_to_cpcb_aqi(105.0, factors)[1] == "Poor"
    assert pm25_to_cpcb_aqi(190.0, factors)[1] == "Very Poor"
    assert pm25_to_cpcb_aqi(290.0, factors)[1] == "Severe"
    aqi_extreme, cat_extreme, _ = pm25_to_cpcb_aqi(700.0, factors)
    assert cat_extreme == "Severe"
    assert aqi_extreme > 500


def test_heavy_construction_and_unclean_cooking_increase_exposure() -> None:
    baseline = _sample_baseline(110.0)
    base_res = run_simulation(ScenarioInput(flats_count=30, cars_count=20), baseline)
    heavy_res = run_simulation(
        ScenarioInput(
            flats_count=30,
            cars_count=20,
            construction_nearby=True,
            construction_intensity="heavy",
            cooking_clean_fuel=False,
        ),
        baseline,
    )
    assert heavy_res.combined_pm25.mid > base_res.combined_pm25.mid
    assert heavy_res.indoor_pm25.mid > base_res.indoor_pm25.mid
