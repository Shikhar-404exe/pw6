"""Integration tests for FastAPI endpoints and graceful fallbacks."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "nominal"
    assert "gemini_configured" in data
    assert "maps_air_configured" in data


def test_simulate_english_and_hindi() -> None:
    payload = {
        "raw_text": "society with 30 flats, 45 cars, 28 families, 6 smoke indoors, 2 DG sets, wood heating in 3 homes, construction next door",
        "location_query": "Gurugram Sector 56",
        "language": "hi",
    }
    resp = client.post("/api/simulate", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["baseline"]["source_mode"] in ("google_air_quality", "regional_fallback")
    assert body["simulation"]["avoidable_share_percent_mid"] > 0
    assert len(body["simulation"]["top_levers"]) == 3
    assert len(body["simulation"]["timeline_30d"]) == 30
    assert body["narrative"]["worst_case_summary"]
    assert body["narrative"]["avoidable_exit_summary"]


def test_places_autocomplete_fallback() -> None:
    resp = client.get("/api/places/autocomplete", params={"q": "Guru"})
    assert resp.status_code == 200
    assert "suggestions" in resp.json()
