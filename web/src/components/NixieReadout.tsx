import { UI_COPY } from '../i18n/copy'
import type { AirBaselineInfo, DeterministicSimulationResult, LanguageCode } from '../types/simulation'

interface NixieReadoutProps {
  language: LanguageCode
  simulation: DeterministicSimulationResult
  baseline: AirBaselineInfo
}

export function NixieReadout({ language, simulation, baseline }: NixieReadoutProps) {
  const t = UI_COPY[language]
  const lowStr = Math.round(simulation.combined_pm25.low).toString().padStart(3, '0')
  const highStr = Math.round(simulation.combined_pm25.high).toString().padStart(3, '0')
  const catLabel = language === 'hi' ? simulation.aqi_category_hi : simulation.aqi_category

  return (
    <aside
      aria-label="Primary worst-case telemetry counter"
      className="instrument-panel flex flex-col justify-between p-4 sm:p-5"
    >
      <div className="flex items-center justify-between border-b border-[#252a33] pb-3">
        <span className="font-mono-tabular text-xs tracking-[0.14em] text-[#a1aab8] uppercase">
          {t.primaryCounter}
        </span>
        <span className="border border-[#ff8a2a]/40 bg-[#1a120c] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#ffb259]">
          AQI {simulation.aqi_range[0]}–{simulation.aqi_range[1]} · {catLabel.toUpperCase()}
        </span>
      </div>

      {/* Nixie vacuum-tube display */}
      <div className="my-5 rounded-md border border-[#252a33] bg-[#07080a] p-4">
        <div className="grid grid-cols-7 items-center gap-1.5 sm:gap-2" aria-label={`PM2.5 range ${lowStr} to ${highStr} micrograms per cubic meter`}>
          {lowStr.split('').map((digit, i) => (
            <div key={`low-${i}`} className="nixie-tube flex h-16 items-center justify-center sm:h-20">
              <span className="nixie-numeral font-mono-tabular text-3xl font-medium sm:text-4xl">
                {digit}
              </span>
            </div>
          ))}
          <div className="flex h-16 items-center justify-center sm:h-20">
            <span className="font-mono-tabular text-2xl text-[#a1aab8]">–</span>
          </div>
          {highStr.split('').map((digit, i) => (
            <div key={`high-${i}`} className="nixie-tube flex h-16 items-center justify-center sm:h-20">
              <span className="nixie-numeral font-mono-tabular text-3xl font-medium sm:text-4xl">
                {digit}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#1e222a] pt-2.5 font-mono-tabular text-[11px] tracking-[0.14em] text-[#a1aab8]">
          <span>{t.pm25RangeLabel}</span>
          <span>{baseline.location_label}</span>
        </div>
      </div>

      {/* Cigarette equivalence + Indoor/Outdoor breakdown */}
      <div className="grid grid-cols-3 gap-2 border-t border-[#252a33] pt-3">
        <div className="border border-[#252a33] bg-[#0a0c10] p-2.5">
          <span className="font-mono-tabular block text-[10px] tracking-[0.12em] text-[#9ca3af] uppercase">
            {t.cigEqLabel}
          </span>
          <span className="font-mono-tabular mt-1 block text-base font-semibold text-[#ffb259]">
            ~{simulation.cigarette_equivalent_per_day.low}–{simulation.cigarette_equivalent_per_day.high}
          </span>
        </div>

        <div className="border border-[#252a33] bg-[#0a0c10] p-2.5">
          <span className="font-mono-tabular block text-[10px] tracking-[0.12em] text-[#9ca3af] uppercase">
            {t.indoorLabel}
          </span>
          <span className="font-mono-tabular mt-1 block text-base font-semibold text-[#f3f4f6]">
            {Math.round(simulation.indoor_pm25.low)}–{Math.round(simulation.indoor_pm25.high)}
            <span className="ml-1 text-[10px] text-[#9ca3af]">µg/m³</span>
          </span>
        </div>

        <div className="border border-[#252a33] bg-[#0a0c10] p-2.5">
          <span className="font-mono-tabular block text-[10px] tracking-[0.12em] text-[#9ca3af] uppercase">
            {t.outdoorLabel}
          </span>
          <span className="font-mono-tabular mt-1 block text-base font-semibold text-[#f3f4f6]">
            {Math.round(simulation.outdoor_pm25.low)}–{Math.round(simulation.outdoor_pm25.high)}
            <span className="ml-1 text-[10px] text-[#9ca3af]">µg/m³</span>
          </span>
        </div>
      </div>

      <p className="mt-2.5 font-mono-tabular text-[11px] text-[#788292]">
        {t.cigFootnote}
      </p>
    </aside>
  )
}
