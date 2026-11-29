"""Tests for grounded bilingual narrator and Google Air Quality / Maps services."""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.schemas import ScenarioInput
from app.services import air_quality_service, narrator_service
from app.services.emission_model import run_simulation


@pytest.mark.asyncio
async def test_narrate_deterministic_fallback_bilingual() -> None:
    baseline = air_quality_service.fallback_baseline("Dwarka Sector 12")
    sim = run_simulation(ScenarioInput(flats_count=30, cars_count=20, dg_sets_count=1), baseline)

    en_out = await narrator_service.narrate_simulation(sim, baseline, "en")
    hi_out = await narrator_service.narrate_simulation(sim, baseline, "hi")

    assert en_out.mode == "deterministic_fallback"
    assert str(sim.combined_pm25.low) in en_out.worst_case_summary
    assert str(sim.avoidable_share_percent_low) in en_out.avoidable_exit_summary
    assert hi_out.mode == "deterministic_fallback"
    assert "µg/m³" in hi_out.headline


@pytest.mark.asyncio
async def test_narrate_gemini_mock_and_error_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    baseline = air_quality_service.fallback_baseline("Gurugram")
    sim = run_simulation(ScenarioInput(flats_count=30, cars_count=45, dg_sets_count=2), baseline)

    payload = {
        "headline": "Grounded Gemini Headline",
        "worst_case_summary": "Grounded worst-case summary.",
        "avoidable_exit_summary": "Grounded exit summary.",
        "tipping_warning": "Grounded tipping warning.",
    }
    fake_client = MagicMock()
    fake_client.aio.models.generate_content = AsyncMock(
        return_value=SimpleNamespace(text=json.dumps(payload)),
    )
    monkeypatch.setattr(narrator_service, "_get_genai_client", lambda: fake_client)

    out = await narrator_service.narrate_simulation(sim, baseline, "en")
    assert out.mode == "gemini"
    assert out.headline == "Grounded Gemini Headline"

    # Exception falls back gracefully without failing the request
    fake_client.aio.models.generate_content = AsyncMock(side_effect=RuntimeError("quota"))
    fb = await narrator_service.narrate_simulation(sim, baseline, "en")
    assert fb.mode == "deterministic_fallback"


@pytest.mark.asyncio
async def test_air_quality_live_mock_and_ttl_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    air_quality_service._baseline_cache.clear()
    monkeypatch.setattr(
        air_quality_service,
        "get_settings",
        lambda: SimpleNamespace(google_maps_api_key="test-key"),
    )

    geo_resp = MagicMock()
    geo_resp.raise_for_status = MagicMock()
    geo_resp.json.return_value = {
        "results": [
            {
                "formatted_address": "Gurugram, Haryana, India",
                "geometry": {"location": {"lat": 28.4595, "lng": 77.0266}},
            }
        ]
    }

    aq_resp = MagicMock()
    aq_resp.raise_for_status = MagicMock()
    aq_resp.json.return_value = {
        "pollutants": [{"code": "pm25", "concentration": {"value": 100.0}}],
        "indexes": [{"aqi": 240}],
    }

    fake_http = MagicMock()
    fake_http.get = AsyncMock(return_value=geo_resp)
    fake_http.post = AsyncMock(return_value=aq_resp)
    monkeypatch.setattr(air_quality_service, "_get_http_client", lambda: fake_http)

    first = await air_quality_service.fetch_air_baseline("Gurugram")
    second = await air_quality_service.fetch_air_baseline("Gurugram")

    assert first.source_mode == "google_air_quality"
    assert first.ambient_pm25_mid == 100.0
    assert first.live_aqi == 240
    assert second == first
    # Second identical lookup hits the 10-minute TTL cache
    assert fake_http.get.await_count == 1
    assert fake_http.post.await_count == 1
    air_quality_service._baseline_cache.clear()


@pytest.mark.asyncio
async def test_autocomplete_short_query_returns_empty() -> None:
    assert await air_quality_service.autocomplete_places("a") == []
