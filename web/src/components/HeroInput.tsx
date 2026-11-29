import { MapPin, Play, SlidersHorizontal, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchPlaceSuggestions } from '../api/client'
import { DEMO_PRESETS, SAMPLE_PROMPTS, UI_COPY } from '../i18n/copy'
import type { LanguageCode, PlaceSuggestion, ScenarioInput } from '../types/simulation'

interface HeroInputProps {
  language: LanguageCode
  rawText: string
  locationQuery: string
  scenario: ScenarioInput
  loading: boolean
  onChangeRawText: (v: string) => void
  onChangeLocation: (v: string) => void
  onChangeScenario: (s: ScenarioInput) => void
  onSubmitText: () => void
  onSubmitOverride: () => void
  onLoadSample: () => void
  onSelectPreset: (text: string, location: string) => void
}

export function HeroInput({
  language,
  rawText,
  locationQuery,
  scenario,
  loading,
  onChangeRawText,
  onChangeLocation,
  onChangeScenario,
  onSubmitText,
  onSubmitOverride,
  onLoadSample,
  onSelectPreset,
}: HeroInputProps) {
  const t = UI_COPY[language]
  const [showQuickFill, setShowQuickFill] = useState(false)
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (locationQuery.trim().length >= 2) {
        fetchPlaceSuggestions(locationQuery)
          .then((items) => setSuggestions(items))
          .catch(() => setSuggestions([]))
      } else {
        setSuggestions([])
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [locationQuery])

  const updateNum = (field: keyof ScenarioInput, val: string) => {
    const num = Math.max(0, Number.parseInt(val || '0', 10) || 0)
    onChangeScenario({ ...scenario, [field]: num })
  }

  return (
    <section id="simulate" aria-labelledby="hero-heading" className="flex flex-col justify-between gap-5">
      <div>
        <h1
          id="hero-heading"
          className="font-display text-4xl font-bold leading-[0.94] tracking-[0.02em] text-[#f3f4f6] uppercase sm:text-6xl"
        >
          {t.heroTitle}
        </h1>
        <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-[#a1aab8] sm:text-base">
          {t.heroSub}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmitText()
        }}
        className="instrument-panel p-4 sm:p-5"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="scenario-input"
              className="font-mono-tabular mb-1.5 block text-xs tracking-[0.12em] text-[#a1aab8] uppercase"
            >
              {t.inputLabel}
            </label>
            <textarea
              id="scenario-input"
              rows={3}
              value={rawText}
              onChange={(e) => onChangeRawText(e.target.value)}
              placeholder={t.inputPlaceholder}
              className="w-full resize-y border border-[#252a33] bg-[#07080a] px-3.5 py-2.5 text-sm text-[#f3f4f6] placeholder-[#6b7280] focus:border-[#ff8a2a] focus:outline-none"
            />
          </div>

          <div className="relative">
            <label
              htmlFor="location-input"
              className="font-mono-tabular mb-1.5 flex items-center gap-1.5 text-xs tracking-[0.12em] text-[#a1aab8] uppercase"
            >
              <MapPin className="h-3.5 w-3.5 text-[#ffb259]" aria-hidden="true" />
              {t.locationLabel}
            </label>
            <input
              id="location-input"
              type="text"
              value={locationQuery}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
              onChange={(e) => {
                onChangeLocation(e.target.value)
                setShowSuggestions(true)
              }}
              placeholder={t.locationPlaceholder}
              className="min-h-[44px] w-full border border-[#252a33] bg-[#07080a] px-3.5 py-2 text-sm text-[#f3f4f6] placeholder-[#6b7280] focus:border-[#ff8a2a] focus:outline-none"
            />
            {showSuggestions && suggestions.length > 0 && (
              <ul
                role="listbox"
                aria-label="Location suggestions"
                className="absolute z-20 mt-1 max-h-48 w-full overflow-auto border border-[#373f4d] bg-[#0d0f13] shadow-xl"
              >
                {suggestions.map((item) => (
                  <li key={item.place_id}>
                    <button
                      type="button"
                      onMouseDown={() => {
                        onChangeLocation(item.description)
                        setShowSuggestions(false)
                      }}
                      className="w-full cursor-pointer px-3.5 py-2.5 text-left text-sm text-[#f3f4f6] hover:bg-[#1a1d24] hover:text-[#ffb259]"
                    >
                      {item.description}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading || !rawText.trim()}
              className="hardware-btn-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-5 py-2.5 font-mono-tabular text-xs font-semibold tracking-[0.14em] uppercase disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {loading ? t.runningBtn : t.runBtn}
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              className="hardware-btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-4 py-2.5 font-mono-tabular text-xs tracking-[0.12em] uppercase"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#ffb259]" aria-hidden="true" />
              {t.sampleBtn}
            </button>

            <button
              type="button"
              aria-expanded={showQuickFill}
              onClick={() => setShowQuickFill((prev) => !prev)}
              className="hardware-btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-4 py-2.5 font-mono-tabular text-xs tracking-[0.12em] uppercase"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {showQuickFill ? t.quickFillClose : t.quickFillOpen}
            </button>
          </div>
        </div>

        {showQuickFill && (
          <div className="mt-4 border-t border-[#252a33] pt-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Flats</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={scenario.flats_count}
                  onChange={(e) => updateNum('flats_count', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Families</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={scenario.families_count}
                  onChange={(e) => updateNum('families_count', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Cars</span>
                <input
                  type="number"
                  min={0}
                  max={20000}
                  value={scenario.cars_count}
                  onChange={(e) => updateNum('cars_count', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">2-Wheelers</span>
                <input
                  type="number"
                  min={0}
                  max={20000}
                  value={scenario.two_wheelers_count}
                  onChange={(e) => updateNum('two_wheelers_count', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">DG Sets</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={scenario.dg_sets_count}
                  onChange={(e) => updateNum('dg_sets_count', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Smoking Homes</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={scenario.indoor_smoking_homes}
                  onChange={(e) => updateNum('indoor_smoking_homes', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Wood/Coal Fires</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={scenario.biomass_heating_homes}
                  onChange={(e) => updateNum('biomass_heating_homes', e.target.value)}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2.5 text-sm text-[#f3f4f6]"
                />
              </label>
              <label className="block text-xs text-[#a1aab8]">
                <span className="font-mono-tabular block text-[11px] uppercase">Construction</span>
                <select
                  value={scenario.construction_intensity}
                  onChange={(e) => {
                    const val = e.target.value as 'none' | 'moderate' | 'heavy'
                    onChangeScenario({
                      ...scenario,
                      construction_intensity: val,
                      construction_nearby: val !== 'none',
                    })
                  }}
                  className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-2 text-sm text-[#f3f4f6]"
                >
                  <option value="none">None</option>
                  <option value="moderate">Moderate</option>
                  <option value="heavy">Heavy</option>
                </select>
              </label>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={onSubmitOverride}
                className="hardware-btn-primary min-h-[40px] cursor-pointer px-4 py-2 font-mono-tabular text-xs font-semibold tracking-[0.12em] uppercase"
              >
                {t.applyQuickFill}
              </button>
            </div>
          </div>
        )}
      </form>

      {!rawText && (
        <p className="font-mono-tabular text-xs text-[#788292]">
          Try: &ldquo;{SAMPLE_PROMPTS[language]}&rdquo;
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2" aria-label="Demo simulation presets">
        <span className="font-mono-tabular text-[11px] tracking-[0.12em] text-[#9ca3af] uppercase">
          {language === 'hi' ? 'डेमो परिदृश्य:' : 'DEMO PRESETS:'}
        </span>
        {DEMO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              const txt = language === 'hi' ? preset.text_hi : preset.text_en
              onSelectPreset(txt, preset.location)
            }}
            className="hardware-btn-secondary cursor-pointer px-2.5 py-1.5 font-mono-tabular text-[11px] tracking-[0.08em] uppercase"
          >
            {language === 'hi' ? preset.label_hi : preset.label_en}
          </button>
        ))}
      </div>
    </section>
  )
}
