# Worst-Case Air — Urban Winter Smog Pre-Mortem Simulator

**Worst-Case Air** is a GenAI-powered urban air-quality pre-mortem assistant built for Google Prompt War Challenge 6. Families and Resident Welfare Associations (RWAs) describe their community in plain English or Hindi, inspect the **do-nothing / worst-case** winter smog trajectory first, and immediately unlock the **avoidable share** and top blame-free community levers.

---

## Problem & Solution

During severe North Indian winter smog episodes, residents often feel helpless because air quality warnings report only city-wide averages without connecting neighborhood habits (DG sets, gate idling, courtyard wood/coal fires, indoor smoking, nearby construction) to personal daily exposure.

**Worst-Case Air** flips the workflow into a blame-free **pre-mortem**:
1. **Negative First (Do-Nothing Outlook):** Computes 24h combined PM2.5 uncertainty ranges (`µg/m³`), India CPCB AQI category, `~22 µg/m³ ≈ 1 cigarette/day` approximation, source-share percentages, tipping points (`Poor → Very Poor → Severe`), and a 30-day cumulative trajectory.
2. **Then the Exit (Avoidable Share):** Reveals what percentage of the community load is avoidable, ranks the top 3 actionable levers, and compares **Your Society** side-by-side with **Same Size, Better Habits**.

> **Core Architecture Rule:** The LLM **never invents numbers**. All PM2.5 ranges, shares, tipping gaps, and lever reductions are computed deterministically in Python from [`data/emission_factors.json`](data/emission_factors.json). Gemini (`google-genai` SDK) only parses natural language into validated JSON and narrates computed results in English or Hindi (`हिन्दी`).

---

## Architecture

```mermaid
flowchart LR
    U["User Plain Text (EN / HI)"] --> P["Gemini Fast Parser\n(gemini-2.5-flash + JSON Schema)\n+ Prompt-Injection Guardrails"]
    P -->|Missing critical fields?| F["Follow-Up Drawer\n(City / Flats / Vehicles)"]
    P --> G["Google Maps Geocoding / Places\n+ Google Air Quality API\n(Local Ambient Baseline)"]
    P --> M["Deterministic Python Emission Model\n(data/emission_factors.json)"]
    G --> M
    M --> N["Gemini Grounded Narrator\n(gemini-2.5-pro · EN / हिन्दी)"]
    M --> UI["React + Vite Telemetry UI\n(VECTRA Dark-Amber Chassis)"]
    N --> UI
```

---

## Google-Only Stack

- **LLM (`google-genai` SDK):** `gemini-2.5-flash` (structured JSON parsing) + `gemini-2.5-pro` (bilingual grounded narration), supporting AI Studio API key or Vertex AI ADC.
- **Location & Baseline:** Google Maps Platform (Geocoding + Places Autocomplete) & Google Air Quality API (`currentConditions:lookup`).
- **Backend:** Python 3.12+ / FastAPI / Pydantic v2 with sliding-window rate limiting and graceful deterministic fallbacks when API keys are unconfigured.
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (custom SVG donut, 30-day exposure chart, CPCB AQI spectrum, Nixie-inspired telemetry readout, `EN / हिन्दी` toggle).
- **Hosting & CI/CD:** Google Cloud Run + Cloud Build + Secret Manager (project `burnished-block-516205-i2`).

---

## Repository Structure

```text
pw6/
├── data/emission_factors.json     # PM2.5 factors, ranges, citations, assumption flags
├── prompts/
│   ├── parse_scenario.v1.md       # Versioned parser prompt + injection guardrails
│   └── narrate_premortem.v1.md    # Versioned bilingual grounded narrator prompt
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI app, rate limiter, SPA static serving
│   │   ├── config.py              # Env-based settings (never hardcodes keys)
│   │   ├── schemas.py             # Pydantic v2 contracts
│   │   ├── routers/simulate.py    # /api/health, /api/factors, /api/places/autocomplete, /api/simulate
│   │   └── services/              # emission_model.py, parser_service.py, air_quality_service.py, narrator_service.py
│   └── tests/                     # pytest unit & API tests
├── web/                           # React + TypeScript + Vite + Tailwind v4 UI
├── tests/e2e/smoke.spec.ts        # Playwright + @axe-core/playwright accessibility & responsive checks
├── Dockerfile                     # Multi-stage build (Vite dist + FastAPI)
├── cloudbuild.yaml                # Cloud Build -> Artifact Registry -> Cloud Run
└── docs/demo-script.md            # 2-minute live walkthrough script
```

---

## Local Setup & Verification

### 1. Configure Environment
```powershell
Copy-Item .env.example .env
# Optional: fill GEMINI_API_KEY and GOOGLE_MAPS_API_KEY in .env
# Without keys, the app runs honestly in deterministic/regional-fallback mode.
```

### 2. Backend (FastAPI + Pytest + Ruff)
```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Push-Location backend
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (React + Vite + Vitest + Oxlint)
```powershell
Push-Location web
npm install
npm run lint
npm run build
npm run test
npm run dev
```

### 4. End-to-End & Accessibility (Playwright + axe-core)
```powershell
npm install
npx playwright test
```

---

## Deploy to Google Firebase Hosting or Cloud Run (`burnished-block-516205-i2`)

### Option A: Firebase Hosting (Spark Free Plan — No Billing Account Required)
`web/` mirrors the deterministic engine from `data/emission_factors.json` and supports optional session-only Google AI Studio / Maps API keys in the browser when hosted statically:

```powershell
Push-Location web ; npm run build ; Pop-Location
firebase login
firebase deploy --only hosting
```

### Option B: Google Cloud Run (Full FastAPI + Secret Manager + SPA)
Requires an active GCP billing account linked to `burnished-block-516205-i2`:

```powershell
gcloud config set project burnished-block-516205-i2

# Enable required Google Cloud services
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com airquality.googleapis.com geocoding-backend.googleapis.com places-backend.googleapis.com --quiet

# Store API keys in Secret Manager (never commit keys)
# echo -n "YOUR_GEMINI_KEY" | gcloud secrets create gemini-api-key --data-file=-
# echo -n "YOUR_MAPS_KEY" | gcloud secrets create google-maps-api-key --data-file=-

# Build & deploy directly from source
gcloud run deploy worst-case-air --source . --region asia-south1 --allow-unauthenticated --quiet
```

---

## Demo Script

See [`docs/demo-script.md`](docs/demo-script.md) for the step-by-step 2-minute demo flow.

---

## Limitations & Transparency

- **Estimates, Not Medical Advice:** Outputs are community-level exposure estimates for civic awareness and habit planning, not clinical or regulatory measurements.
- **Documented Assumptions:** Community-scale courtyard dispersion factors (vehicles, DG sets, wood/coal fires, adjacent construction) are explicitly flagged as `ASSUMPTION` in [`data/emission_factors.json`](data/emission_factors.json) and in the UI.
- **Cigarette Equivalence:** Uses the widely cited `~22 µg/m³ 24h PM2.5 ≈ 1 cigarette/day` population-risk approximation (Berkeley Earth heuristic), clearly labeled as an approximation.
