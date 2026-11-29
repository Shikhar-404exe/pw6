# Design System — Worst-Case Air (VECTRA Laboratory Telemetry)

## Visual World & Mode

- **Mode:** `Operate` (diagnostic telemetry simulator) with `Persuade` clarity at the hero readout.
- **Reference Inspiration:** VECTRA Laboratory Counter — dark matte hardware chassis, 1px hairline grid dividers, corner ticks, glowing amber nixie/segmented numerals for worst-case telemetry, and muted emerald exclusively for nominal/avoidable-exit indicators.

## Color Tokens

- `--bg-void`: `#07080a` (deep chassis canvas)
- `--bg-panel`: `#0d0f13` (instrument module surface)
- `--bg-panel-elevated`: `#14171d` (interactive cards & inputs)
- `--border-hairline`: `#252a33` (1px structural grid borders)
- `--border-tick`: `#4b5563` (corner crosshair ticks)
- `--text-primary`: `#f3f4f6`
- `--text-secondary`: `#9ca3af`
- `--text-muted`: `#6b7280`
- `--amber-glow`: `#ff8a2a` (primary nixie / worst-case telemetry)
- `--amber-bright`: `#ffb259` (high-contrast numeric readout >= 7:1 on `#0d0f13`)
- `--danger-severe`: `#ef4444` (Severe / Emergency threshold marker)
- `--nominal-green`: `#34d399` (Avoidable exit / Better-habits target)

## Typography

- **Display / Headers:** `Barlow Condensed` (uppercase, tight tracking, industrial instrument labels)
- **Telemetry / Numerals:** `JetBrains Mono` with `font-variant-numeric: tabular-nums`
- **Body / Hindi:** `Inter` + `Noto Sans Devanagari` for clean bilingual rendering

## Signature Components

1. **Nixie Telemetry Counter:** Dark vacuum-tube housing with warm amber radial glow displaying the 24h PM2.5 range (`µg/m³`) and cigarette-equivalent/day approximation.
2. **Instrument Grid Panels:** 1px bordered modules (`CHANNELS` source share, `SIGNAL RATE` 30-day cumulative curve, `SYSTEM STATUS` tipping points, `AVOIDABLE EXIT` levers).
3. **Side-by-Side Precision Compare:** Two-column diagnostic comparison (*Your Society* vs. *Same Size, Better Habits*).
