import { AlertTriangle } from 'lucide-react'
import { UI_COPY } from '../i18n/copy'
import type {
  DeterministicSimulationResult,
  LanguageCode,
  TippingPoint,
  WorseningScenario,
} from '../types/simulation'
import { AqiGauge } from './AqiGauge'

interface TippingPointsProps {
  language: LanguageCode
  simulation: DeterministicSimulationResult
  tippingPoints: TippingPoint[]
  worsening: WorseningScenario[]
}

export function TippingPoints({
  language,
  simulation,
  tippingPoints,
  worsening,
}: TippingPointsProps) {
  const t = UI_COPY[language]

  return (
    <section id="tipping" aria-labelledby="tipping-heading" className="instrument-panel flex flex-col justify-between gap-4 p-4">
      <div className="border-b border-[#252a33] pb-2.5">
        <h2 id="tipping-heading" className="font-display text-lg font-semibold tracking-[0.12em] text-[#f3f4f6] uppercase">
          {t.tippingTitle}
        </h2>
      </div>

      <AqiGauge
        language={language}
        aqiRange={simulation.aqi_range}
        category={simulation.aqi_category}
        categoryHi={simulation.aqi_category_hi}
      />

      <div className="space-y-2.5">
        {tippingPoints.map((tp) => (
          <div
            key={tp.to_category}
            className="border border-[#252a33] bg-[#090b0f] p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2 font-mono-tabular">
              <span className="flex items-center gap-1.5 font-semibold text-[#f3f4f6]">
                <AlertTriangle
                  className={`h-3.5 w-3.5 ${tp.already_crossed ? 'text-[#f87171]' : 'text-[#ffb259]'}`}
                  aria-hidden="true"
                />
                {tp.from_category} → {language === 'hi' ? tp.to_category_hi : tp.to_category}
              </span>
              <span className={tp.already_crossed ? 'text-[#f87171]' : 'text-[#ffb259]'}>
                {tp.already_crossed ? 'BREACHED' : `+${tp.gap_to_threshold_pm25} µg/m³`}
              </span>
            </div>
            <p className="mt-1.5 leading-relaxed text-[#a1aab8]">
              {language === 'hi' ? tp.trigger_hi : tp.trigger_en}
            </p>
          </div>
        ))}
      </div>

      <div className="border-t border-[#252a33] pt-3">
        <h3 className="font-mono-tabular mb-2 text-[11px] tracking-[0.12em] text-[#a1aab8] uppercase">
          {t.worseningTitle}
        </h3>
        <ul className="space-y-1.5 text-xs">
          {worsening.map((w) => (
            <li
              key={w.id}
              className="flex items-center justify-between gap-2 border border-[#1d2129] bg-[#090b0f] px-2.5 py-1.5"
            >
              <span className="truncate text-[#d1d5db]">
                {language === 'hi' ? w.title_hi : w.title_en}
              </span>
              <span className="shrink-0 font-mono-tabular text-[#ffb259]">
                +{w.delta_pm25_low}–{w.delta_pm25_high} µg/m³
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
