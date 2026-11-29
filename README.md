# Worst-Case Air — Urban Winter Smog Pre-Mortem Simulator (PromptWar Challenge 6)

**Live Demo:** https://pw6-five.vercel.app

**Worst-Case Air** is a GenAI-powered urban air-quality pre-mortem assistant built for **Google PromptWar Challenge 6 (Urban Air Quality Assistant)**. Families and Resident Welfare Associations (RWAs) describe their apartment society or street in plain English or Hindi (`हिन्दी`), inspect the **do-nothing / worst-case** winter smog outcome first, and immediately unlock the **avoidable share (%)**, top 3 low-emission levers, indoor air quality actions, and a side-by-side comparison (*Your Society* vs. *Same Size, Better Habits*).

> **Core Architecture Rule:** The LLM **never invents numbers**. All PM2.5 uncertainty ranges, source shares, cigarette-equivalent approximations, tipping points, and lever reductions are computed deterministically from [`data/emission_factors.json`](data/emission_factors.json). Gemini (`google-genai` SDK) handles only structured natural-language parsing (`gemini-2.5-flash`) and grounded bilingual narration (`gemini-2.5-pro`).

---

## Evaluation Focus Areas & Implementation Map

| Criterion | How It Is Addressed | Key Files |
|---|---|---|
| **Problem Statement Alignment** | Plain-language EN/HI community intake; negative-first do-nothing PM2.5 ranges; source-share donut; `~22 µg/m³ ≈ 1 cigarette` approximation; `Poor → Severe` tipping points; 30-day trajectory; mandatory avoidable share + top 3 levers + side-by-side compare; non-medical disclaimer | [`backend/app/services/emission_model.py`](backend/app/services/emission_model.py), [`web/src/engine/emissionModel.ts`](web/src/engine/emissionModel.ts), [`data/emission_factors.json`](data/emission_factors.json) |
| **Code Quality** | Modular FastAPI services, small single-purpose emission helpers, typed Pydantic v2 schemas, strict TypeScript (`tsc -b`), `ruff`, `oxlint`, CI workflow, and versioned prompts in `/prompts` | [`backend/app/services/emission_model.py`](backend/app/services/emission_model.py), [`backend/app/schemas.py`](backend/app/schemas.py), [`web/src/engine/emissionModel.ts`](web/src/engine/emissionModel.ts), [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| **Security** | Prompt-injection regex detection & input sanitization before LLM calls; Pydantic v2 field bounds (`max_length=2000`, non-negative counts); bounded sliding-window rate limiting (`429`); strict security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`); API keys strictly server-side via `X-Goog-Api-Key` / env vars (never in client storage or URLs) | [`backend/app/main.py`](backend/app/main.py), [`backend/app/services/parser_service.py`](backend/app/services/parser_service.py), [`vercel.json`](vercel.json), [`backend/tests/test_security.py`](backend/tests/test_security.py) |
| **Efficiency** | `@lru_cache` on emission factors, prompts, and settings; shared pooled `httpx.AsyncClient` (`Limits(max_connections=20)`) with 10-minute TTL baseline cache; `useMemo` on SVG chart paths; lightweight Vite bundle (~90 kB gzipped JS) | [`backend/app/services/air_quality_service.py`](backend/app/services/air_quality_service.py), [`web/src/components/SourceChannels.tsx`](web/src/components/SourceChannels.tsx), [`web/src/components/ExposureTimeline.tsx`](web/src/components/ExposureTimeline.tsx) |
| **Testing** | 20 backend `pytest` tests (emission math, parser guardrails, mocked Gemini/Air Quality + TTL cache, rate limit & security headers) + `ruff`; 5 `vitest` tests + `oxlint` + `tsc -b`; Playwright + `axe-core` E2E; automated GitHub Actions CI | [`backend/tests/`](backend/tests/), [`web/src/App.test.tsx`](web/src/App.test.tsx), [`web/src/engine/browserServices.test.ts`](web/src/engine/browserServices.test.ts), [`tests/e2e/smoke.spec.ts`](tests/e2e/smoke.spec.ts) |
| **Accessibility** | Skip-to-main-telemetry link; `aria-live="polite"` status announcements; semantic landmarks & `aria-pressed` toggles; WCAG 2.1 AA high-contrast palette; `>=44px` mobile touch targets; `prefers-reduced-motion` support; automated `axe-core` audit (0 violations) | [`web/src/App.tsx`](web/src/App.tsx), [`web/src/index.css`](web/src/index.css), [`web/src/components/TopBar.tsx`](web/src/components/TopBar.tsx) |

---

## Architecture

```mermaid
flowchart LR
    U["User Plain Text (EN / HI)"] --> P["Gemini Fast Parser\n(gemini-2.5-flash + JSON Schema)\n+ Prompt-Injection Guardrails"]
    P -->|Missing critical fields?| F["Follow-Up Drawer\n(City / Flats / Vehicles)"]
    P --> G["Google Maps Geocoding / Places\n+ Google Air Quality API\n(Local Ambient Baseline)"]
    P --> M["Deterministic Emission Model\n(data/emission_factors.json)"]
    G --> M
    M --> N["Gemini Grounded Narrator\n(gemini-2.5-pro · EN / हिन्दी)"]
    M --> UI["React + Vite Telemetry UI\n(VECTRA Dark-Amber Chassis)"]
    N --> UI
```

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
│   │   ├── main.py                # FastAPI app, security headers, rate limiter, SPA serving
│   │   ├── config.py              # Env-based settings (never hardcodes keys)
│   │   ├── schemas.py             # Pydantic v2 contracts & validation
│   │   ├── routers/simulate.py    # /api/health, /api/factors, /api/places/autocomplete, /api/simulate
│   │   └── services/              # emission_model.py, parser_service.py, air_quality_service.py, narrator_service.py
│   └── tests/                     # test_emission_model.py, test_parser_guardrails.py, test_api.py, test_security.py
├── web/                           # React 19 + TypeScript + Vite + Tailwind v4 UI + deterministic demo engine
├── tests/e2e/smoke.spec.ts        # Playwright + @axe-core/playwright accessibility & responsive checks
├── vercel.json                    # Vercel Vite build, security headers & SPA rewrite config
└── docs/demo-script.md            # 2-minute live walkthrough script
```

---

## Local Setup & Verification

### 1. Environment Configuration
```powershell
Copy-Item .env.example .env
# Optional: set GEMINI_API_KEY and GOOGLE_MAPS_API_KEY in .env
# Without keys, the app runs honestly in deterministic/regional-fallback mode.
```

### 2. Backend Tests & Linting (`pytest` + `ruff`)
```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Push-Location backend
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Build, Lint & Unit Tests (`oxlint` + `tsc` + `vitest`)
```powershell
Push-Location web
npm install
npm run lint
npm run build
npm run test
npm run dev
```

### 4. End-to-End & Accessibility (`Playwright` + `axe-core`)
```powershell
npm install
npx playwright test
```

---

## Deploy to Vercel

[`vercel.json`](vercel.json) builds `web/` (`cd web && npm install && npm run build`) and serves `web/dist` with SPA rewrites and security headers:

```powershell
npx vercel --prod --yes
```

---

## Limitations & Transparency

- **Estimates, Not Medical Advice:** Outputs are community-level exposure estimates for civic awareness and habit planning, not clinical or regulatory measurements.
- **Documented Assumptions:** Community-scale courtyard dispersion factors (vehicles, DG sets, wood/coal fires, adjacent construction) are explicitly flagged as `ASSUMPTION` in [`data/emission_factors.json`](data/emission_factors.json) and in the UI.
- **Cigarette Equivalence:** Uses the widely cited `~22 µg/m³ 24h PM2.5 ≈ 1 cigarette/day` population-risk approximation (Berkeley Earth heuristic), clearly labeled as an approximation.
