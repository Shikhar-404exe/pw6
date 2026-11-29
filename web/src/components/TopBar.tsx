import { KeyRound } from 'lucide-react'
import { UI_COPY } from '../i18n/copy'
import type { HealthStatus, LanguageCode } from '../types/simulation'

interface TopBarProps {
  language: LanguageCode
  onToggleLanguage: (lang: LanguageCode) => void
  health: HealthStatus | null
  baselineMode?: 'google_air_quality' | 'regional_fallback'
  onToggleApiKeys: () => void
}

export function TopBar({
  language,
  onToggleLanguage,
  health,
  baselineMode,
  onToggleApiKeys,
}: TopBarProps) {
  const t = UI_COPY[language]
  const isLive = baselineMode === 'google_air_quality' || Boolean(health?.maps_air_configured)

  return (
    <header className="border-b border-[#252a33] bg-[#090b0e]/95">
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a href="#simulate" className="flex items-center gap-3 text-left no-underline">
          <span
            className="flex h-10 w-10 items-center justify-center border border-[#ff8a2a]/60 bg-[#120e0b]"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#ffb259]" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 20V4h4l4 9 4-9h4v16" />
              <path d="M9 20h6" />
            </svg>
          </span>
          <span>
            <span className="font-display block text-xl font-bold tracking-[0.14em] text-[#f3f4f6]">
              {t.brand}
            </span>
            <span className="font-mono-tabular block text-[11px] tracking-[0.16em] text-[#9ca3af]">
              {t.brandSub}
            </span>
          </span>
        </a>

        <nav aria-label="Primary sections" className="hidden items-center gap-2 text-xs tracking-[0.14em] text-[#a1aab8] lg:flex">
          <a href="#simulate" className="px-2 py-2 transition-colors hover:text-[#ffb259]">
            {t.navSimulate}
          </a>
          <span className="h-px w-4 bg-[#252a33]" aria-hidden="true" />
          <a href="#channels" className="px-2 py-2 transition-colors hover:text-[#ffb259]">
            {t.navChannels}
          </a>
          <span className="h-px w-4 bg-[#252a33]" aria-hidden="true" />
          <a href="#timeline" className="px-2 py-2 transition-colors hover:text-[#ffb259]">
            {t.navRate}
          </a>
          <span className="h-px w-4 bg-[#252a33]" aria-hidden="true" />
          <a href="#tipping" className="px-2 py-2 transition-colors hover:text-[#ffb259]">
            {t.navTipping}
          </a>
          <span className="h-px w-4 bg-[#252a33]" aria-hidden="true" />
          <a href="#avoidable" className="px-2 py-2 transition-colors hover:text-[#34d399]">
            {t.navExit}
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Language toggle"
            className="flex border border-[#252a33] bg-[#0d0f13]"
          >
            <button
              type="button"
              onClick={() => onToggleLanguage('en')}
              aria-pressed={language === 'en'}
              className={`min-h-[40px] cursor-pointer px-3 font-mono-tabular text-xs font-semibold tracking-wider transition-colors ${
                language === 'en'
                  ? 'bg-[#251a11] text-[#ffb259]'
                  : 'text-[#a1aab8] hover:text-[#f3f4f6]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onToggleLanguage('hi')}
              aria-pressed={language === 'hi'}
              className={`min-h-[40px] cursor-pointer border-l border-[#252a33] px-3 text-xs font-semibold transition-colors ${
                language === 'hi'
                  ? 'bg-[#251a11] text-[#ffb259]'
                  : 'text-[#a1aab8] hover:text-[#f3f4f6]'
              }`}
            >
              हिन्दी
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleApiKeys}
            className="hardware-btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 px-3 font-mono-tabular text-[11px] tracking-[0.12em] uppercase"
            title="Configure optional Google Gemini & Air Quality API keys"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#ffb259]" aria-hidden="true" />
            <span className="hidden sm:inline">{language === 'hi' ? 'कुंजी' : 'KEYS'}</span>
          </button>

          <div
            className="hidden items-center gap-2 border border-[#252a33] bg-[#0d0f13] px-3 py-2 font-mono-tabular text-[11px] tracking-[0.12em] sm:flex"
            title={isLive ? 'Google Air Quality / Gemini active' : 'Deterministic fallback active'}
          >
            <span
              className={`h-2 w-2 rounded-full ${isLive ? 'bg-[#34d399]' : 'bg-[#ff8a2a]'}`}
              aria-hidden="true"
            />
            <span className={isLive ? 'text-[#34d399]' : 'text-[#ffb259]'}>
              {isLive ? t.systemNominal : t.fallbackActive}
            </span>
          </div>
        </div>
      </div>
    </header>
  )
}
