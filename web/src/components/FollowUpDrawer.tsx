import { HelpCircle } from 'lucide-react'
import { UI_COPY } from '../i18n/copy'
import type { LanguageCode, ParsedScenarioResult, ScenarioInput } from '../types/simulation'

interface FollowUpDrawerProps {
  language: LanguageCode
  parsed: ParsedScenarioResult
  locationQuery: string
  scenario: ScenarioInput
  onChangeLocation: (v: string) => void
  onChangeScenario: (s: ScenarioInput) => void
  onRecompute: () => void
}

export function FollowUpDrawer({
  language,
  parsed,
  locationQuery,
  scenario,
  onChangeLocation,
  onChangeScenario,
  onRecompute,
}: FollowUpDrawerProps) {
  const t = UI_COPY[language]
  const questions = language === 'hi' ? parsed.follow_up_questions_hi : parsed.follow_up_questions_en
  if (parsed.missing_critical_fields.length === 0 || questions.length === 0) {
    return null
  }

  return (
    <section aria-labelledby="followup-heading" className="instrument-panel border-[#ff8a2a]/40 p-4">
      <div className="flex items-start gap-3">
        <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#ffb259]" aria-hidden="true" />
        <div className="w-full">
          <h2 id="followup-heading" className="font-display text-base font-semibold tracking-[0.1em] text-[#ffb259] uppercase">
            {t.followupTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[#a1aab8]">{t.followupDesc}</p>

          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#e5e7eb]">
            {questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap items-end gap-3">
            {parsed.missing_critical_fields.includes('location_query') && (
              <label className="text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[10px] uppercase">City / Locality</span>
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => onChangeLocation(e.target.value)}
                  placeholder="e.g. Dwarka Delhi"
                  className="mt-1 min-h-[38px] border border-[#252a33] bg-[#07080a] px-2.5 text-xs text-[#f3f4f6]"
                />
              </label>
            )}
            {parsed.missing_critical_fields.includes('flats_count') && (
              <label className="text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[10px] uppercase">Flats</span>
                <input
                  type="number"
                  min={1}
                  value={scenario.flats_count}
                  onChange={(e) =>
                    onChangeScenario({
                      ...scenario,
                      flats_count: Math.max(1, Number.parseInt(e.target.value || '30', 10) || 30),
                    })
                  }
                  className="font-mono-tabular mt-1 min-h-[38px] w-24 border border-[#252a33] bg-[#07080a] px-2.5 text-xs text-[#f3f4f6]"
                />
              </label>
            )}
            {parsed.missing_critical_fields.includes('vehicles') && (
              <label className="text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[10px] uppercase">Cars</span>
                <input
                  type="number"
                  min={0}
                  value={scenario.cars_count}
                  onChange={(e) =>
                    onChangeScenario({
                      ...scenario,
                      cars_count: Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0),
                    })
                  }
                  className="font-mono-tabular mt-1 min-h-[38px] w-24 border border-[#252a33] bg-[#07080a] px-2.5 text-xs text-[#f3f4f6]"
                />
              </label>
            )}

            <button
              type="button"
              onClick={onRecompute}
              className="hardware-btn-primary min-h-[38px] cursor-pointer px-4 py-1.5 font-mono-tabular text-xs font-semibold tracking-wider uppercase"
            >
              {t.applyQuickFill}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
