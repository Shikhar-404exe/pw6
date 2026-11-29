"""Security, input-validation, header, and rate-limit tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import main as main_mod

client = TestClient(main_mod.app)


def test_security_headers_and_no_secret_leakage() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    body = resp.json()
    assert "client" not in body
    assert "gemini_api_key" not in body
    assert "google_maps_api_key" not in body


def test_rejects_oversized_raw_text_and_invalid_counts() -> None:
    oversized = client.post("/api/simulate", json={"raw_text": "x" * 2500})
    assert oversized.status_code == 422

    negative = client.post(
        "/api/simulate",
        json={
            "raw_text": "test",
            "scenario_override": {"flats_count": 0, "cars_count": -5},
        },
    )
    assert negative.status_code == 422


def test_rate_limit_enforced_per_ip(monkeypatch) -> None:
    main_mod._request_buckets.clear()
    monkeypatch.setattr(main_mod.settings, "rate_limit_per_minute", 2)

    payload = {"raw_text": "30 flats, 10 cars in Delhi", "language": "en"}
    assert client.post("/api/simulate", json=payload).status_code == 200
    assert client.post("/api/simulate", json=payload).status_code == 200
    blocked = client.post("/api/simulate", json=payload)
    assert blocked.status_code == 429
    main_mod._request_buckets.clear()
