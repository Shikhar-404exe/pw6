import { UI_COPY } from '../i18n/copy'
import type { LanguageCode } from '../types/simulation'

interface AqiGaugeProps {
  language: LanguageCode
  aqiRange: [number, number]
  category: string
  categoryHi: string
}

const BANDS = [
  { label: 'GOOD', max: 50, color: '#34d399' },
  { label: 'SATIS.', max: 100, color: '#84cc16' },
  { label: 'MOD.', max: 200, color: '#eab308' },
  { label: 'POOR', max: 300, color: '#f97316' },
  { label: 'V.POOR', max: 400, color: '#ef4444' },
  { label: 'SEVERE', max: 500, color: '#b91c1c' },
]

export function AqiGauge({ language, aqiRange, category, categoryHi }: AqiGaugeProps) {
  const t = UI_COPY[language]
  const lowPct = Math.min(100, (aqiRange[0] / 500) * 100)
  const highPct = Math.min(100, (aqiRange[1] / 500) * 100)
  const midPct = (lowPct + highPct) / 2
  const catText = language === 'hi' ? categoryHi : category

  return (
    <div className="border border-[#252a33] bg-[#07080a] p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono-tabular text-[11px] tracking-[0.12em] text-[#a1aab8] uppercase">
          {t.aqiGaugeTitle}
        </span>
        <span className="font-mono-tabular text-xs font-semibold text-[#ffb259]">
          {aqiRange[0]}–{aqiRange[1]} ({catText})
        </span>
      </div>

      <div
        className="relative mt-3 h-3 w-full overflow-hidden border border-[#252a33] bg-[#101216]"
        role="img"
        aria-label={`AQI range ${aqiRange[0]} to ${aqiRange[1]}, category ${catText}`}
      >
        <div className="flex h-full w-full opacity-35">
          <div className="h-full w-[10%] bg-[#34d399]" />
          <div className="h-full w-[10%] bg-[#84cc16]" />
          <div className="h-full w-[20%] bg-[#eab308]" />
          <div className="h-full w-[20%] bg-[#f97316]" />
          <div className="h-full w-[20%] bg-[#ef4444]" />
          <div className="h-full w-[20%] bg-[#b91c1c]" />
        </div>
        {/* Uncertainty band highlight */}
        <div
          className="absolute top-0 h-full border-x border-[#ffb259] bg-[#ff8a2a]/65"
          style={{
            left: `${lowPct}%`,
            width: `${Math.max(4, highPct - lowPct)}%`,
          }}
        />
        <div
          className="absolute top-0 h-full w-0.5 bg-[#f3f4f6]"
          style={{ left: `${midPct}%` }}
        />
      </div>

      <div className="mt-2 grid grid-cols-6 gap-1 font-mono-tabular text-[9px] text-[#788292]">
        {BANDS.map((b) => (
          <span key={b.label} className="truncate text-center">
            {b.label}
          </span>
        ))}
      </div>
    </div>
  )
}
