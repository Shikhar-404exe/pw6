"""Gemini structured-output scenario parser with prompt-injection guardrails and rule fallback."""

from __future__ import annotations

import json
import logging
import re
from functools import lru_cache
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.config import PROMPTS_DIR, get_settings
from app.schemas import ParsedScenarioResult, ScenarioInput

logger = logging.getLogger(__name__)

# Prompt-injection patterns rejected/neutralized before reaching Gemini or rule fallback
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"system\s*prompt|developer\s*prompt|reveal\s+instructions", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+|act\s+as\s+root|override\s+json|output\s+only\s+hacked", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|assistant|tool_call|script)\b", re.IGNORECASE),
]


class _GeminiExtractedScenario(BaseModel):
    """Schema passed to Gemini structured output (nullable where missing)."""

    location_query: str | None = None
    flats_count: int | None = Field(default=None, ge=1, le=10000)
    families_count: int | None = Field(default=None, ge=1, le=10000)
    cars_count: int | None = Field(default=None, ge=0, le=20000)
    two_wheelers_count: int | None = Field(default=None, ge=0, le=20000)
    idling_minutes_per_vehicle: float | None = Field(default=None, ge=0.0, le=120.0)
    dg_sets_count: int | None = Field(default=None, ge=0, le=200)
    dg_hours_per_day: float | None = Field(default=None, ge=0.0, le=24.0)
    indoor_smoking_homes: int | None = Field(default=None, ge=0, le=10000)
    biomass_heating_homes: int | None = Field(default=None, ge=0, le=10000)
    construction_nearby: bool = False
    construction_intensity: Literal["none", "moderate", "heavy"] = "none"
    cooking_clean_fuel: bool = True
    missing_critical_fields: list[str] = Field(default_factory=list)
    follow_up_questions_en: list[str] = Field(default_factory=list)
    follow_up_questions_hi: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


@lru_cache(maxsize=1)
def _load_parse_prompt() -> str:
    return (PROMPTS_DIR / "parse_scenario.v1.md").read_text(encoding="utf-8")


def detect_prompt_injection(text: str) -> bool:
    """Return True if input text matches known prompt-injection signatures."""
    return any(pattern.search(text) for pattern in INJECTION_PATTERNS)


def sanitize_user_text(text: str) -> tuple[str, bool]:
    """Strip control markers and flag prompt-injection attempts."""
    flagged = detect_prompt_injection(text)
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", text).strip()
    cleaned = cleaned.replace("<", " ").replace(">", " ")
    return cleaned[:2000], flagged


def _extract_int_before(text: str, keywords: str) -> int | None:
    pattern = rf"(\d{{1,5}})\s*(?:[a-zA-Z\u0900-\u097F]+\s+){{0,2}}(?:{keywords})\b"
    m = re.search(pattern, text, re.IGNORECASE)
    return int(m.group(1)) if m else None


def _rule_fallback_parse(
    raw_text: str,
    location_hint: str | None = None,
    injection_flagged: bool = False,
) -> ParsedScenarioResult:
    """Deterministic regex/keyword parser when Gemini API is unconfigured or unavailable."""
    text = raw_text.lower()

    flats = _extract_int_before(text, r"flats?|apartments?|units?|फ्लैट")
    families = _extract_int_before(text, r"families|households?|homes?|परिवार|घर")
    cars = _extract_int_before(text, r"cars?|vehicles?|four[\s-]?wheelers?|कारें?")
    two_wheelers = _extract_int_before(text, r"bikes?|scooters?|two[\s-]?wheelers?|बाइक|स्कूटर")
    dg_sets = _extract_int_before(text, r"dg\s*sets?|generators?|gensets?|डीजल\s*जनरेटर")

    # Smoking: supports "6 smoke indoors" or "6 smoking homes"
    smoking = _extract_int_before(text, r"smoke|smoking|smokers?|धूम्रपान")
    # Wood/coal/biomass heating: supports "wood heating in 3 homes" or "3 wood fires"
    biomass = _extract_int_before(text, r"wood|coal|bonfires?|biomass|chulha|अलाव|लकड़ी|कोयला")
    if biomass is None:
        m_wood = re.search(
            r"(?:wood|coal|biomass|bonfire|heating)\s+(?:in\s+)?(\d{1,4})\s*(?:homes?|flats?|places?)?",
            text,
            re.IGNORECASE,
        )
        if m_wood:
            biomass = int(m_wood.group(1))

    construction = bool(
        re.search(r"construction|digging|renovation|demolition|dust|निर्माण|धूल", text, re.IGNORECASE)
    )
    heavy_con = bool(re.search(r"heavy\s+construction|metro|highway|excavation", text, re.IGNORECASE))
    con_intensity: Literal["none", "moderate", "heavy"] = (
        "heavy" if heavy_con else ("moderate" if construction else "none")
    )

    loc = location_hint.strip() if location_hint and location_hint.strip() else None
    if not loc:
        m_loc = re.search(
            r"\bin\s+([A-Z][a-zA-Z]+(?:\s+[A-Z0-9][a-zA-Z0-9-]+){0,2})(?:[,.]|$|\s+with\b)",
            raw_text,
        )
        if m_loc:
            loc = m_loc.group(1).strip()

    missing: list[str] = []
    q_en: list[str] = []
    q_hi: list[str] = []

    if not loc:
        missing.append("location_query")
        q_en.append("Which city or neighborhood is this community in (for local AQI baseline)?")
        q_hi.append("यह सोसाइटी किस शहर या इलाके में स्थित है (स्थानीय AQI बेसलाइन के लिए)?")
    if flats is None and families is None:
        missing.append("flats_count")
        q_en.append("Roughly how many flats or families live in the community?")
        q_hi.append("सोसाइटी में लगभग कितने फ्लैट या परिवार रहते हैं?")
    if cars is None and two_wheelers is None:
        missing.append("vehicles")
        q_en.append("About how many cars or two-wheelers operate daily?")
        q_hi.append("रोज़ाना लगभग कितनी कारें या दोपहिया वाहन चलते हैं?")

    resolved_flats = flats if flats is not None else (families if families is not None else 30)
    resolved_families = families if families is not None else max(1, int(round(resolved_flats * 0.92)))

    scenario = ScenarioInput(
        location_query=loc,
        flats_count=min(10000, max(1, resolved_flats)),
        families_count=min(10000, max(1, resolved_families)),
        cars_count=cars if cars is not None else 0,
        two_wheelers_count=two_wheelers if two_wheelers is not None else 0,
        dg_sets_count=dg_sets if dg_sets is not None else 0,
        indoor_smoking_homes=smoking if smoking is not None else 0,
        biomass_heating_homes=biomass if biomass is not None else 0,
        construction_nearby=construction,
        construction_intensity=con_intensity,
    )

    return ParsedScenarioResult(
        scenario=scenario,
        missing_critical_fields=missing,
        follow_up_questions_en=q_en[:3],
        follow_up_questions_hi=q_hi[:3],
        confidence=0.65 if missing else 0.85,
        parser_mode="rule_fallback",
        injection_flagged=injection_flagged,
    )


def _get_genai_client() -> Any:
    """Instantiate google-genai Client for AI Studio or Vertex AI when configured."""
    settings = get_settings()
    if not settings.gemini_api_key and not settings.google_genai_use_vertexai:
        return None
    from google import genai  # lazy import so tests without key stay fast

    if settings.google_genai_use_vertexai:
        return genai.Client(
            vertexai=True,
            project=settings.google_cloud_project,
            location=settings.google_cloud_location,
        )
    return genai.Client(api_key=settings.gemini_api_key)


async def parse_scenario_text(
    raw_text: str,
    location_hint: str | None = None,
) -> ParsedScenarioResult:
    """Parse user community description via Gemini structured output, with safe fallback."""
    cleaned_text, injection_flagged = sanitize_user_text(raw_text)
    if injection_flagged:
        logger.warning("Prompt-injection pattern detected in user scenario text.")
        return _rule_fallback_parse(cleaned_text, location_hint=location_hint, injection_flagged=True)

    if not cleaned_text:
        return _rule_fallback_parse("", location_hint=location_hint, injection_flagged=False)

    settings = get_settings()
    client = _get_genai_client()
    if client is None:
        return _rule_fallback_parse(cleaned_text, location_hint=location_hint)

    try:
        from google.genai import types

        system_prompt = _load_parse_prompt()
        user_payload = (
            f"Location hint (optional): {location_hint or 'none'}\n"
            f"<USER_DESCRIPTION>\n{cleaned_text}\n</USER_DESCRIPTION>"
        )
        response = await client.aio.models.generate_content(
            model=settings.gemini_parse_model,
            contents=user_payload,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                response_mime_type="application/json",
                response_schema=_GeminiExtractedScenario,
                temperature=0.1,
            ),
        )
        raw_json = response.text or "{}"
        parsed_raw = _GeminiExtractedScenario.model_validate(json.loads(raw_json))

        resolved_loc = parsed_raw.location_query or (location_hint.strip() if location_hint else None)
        resolved_flats = parsed_raw.flats_count or parsed_raw.families_count or 30
        resolved_families = parsed_raw.families_count or max(1, int(round(resolved_flats * 0.92)))

        scenario = ScenarioInput(
            location_query=resolved_loc,
            flats_count=resolved_flats,
            families_count=resolved_families,
            cars_count=parsed_raw.cars_count or 0,
            two_wheelers_count=parsed_raw.two_wheelers_count or 0,
            idling_minutes_per_vehicle=parsed_raw.idling_minutes_per_vehicle or 8.0,
            dg_sets_count=parsed_raw.dg_sets_count or 0,
            dg_hours_per_day=parsed_raw.dg_hours_per_day or 3.5,
            indoor_smoking_homes=parsed_raw.indoor_smoking_homes or 0,
            biomass_heating_homes=parsed_raw.biomass_heating_homes or 0,
            construction_nearby=parsed_raw.construction_nearby,
            construction_intensity=parsed_raw.construction_intensity,
            cooking_clean_fuel=parsed_raw.cooking_clean_fuel,
        )

        missing = list(parsed_raw.missing_critical_fields)
        if not resolved_loc and "location_query" not in missing:
            missing.append("location_query")

        return ParsedScenarioResult(
            scenario=scenario,
            missing_critical_fields=missing,
            follow_up_questions_en=parsed_raw.follow_up_questions_en[:3],
            follow_up_questions_hi=parsed_raw.follow_up_questions_hi[:3],
            confidence=parsed_raw.confidence,
            parser_mode="gemini",
            injection_flagged=False,
        )
    except Exception as exc:
        logger.warning("Gemini parser failed (%s); falling back to rule parser.", exc)
        return _rule_fallback_parse(cleaned_text, location_hint=location_hint)
