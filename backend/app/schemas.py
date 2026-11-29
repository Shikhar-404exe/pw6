"""Pydantic v2 schemas for Worst-Case Air API, parser, and deterministic model."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, ValidationInfo, field_validator

LanguageCode = Literal["en", "hi"]


class ScenarioInput(BaseModel):
    """Structured community scenario passed to the deterministic emission engine."""

    location_query: str | None = Field(
        default=None,
        max_length=160,
        description="City, neighborhood, or landmark for Google Geocoding + Air Quality lookup.",
    )
    flats_count: int = Field(default=30, ge=1, le=10000)
    families_count: int = Field(default=28, ge=1, le=10000)
    cars_count: int = Field(default=0, ge=0, le=20000)
    two_wheelers_count: int = Field(default=0, ge=0, le=20000)
    idling_minutes_per_vehicle: float = Field(default=8.0, ge=0.0, le=120.0)
    dg_sets_count: int = Field(default=0, ge=0, le=200)
    dg_hours_per_day: float = Field(default=3.5, ge=0.0, le=24.0)
    indoor_smoking_homes: int = Field(default=0, ge=0, le=10000)
    biomass_heating_homes: int = Field(default=0, ge=0, le=10000)
    construction_nearby: bool = Field(default=False)
    construction_intensity: Literal["none", "moderate", "heavy"] = Field(default="none")
    cooking_clean_fuel: bool = Field(default=True)
    window_sealing_hours: float = Field(default=8.0, ge=0.0, le=24.0)

    @field_validator("construction_intensity")
    @classmethod
    def sync_construction(
        cls,
        v: Literal["none", "moderate", "heavy"],
        info: ValidationInfo,
    ) -> Literal["none", "moderate", "heavy"]:
        if info.data.get("construction_nearby") and v == "none":
            return "moderate"
        return v


class ParsedScenarioResult(BaseModel):
    """Structured output returned by the Gemini parser (plus deterministic fallback)."""

    scenario: ScenarioInput
    missing_critical_fields: list[str] = Field(default_factory=list)
    follow_up_questions_en: list[str] = Field(default_factory=list)
    follow_up_questions_hi: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.8, ge=0.0, le=1.0)
    parser_mode: Literal["gemini", "rule_fallback"] = "rule_fallback"
    injection_flagged: bool = False


class RangeMetric(BaseModel):
    """A numeric metric expressed strictly as an uncertainty band."""

    low: float
    mid: float
    high: float
    unit: str


class SourceContribution(BaseModel):
    """Single pollution source slice in the community breakdown."""

    id: str
    label_en: str
    label_hi: str
    pm25_low: float
    pm25_mid: float
    pm25_high: float
    share_percent: float
    avoidable_share_of_source_percent: float
    citation: str
    assumption: bool


class WorseningScenario(BaseModel):
    """Delta impact of adding one more common winter stressor."""

    id: str
    title_en: str
    title_hi: str
    delta_pm25_low: float
    delta_pm25_high: float
    projected_pm25_low: float
    projected_pm25_high: float
    new_category: str
    new_category_hi: str
    crosses_severe: bool


class TippingPoint(BaseModel):
    """Threshold transition analysis (e.g., Poor -> Very Poor -> Severe)."""

    from_category: str
    to_category: str
    to_category_hi: str
    threshold_pm25: float
    gap_to_threshold_pm25: float
    already_crossed: bool
    trigger_en: str
    trigger_hi: str


class TimelinePoint(BaseModel):
    """One day on the 30-day winter cumulative exposure curve."""

    day: int
    do_nothing_pm25_low: float
    do_nothing_pm25_mid: float
    do_nothing_pm25_high: float
    avoidable_pm25_low: float
    avoidable_pm25_mid: float
    avoidable_pm25_high: float
    cumulative_cigarettes_do_nothing: float
    cumulative_cigarettes_avoidable: float


class AvoidableLever(BaseModel):
    """Ranked community action with deterministic PM2.5 reduction."""

    source_id: str
    title_en: str
    title_hi: str
    action_en: str
    action_hi: str
    reduction_pm25_low: float
    reduction_pm25_high: float
    reduction_percent_of_total: float
    assumption: bool


class ComparisonSnapshot(BaseModel):
    """Side-by-side comparison: Your Society vs Same Size, Better Habits."""

    label_en: str
    label_hi: str
    pm25_low: float
    pm25_high: float
    aqi_low: int
    aqi_high: int
    category: str
    category_hi: str
    cigarettes_per_day_low: float
    cigarettes_per_day_high: float
    days_in_severe_out_of_30: int


class AirBaselineInfo(BaseModel):
    """Local ambient baseline fetched from Google Air Quality API or fallback."""

    location_label: str
    latitude: float | None = None
    longitude: float | None = None
    ambient_pm25_low: float
    ambient_pm25_mid: float
    ambient_pm25_high: float
    live_aqi: int | None = None
    source_mode: Literal["google_air_quality", "regional_fallback"]
    note_en: str
    note_hi: str


class DeterministicSimulationResult(BaseModel):
    """Full deterministic pre-mortem output — zero LLM-invented numbers."""

    indoor_pm25: RangeMetric
    outdoor_pm25: RangeMetric
    combined_pm25: RangeMetric
    aqi_range: tuple[int, int]
    aqi_category: str
    aqi_category_hi: str
    cigarette_equivalent_per_day: RangeMetric
    cigarette_note: str
    source_breakdown: list[SourceContribution]
    worsening_scenarios: list[WorseningScenario]
    tipping_points: list[TippingPoint]
    timeline_30d: list[TimelinePoint]
    avoidable_share_percent_low: float
    avoidable_share_percent_high: float
    avoidable_share_percent_mid: float
    top_levers: list[AvoidableLever]
    comparison: tuple[ComparisonSnapshot, ComparisonSnapshot]
    has_assumptions: bool
    disclaimer_en: str
    disclaimer_hi: str


class SimulateRequest(BaseModel):
    """API request accepting either plain-language text or structured scenario fields."""

    raw_text: str = Field(default="", max_length=2000)
    location_query: str | None = Field(default=None, max_length=160)
    language: LanguageCode = "en"
    scenario_override: ScenarioInput | None = None


class NarrativeOutput(BaseModel):
    """Bilingual grounded narration produced by Gemini (or deterministic fallback)."""

    headline: str
    worst_case_summary: str
    avoidable_exit_summary: str
    tipping_warning: str
    mode: Literal["gemini", "deterministic_fallback"]


class SimulateResponse(BaseModel):
    """Unified simulation payload returned to the React frontend."""

    parsed: ParsedScenarioResult
    baseline: AirBaselineInfo
    simulation: DeterministicSimulationResult
    narrative: NarrativeOutput
    needs_followup: bool
