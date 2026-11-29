"""Google Maps (Geocoding / Places Autocomplete) & Google Air Quality API integration with pooling and TTL caching."""

from __future__ import annotations

import logging
import time
from typing import Any

import httpx

from app.config import get_settings
from app.schemas import AirBaselineInfo
from app.services.emission_model import load_emission_factors

logger = logging.getLogger(__name__)

GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
PLACES_AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete"
AIR_QUALITY_URL = "https://airquality.googleapis.com/v1/currentConditions:lookup"

_http_client: httpx.AsyncClient | None = None
_baseline_cache: dict[str, tuple[float, AirBaselineInfo]] = {}
_CACHE_TTL_SECONDS = 600.0
_CACHE_MAX_ENTRIES = 128


def _get_http_client() -> httpx.AsyncClient:
    """Return a shared connection-pooled AsyncClient."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(
            timeout=7.0,
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
        )
    return _http_client


async def close_http_client() -> None:
    """Close shared AsyncClient cleanly during application shutdown."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
        _http_client = None


def fallback_baseline(location_label: str | None = None, reason: str = "unconfigured") -> AirBaselineInfo:
    """Honest regional winter fallback when Google Maps / Air Quality APIs are unavailable."""
    factors = load_emission_factors()
    fb = factors["fallback_regional_baseline"]
    label = location_label.strip() if location_label and location_label.strip() else "North India Urban Winter (Fallback)"

    if reason == "unconfigured":
        note_en = (
            "Google Air Quality API key not configured — using illustrative North Indian winter "
            f"baseline ({fb['low']}–{fb['high']} µg/m³)."
        )
        note_hi = (
            "Google Air Quality API कुंजी सेट नहीं है — उत्तर भारत की सर्दियों का अनुमानित बेसलाइन "
            f"({fb['low']}–{fb['high']} µg/m³) उपयोग किया गया है।"
        )
    else:
        note_en = (
            "Live Air Quality lookup unavailable right now — using regional winter fallback "
            f"({fb['low']}–{fb['high']} µg/m³)."
        )
        note_hi = (
            "लाइव Air Quality डेटा अभी उपलब्ध नहीं है — क्षेत्रीय सर्दी का बेसलाइन "
            f"({fb['low']}–{fb['high']} µg/m³) उपयोग किया गया है।"
        )

    return AirBaselineInfo(
        location_label=label,
        latitude=None,
        longitude=None,
        ambient_pm25_low=float(fb["low"]),
        ambient_pm25_mid=float(fb["value"]),
        ambient_pm25_high=float(fb["high"]),
        live_aqi=None,
        source_mode="regional_fallback",
        note_en=note_en,
        note_hi=note_hi,
    )


async def autocomplete_places(query: str) -> list[dict[str, str]]:
    """Query Google Places Autocomplete (New) for city/society suggestions."""
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []
    settings = get_settings()
    if not settings.google_maps_api_key:
        presets = [
            "Gurugram Sector 56, Haryana",
            "Dwarka Sector 12, New Delhi",
            "Noida Sector 62, Uttar Pradesh",
            "Indirapuram, Ghaziabad",
            "Gomti Nagar, Lucknow",
            "Kankarbagh, Patna",
        ]
        return [
            {"description": p, "place_id": f"preset-{idx}"}
            for idx, p in enumerate(presets)
            if cleaned.lower() in p.lower()
        ][:5]

    try:
        client = _get_http_client()
        resp = await client.post(
            PLACES_AUTOCOMPLETE_URL,
            headers={
                "X-Goog-Api-Key": settings.google_maps_api_key,
                "Content-Type": "application/json",
            },
            json={"input": cleaned, "includedRegionCodes": ["in"]},
        )
        resp.raise_for_status()
        data = resp.json()
        out: list[dict[str, str]] = []
        for item in data.get("suggestions", [])[:5]:
            pred = item.get("placePrediction") or {}
            text_obj = pred.get("text") or {}
            desc = text_obj.get("text")
            pid = pred.get("placeId")
            if desc:
                out.append({"description": desc, "place_id": pid or desc})
        return out
    except Exception as exc:
        logger.warning("Places autocomplete failed: %s", exc)
        return []


async def fetch_air_baseline(location_query: str | None) -> AirBaselineInfo:
    """Resolve location via Google Geocoding and fetch live PM2.5 via Google Air Quality API with 10-min TTL cache."""
    settings = get_settings()
    if not settings.google_maps_api_key or not location_query or not location_query.strip():
        return fallback_baseline(location_query, reason="unconfigured")

    cache_key = location_query.strip().lower()
    now = time.monotonic()
    cached = _baseline_cache.get(cache_key)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    try:
        client = _get_http_client()
        geo_resp = await client.get(
            GEOCODE_URL,
            params={"address": location_query.strip(), "key": settings.google_maps_api_key},
        )
        geo_resp.raise_for_status()
        geo_data = geo_resp.json()
        results = geo_data.get("results") or []
        if not results:
            return fallback_baseline(location_query, reason="api_empty")

        top = results[0]
        loc = top["geometry"]["location"]
        lat = float(loc["lat"])
        lng = float(loc["lng"])
        formatted_addr = str(top.get("formatted_address") or location_query.strip())

        aq_resp = await client.post(
            AIR_QUALITY_URL,
            headers={
                "X-Goog-Api-Key": settings.google_maps_api_key,
                "Content-Type": "application/json",
            },
            json={
                "location": {"latitude": lat, "longitude": lng},
                "extraComputations": ["POLLUTANT_CONCENTRATION", "LOCAL_AQI"],
                "languageCode": "en",
            },
        )
        aq_resp.raise_for_status()
        aq_data: dict[str, Any] = aq_resp.json()

        pm25_val: float | None = None
        for pol in aq_data.get("pollutants", []):
            if pol.get("code") == "pm25":
                conc = pol.get("concentration") or {}
                if "value" in conc:
                    pm25_val = float(conc["value"])
                    break

        live_aqi: int | None = None
        for idx in aq_data.get("indexes", []):
            if "aqi" in idx:
                live_aqi = int(idx["aqi"])
                break

        if pm25_val is None:
            return fallback_baseline(formatted_addr, reason="api_missing_pm25")

        baseline = AirBaselineInfo(
            location_label=formatted_addr,
            latitude=lat,
            longitude=lng,
            ambient_pm25_low=round(max(5.0, pm25_val * 0.88), 1),
            ambient_pm25_mid=round(pm25_val, 1),
            ambient_pm25_high=round(pm25_val * 1.12, 1),
            live_aqi=live_aqi,
            source_mode="google_air_quality",
            note_en=f"Live ambient PM2.5 from Google Air Quality API near {formatted_addr} (±12% spatial band).",
            note_hi=f"{formatted_addr} के पास Google Air Quality API से प्राप्त लाइव PM2.5 (±12% क्षेत्रीय अंतर के साथ)।",
        )

        if len(_baseline_cache) >= _CACHE_MAX_ENTRIES:
            oldest_key = next(iter(_baseline_cache))
            _baseline_cache.pop(oldest_key, None)
        _baseline_cache[cache_key] = (now, baseline)
        return baseline
    except Exception as exc:
        logger.warning("Google Air Quality lookup failed (%s); using regional fallback.", exc)
        return fallback_baseline(location_query, reason="api_error")
