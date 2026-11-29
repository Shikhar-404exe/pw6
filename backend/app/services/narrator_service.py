"""Grounded bilingual (EN/HI) narrator using Gemini stronger model + deterministic fallback."""

from __future__ import annotations

import json
import logging
from functools import lru_cache

from pydantic import BaseModel

from app.config import PROMPTS_DIR, get_settings
from app.schemas import (
    AirBaselineInfo,
    DeterministicSimulationResult,
    LanguageCode,
    NarrativeOutput,
)
from app.services.parser_service import _get_genai_client

logger = logging.getLogger(__name__)


class _GeminiNarrativeSchema(BaseModel):
    headline: str
    worst_case_summary: str
    avoidable_exit_summary: str
    tipping_warning: str


@lru_cache(maxsize=1)
def _load_narrate_prompt() -> str:
    return (PROMPTS_DIR / "narrate_premortem.v1.md").read_text(encoding="utf-8")


def _deterministic_narrative(
    sim: DeterministicSimulationResult,
    baseline: AirBaselineInfo,
    language: LanguageCode,
) -> NarrativeOutput:
    """Strictly grounded deterministic narration when Gemini is unconfigured or errors."""
    top_source = sim.source_breakdown[0] if sim.source_breakdown else None
    top_lever = sim.top_levers[0] if sim.top_levers else None
    yours, better = sim.comparison

    if language == "hi":
        top_src_txt = (
            f"सबसे बड़ा स्रोत {top_source.label_hi} ({top_source.share_percent}%) है"
            if top_source
            else ""
        )
        top_lev_txt = (
            f"सबसे बड़ा कदम: {top_lever.action_hi} ({top_lever.reduction_pm25_low}–{top_lever.reduction_pm25_high} µg/m³ की कमी)।"
            if top_lever
            else ""
        )
        sev_tip = next((t for t in sim.tipping_points if t.to_category == "Severe"), sim.tipping_points[-1])
        return NarrativeOutput(
            headline=f"{baseline.location_label}: बिना बदलाव के 24 घंटे का PM2.5 {sim.combined_pm25.low}–{sim.combined_pm25.high} µg/m³ ({sim.aqi_category_hi})",
            worst_case_summary=(
                f"यदि कोई बदलाव न किया जाए, तो समुदाय का अनुमानित PM2.5 स्तर {sim.combined_pm25.low}–{sim.combined_pm25.high} µg/m³ "
                f"(AQI {sim.aqi_range[0]}–{sim.aqi_range[1]}, {sim.aqi_category_hi}) रहेगा — जो लगभग "
                f"{sim.cigarette_equivalent_per_day.low}–{sim.cigarette_equivalent_per_day.high} सिगरेट/दिन के बराबर अनुमानित जोखिम है। "
                f"{top_src_txt}।"
            ),
            tipping_warning=sev_tip.trigger_hi,
            avoidable_exit_summary=(
                f"अच्छी खबर: इस प्रदूषण का {sim.avoidable_share_percent_low}–{sim.avoidable_share_percent_high}% हिस्सा टाला जा सकता है। "
                f"बेहतर आदतों के साथ समान आकार की सोसाइटी {better.pm25_low}–{better.pm25_high} µg/m³ ({better.category_hi}) तक आ सकती है "
                f"(बनाम {yours.pm25_low}–{yours.pm25_high} µg/m³)। {top_lev_txt}"
            ),
            mode="deterministic_fallback",
        )

    top_src_txt = (
        f"The largest share comes from {top_source.label_en} ({top_source.share_percent}%)"
        if top_source
        else ""
    )
    top_lev_txt = (
        f"Top lever: {top_lever.action_en} (cuts {top_lever.reduction_pm25_low}–{top_lever.reduction_pm25_high} µg/m³)."
        if top_lever
        else ""
    )
    sev_tip = next((t for t in sim.tipping_points if t.to_category == "Severe"), sim.tipping_points[-1])
    return NarrativeOutput(
        headline=f"{baseline.location_label}: Do-nothing 24h PM2.5 hits {sim.combined_pm25.low}–{sim.combined_pm25.high} µg/m³ ({sim.aqi_category})",
        worst_case_summary=(
            f"Under a do-nothing winter trajectory, community exposure reaches {sim.combined_pm25.low}–{sim.combined_pm25.high} µg/m³ "
            f"(AQI {sim.aqi_range[0]}–{sim.aqi_range[1]}, {sim.aqi_category}), roughly equivalent to "
            f"{sim.cigarette_equivalent_per_day.low}–{sim.cigarette_equivalent_per_day.high} cigarettes/day (population approximation). "
            f"{top_src_txt}."
        ),
        tipping_warning=sev_tip.trigger_en,
        avoidable_exit_summary=(
            f"Exit path: {sim.avoidable_share_percent_low}–{sim.avoidable_share_percent_high}% of this load is avoidable. "
            f"A same-size community with cleaner habits drops to {better.pm25_low}–{better.pm25_high} µg/m³ ({better.category}) "
            f"vs {yours.pm25_low}–{yours.pm25_high} µg/m³. {top_lev_txt}"
        ),
        mode="deterministic_fallback",
    )


async def narrate_simulation(
    sim: DeterministicSimulationResult,
    baseline: AirBaselineInfo,
    language: LanguageCode,
) -> NarrativeOutput:
    """Narrate deterministic numbers using Gemini stronger model, with grounded fallback."""
    settings = get_settings()
    client = _get_genai_client()
    if client is None:
        return _deterministic_narrative(sim, baseline, language)

    # Compact grounded payload (no raw uncomputed guesses)
    grounded_payload = {
        "target_language": language,
        "location": baseline.location_label,
        "baseline_mode": baseline.source_mode,
        "combined_pm25": sim.combined_pm25.model_dump(),
        "indoor_pm25": sim.indoor_pm25.model_dump(),
        "outdoor_pm25": sim.outdoor_pm25.model_dump(),
        "aqi_range": sim.aqi_range,
        "aqi_category": sim.aqi_category if language == "en" else sim.aqi_category_hi,
        "cigarette_equivalent_per_day": sim.cigarette_equivalent_per_day.model_dump(),
        "top_sources": [
            {
                "label": s.label_en if language == "en" else s.label_hi,
                "share_percent": s.share_percent,
                "pm25_low": s.pm25_low,
                "pm25_high": s.pm25_high,
                "assumption": s.assumption,
            }
            for s in sim.source_breakdown[:4]
        ],
        "tipping_points": [t.model_dump() for t in sim.tipping_points],
        "avoidable_share_percent": {
            "low": sim.avoidable_share_percent_low,
            "high": sim.avoidable_share_percent_high,
        },
        "top_levers": [
            {
                "title": lv.title_en if language == "en" else lv.title_hi,
                "action": lv.action_en if language == "en" else lv.action_hi,
                "reduction_pm25_low": lv.reduction_pm25_low,
                "reduction_pm25_high": lv.reduction_pm25_high,
                "reduction_percent_of_total": lv.reduction_percent_of_total,
            }
            for lv in sim.top_levers
        ],
        "comparison": [c.model_dump() for c in sim.comparison],
    }

    try:
        from google.genai import types

        response = await client.aio.models.generate_content(
            model=settings.gemini_narrate_model,
            contents=(
                f"Target language: {language}\n"
                f"<COMPUTED_JSON>\n{json.dumps(grounded_payload, ensure_ascii=False)}\n</COMPUTED_JSON>"
            ),
            config=types.GenerateContentConfig(
                system_instruction=_load_narrate_prompt(),
                response_mime_type="application/json",
                response_schema=_GeminiNarrativeSchema,
                temperature=0.2,
            ),
        )
        parsed = _GeminiNarrativeSchema.model_validate(json.loads(response.text or "{}"))
        return NarrativeOutput(
            headline=parsed.headline,
            worst_case_summary=parsed.worst_case_summary,
            avoidable_exit_summary=parsed.avoidable_exit_summary,
            tipping_warning=parsed.tipping_warning,
            mode="gemini",
        )
    except Exception as exc:
        logger.warning("Gemini narrator failed (%s); using grounded deterministic fallback.", exc)
        return _deterministic_narrative(sim, baseline, language)
