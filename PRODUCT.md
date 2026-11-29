# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Worst-Case Air is a responsive web application (React + TypeScript + Vite) structured alongside a Python FastAPI backend (`backend/`) mirroring the `PWC5` layout and deployed on **Vercel** as a deterministic demo simulation MVP.

## Stack

- **Web:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, custom SVG telemetry visualizations, browser-side deterministic simulation engine (`data/emission_factors.json`).
- **Backend:** Python, FastAPI, Pydantic v2, `google-genai` SDK, `httpx` (Google Maps Places/Geocoding + Google Air Quality API), deterministic PM2.5 simulation engine.
- **Infra:** Vercel (`web/dist` production deployment) + GitHub (`Shikhar-404exe/pw6`).

## Users

- **Primary:** Urban families, RWAs, and community coordinators in pollution-prone cities (e.g., Delhi-NCR, Lucknow, Kanpur, Patna) facing severe winter smog who want concrete, blame-free evidence of what drives their local air load and how to cut it.

## Product Purpose

**Worst-Case Air** is a GenAI-powered urban air-quality "pre-mortem" simulator.

Users describe their society or neighborhood in plain English or Hindi. The app first computes the **DO-NOTHING / WORST-CASE** winter smog outcome (estimated PM2.5 range, source-share breakdown, cigarette-equivalent approximation, tipping points from Poor to Severe, and 30-day cumulative exposure), and then reveals the **AVOIDABLE SHARE (%)** alongside the top community levers and a side-by-side comparison (*Your Society* vs. *Same Size, Better Habits*).

## Product Principles

1. **Deterministic math, LLM-narrated prose.** All PM2.5 estimates, uncertainty ranges, shares, and lever reductions are computed in Python using `/data/emission_factors.json`. Gemini parses natural language into structured JSON and narrates computed numbers without ever inventing figures.
2. **Doom with an exit.** Negative first so urgency is clear, immediately followed by the avoidable share and actionable levers.
3. **Blame-free community framing.** Totals and shares are reported by source across the community, never singling out households.
4. **Honest assumptions & graceful fallbacks.** Factors without strong literature citations are flagged as assumptions in the UI. Unconfigured API keys clearly label fallback/baseline mode without failing.
5. **Bilingual parity.** Full English and Hindi (`हिन्दी`) support across UI chrome and Gemini narration.

## Accessibility & Inclusion

- WCAG 2.1 AA contrast on the dark obsidian + amber laboratory palette.
- Full keyboard operability, semantic HTML, ARIA labels, and visible focus indicators.
- `prefers-reduced-motion` respected across all animations and SVG gauges.
- Mobile-first responsive from 360px through 1440px+.
- Clear disclaimer: informational estimates, not medical advice.
