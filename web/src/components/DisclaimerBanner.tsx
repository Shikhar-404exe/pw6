import { Info } from 'lucide-react'
import { UI_COPY } from '../i18n/copy'
import type { AirBaselineInfo, DeterministicSimulationResult, LanguageCode } from '../types/simulation'

interface DisclaimerBannerProps {
  language: LanguageCode
  simulation: DeterministicSimulationResult
  baseline: AirBaselineInfo
}

export function DisclaimerBanner({ language, simulation, baseline }: DisclaimerBannerProps) {
  const t = UI_COPY[language]

  return (
    <footer className="border-t border-[#252a33] bg-[#08090c] px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-[1380px] flex-col gap-2 text-xs text-[#9ca3af] sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 leading-relaxed">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#ffb259]" aria-hidden="true" />
          <span>
            <strong className="font-mono-tabular text-[#f3f4f6]">{t.disclaimerPrefix}</strong>{' '}
            {language === 'hi' ? simulation.disclaimer_hi : simulation.disclaimer_en}
          </span>
        </p>
        <p className="shrink-0 font-mono-tabular text-[11px] text-[#788292]">
          {language === 'hi' ? baseline.note_hi : baseline.note_en}
        </p>
      </div>
    </footer>
  )
}
