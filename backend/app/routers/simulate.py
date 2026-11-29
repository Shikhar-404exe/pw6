"""Simulation, Places autocomplete, and health API routes."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.config import get_settings
from app.schemas import SimulateRequest, SimulateResponse
from app.services.air_quality_service import autocomplete_places, fetch_air_baseline
from app.services.emission_model import load_emission_factors, run_simulation
from app.services.narrator_service import narrate_simulation
from app.services.parser_service import parse_scenario_text

router = APIRouter(prefix="/api", tags=["simulation"])


@router.get("/health")
async def health_check(request: Request) -> dict[str, object]:
    """Return service status and honest provider configuration state."""
    settings = get_settings()
    return {
        "status": "nominal",
        "service": "worst-case-air",
        "gemini_configured": bool(settings.gemini_api_key or settings.google_genai_use_vertexai),
        "maps_air_configured": bool(settings.google_maps_api_key),
        "firestore_enabled": bool(settings.use_firestore),
        "models": {
            "parser": settings.gemini_parse_model,
            "narrator": settings.gemini_narrate_model,
        },
        "client": request.client.host if request.client else "unknown",
    }


@router.get("/factors")
async def get_factors() -> dict[str, object]:
    """Expose emission factors & citation/assumption metadata for transparency."""
    return load_emission_factors()


@router.get("/places/autocomplete")
async def places_autocomplete(q: str = Query(..., min_length=2, max_length=120)) -> dict[str, object]:
    """Return location suggestions via Google Places Autocomplete (or local presets)."""
    suggestions = await autocomplete_places(q)
    return {"suggestions": suggestions}


@router.post("/simulate", response_model=SimulateResponse)
async def simulate_air_quality(payload: SimulateRequest) -> SimulateResponse:
    """Parse natural-language scenario -> fetch local AQI -> run deterministic model -> narrate."""
    if payload.scenario_override is not None:
        from app.schemas import ParsedScenarioResult

        parsed = ParsedScenarioResult(
            scenario=payload.scenario_override,
            missing_critical_fields=[],
            follow_up_questions_en=[],
            follow_up_questions_hi=[],
            confidence=1.0,
            parser_mode="rule_fallback",
            injection_flagged=False,
        )
    else:
        parsed = await parse_scenario_text(payload.raw_text, location_hint=payload.location_query)

    loc_query = payload.location_query or parsed.scenario.location_query
    baseline = await fetch_air_baseline(loc_query)
    simulation = run_simulation(parsed.scenario, baseline)
    narrative = await narrate_simulation(simulation, baseline, payload.language)

    return SimulateResponse(
        parsed=parsed,
        baseline=baseline,
        simulation=simulation,
        narrative=narrative,
        needs_followup=len(parsed.missing_critical_fields) > 0 and payload.scenario_override is None,
    )
