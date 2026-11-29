import { ArrowDownRight, ShieldCheck } from 'lucide-react'
import { UI_COPY } from '../i18n/copy'
import type { DeterministicSimulationResult, LanguageCode } from '../types/simulation'

interface AvoidableLeversProps {
  language: LanguageCode
  simulation: DeterministicSimulationResult
}

export function AvoidableLevers({ language, simulation }: AvoidableLeversProps) {
  const t = UI_COPY[language]
  const [yours, better] = simulation.comparison

  return (
    <section id="avoidable" aria-labelledby="avoidable-heading" className="instrument-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#252a33] pb-4">
        <div>
          <h2 id="avoidable-heading" className="font-display text-2xl font-bold tracking-[0.08em] text-[#f3f4f6] uppercase sm:text-3xl">
            {t.avoidableHeader}:{' '}
            <span className="font-mono-tabular text-[#34d399]">
              {simulation.avoidable_share_percent_low}–{simulation.avoidable_share_percent_high}%
            </span>
          </h2>
          <p className="mt-1 text-sm text-[#a1aab8]">{t.avoidableSub}</p>
        </div>

        <div className="inline-flex items-center gap-2 border border-[#34d399]/40 bg-[#0d1c16] px-3 py-2 font-mono-tabular text-xs text-[#34d399]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>
            -{Math.max(0, Math.round(yours.pm25_low - better.pm25_low))} TO -{Math.max(0, Math.round(yours.pm25_high - better.pm25_high))} µg/m³ REDUCTION
          </span>
        </div>
      </div>

      {/* Top 3 Levers */}
      <div className="mt-5">
        <h3 className="font-mono-tabular mb-3 text-xs tracking-[0.14em] text-[#a1aab8] uppercase">
          {t.topLeversTitle}
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          {simulation.top_levers.map((lever) => (
            <div
              key={lever.source_id}
              className="flex flex-col justify-between border border-[#252a33] bg-[#080a0d] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-semibold tracking-[0.08em] text-[#f3f4f6] uppercase">
                    {language === 'hi' ? lever.title_hi : lever.title_en}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-[#34d399]">
                    <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    -{lever.reduction_percent_of_total}%
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#d1d5db]">
                  {language === 'hi' ? lever.action_hi : lever.action_en}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#1d2129] pt-2 font-mono-tabular text-xs text-[#9ca3af]">
                <span>-{lever.reduction_pm25_low}–{lever.reduction_pm25_high} µg/m³</span>
                {lever.assumption && <span>{t.assumptionBadge}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Side-by-side comparison */}
      <div className="mt-6 border-t border-[#252a33] pt-5">
        <h3 className="font-mono-tabular mb-3 text-xs tracking-[0.14em] text-[#a1aab8] uppercase">
          {t.compareTitle}
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { snap: yours, tone: 'amber' as const },
            { snap: better, tone: 'green' as const },
          ].map(({ snap, tone }) => {
            const accent = tone === 'amber' ? 'text-[#ffb259]' : 'text-[#34d399]'
            const borderCls = tone === 'amber' ? 'border-[#ff8a2a]/40' : 'border-[#34d399]/40'
            return (
              <div key={snap.label_en} className={`border ${borderCls} bg-[#080a0d] p-4`}>
                <div className="flex items-center justify-between border-b border-[#1d2129] pb-2">
                  <span className="font-display text-lg font-semibold tracking-[0.06em] text-[#f3f4f6] uppercase">
                    {language === 'hi' ? snap.label_hi : snap.label_en}
                  </span>
                  <span className={`font-mono-tabular text-xs font-semibold ${accent}`}>
                    {language === 'hi' ? snap.category_hi : snap.category}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 font-mono-tabular text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[10px] text-[#9ca3af]">PM2.5 (µG/M³)</dt>
                    <dd className={`mt-1 text-sm font-semibold ${accent}`}>
                      {Math.round(snap.pm25_low)}–{Math.round(snap.pm25_high)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#9ca3af]">{t.aqiBandLabel}</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#f3f4f6]">
                      {snap.aqi_low}–{snap.aqi_high}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#9ca3af]">{t.cigDayLabel}</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#f3f4f6]">
                      ~{snap.cigarettes_per_day_low}–{snap.cigarettes_per_day_high}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#9ca3af]">{t.severeDaysLabel}</dt>
                    <dd className={`mt-1 text-sm font-semibold ${accent}`}>
                      {snap.days_in_severe_out_of_30} / 30
                    </dd>
                  </div>
                </dl>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
