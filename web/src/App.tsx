import { useCallback, useEffect, useState } from 'react'
import { fetchHealth, runSimulationApi } from './api/client'
import { AvoidableLevers } from './components/AvoidableLevers'
import { DisclaimerBanner } from './components/DisclaimerBanner'
import { ExposureTimeline } from './components/ExposureTimeline'
import { FollowUpDrawer } from './components/FollowUpDrawer'
import { HeroInput } from './components/HeroInput'
import { NixieReadout } from './components/NixieReadout'
import { SourceChannels } from './components/SourceChannels'
import { TippingPoints } from './components/TippingPoints'
import { TopBar } from './components/TopBar'
import { SAMPLE_PROMPTS, UI_COPY } from './i18n/copy'
import type {
  HealthStatus,
  LanguageCode,
  ScenarioInput,
  SimulateResponse,
} from './types/simulation'

const DEFAULT_SCENARIO: ScenarioInput = {
  location_query: 'Gurugram Sector 56',
  flats_count: 30,
  families_count: 28,
  cars_count: 45,
  two_wheelers_count: 0,
  idling_minutes_per_vehicle: 8,
  dg_sets_count: 2,
  dg_hours_per_day: 3.5,
  indoor_smoking_homes: 6,
  biomass_heating_homes: 3,
  construction_nearby: true,
  construction_intensity: 'moderate',
  cooking_clean_fuel: true,
  window_sealing_hours: 8,
}

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>('en')
  const [rawText, setRawText] = useState<string>(SAMPLE_PROMPTS.en)
  const [locationQuery, setLocationQuery] = useState<string>('Gurugram Sector 56')
  const [scenario, setScenario] = useState<ScenarioInput>(DEFAULT_SCENARIO)
  const [result, setResult] = useState<SimulateResponse | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const executeSimulation = useCallback(
    async (opts: {
      text: string
      location: string
      lang: LanguageCode
      override?: ScenarioInput | null
    }) => {
      setLoading(true)
      setError(null)
      try {
        const res = await runSimulationApi({
          rawText: opts.text,
          locationQuery: opts.location,
          language: opts.lang,
          scenarioOverride: opts.override ?? null,
        })
        setResult(res)
        setScenario(res.parsed.scenario)
        if (res.parsed.scenario.location_query && !opts.location) {
          setLocationQuery(res.parsed.scenario.location_query)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Simulation failed')
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    let active = true
    fetchHealth()
      .then((h) => {
        if (active) setHealth(h)
      })
      .catch(() => null)

    runSimulationApi({
      rawText: SAMPLE_PROMPTS.en,
      locationQuery: 'Gurugram Sector 56',
      language: 'en',
    })
      .then((res) => {
        if (!active) return
        setResult(res)
        setScenario(res.parsed.scenario)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Simulation failed')
      })

    return () => {
      active = false
    }
  }, [])

  const handleToggleLanguage = (nextLang: LanguageCode) => {
    setLanguage(nextLang)
    if (result) {
      void executeSimulation({
        text: rawText,
        location: locationQuery,
        lang: nextLang,
        override: scenario,
      })
    }
  }

  const handleLoadSample = () => {
    const sample = SAMPLE_PROMPTS[language]
    const loc = 'Gurugram Sector 56'
    setRawText(sample)
    setLocationQuery(loc)
    void executeSimulation({ text: sample, location: loc, lang: language })
  }

  const t = UI_COPY[language]

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:border focus:border-[#ffb259] focus:bg-[#090b0e] focus:px-4 focus:py-2 focus:font-mono-tabular focus:text-xs focus:text-[#ffb259]"
      >
        {language === 'hi' ? 'मुख्य सामग्री पर जाएं' : 'Skip to main telemetry'}
      </a>

      <TopBar
        language={language}
        onToggleLanguage={handleToggleLanguage}
        health={health}
        baselineMode={result?.baseline.source_mode}
      />

      <main id="main-content" className="mx-auto w-full max-w-[1380px] flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div className="sr-only" role="status" aria-live="polite">
          {loading
            ? t.runningBtn
            : result
              ? result.narrative.headline
              : ''}
        </div>

        {error && (
          <div
            role="alert"
            className="border border-[#f87171]/60 bg-[#1a0d0f] px-4 py-3 text-sm text-[#fecaca]"
          >
            {error}
          </div>
        )}

        {result?.parsed.injection_flagged && (
          <div
            role="status"
            className="border border-[#ff8a2a]/60 bg-[#1a120c] px-4 py-2.5 font-mono-tabular text-xs text-[#ffb259]"
          >
            {t.injectionNotice}
          </div>
        )}

        {/* Hero Row: Plain-Language Input + Nixie Telemetry Counter */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <HeroInput
              language={language}
              rawText={rawText}
              locationQuery={locationQuery}
              scenario={scenario}
              loading={loading}
              onChangeRawText={setRawText}
              onChangeLocation={setLocationQuery}
              onChangeScenario={setScenario}
              onSubmitText={() =>
                void executeSimulation({
                  text: rawText,
                  location: locationQuery,
                  lang: language,
                })
              }
              onSubmitOverride={() =>
                void executeSimulation({
                  text: rawText,
                  location: locationQuery,
                  lang: language,
                  override: { ...scenario, location_query: locationQuery || scenario.location_query },
                })
              }
              onLoadSample={handleLoadSample}
              onSelectPreset={(text, location) => {
                setRawText(text)
                setLocationQuery(location)
                void executeSimulation({ text, location, lang: language })
              }}
            />
          </div>

          <div className="lg:col-span-6">
            {result ? (
              <NixieReadout
                language={language}
                simulation={result.simulation}
                baseline={result.baseline}
              />
            ) : (
              <div className="instrument-panel flex h-full min-h-[280px] items-center justify-center p-6 font-mono-tabular text-xs text-[#9ca3af]">
                INITIALIZING TELEMETRY...
              </div>
            )}
          </div>
        </div>

        {result && (
          <>
            <FollowUpDrawer
              language={language}
              parsed={result.parsed}
              locationQuery={locationQuery}
              scenario={scenario}
              onChangeLocation={setLocationQuery}
              onChangeScenario={setScenario}
              onRecompute={() =>
                void executeSimulation({
                  text: rawText,
                  location: locationQuery,
                  lang: language,
                  override: { ...scenario, location_query: locationQuery || scenario.location_query },
                })
              }
            />

            {/* Diagnostic Instrument Grid */}
            <div className="grid gap-6 lg:grid-cols-3">
              <SourceChannels language={language} sources={result.simulation.source_breakdown} />
              <ExposureTimeline language={language} timeline={result.simulation.timeline_30d} />
              <TippingPoints
                language={language}
                simulation={result.simulation}
                tippingPoints={result.simulation.tipping_points}
                worsening={result.simulation.worsening_scenarios}
              />
            </div>

            {/* Grounded Narrative Brief (Negative first, then Exit) */}
            <section aria-labelledby="brief-heading" className="instrument-panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252a33] pb-2.5">
                <h2 id="brief-heading" className="font-display text-lg font-semibold tracking-[0.12em] text-[#f3f4f6] uppercase">
                  {t.briefTitle}
                </h2>
                <span className="font-mono-tabular text-[11px] text-[#9ca3af]">
                  {result.narrative.mode === 'gemini' ? 'GEMINI NARRATION · GROUNDED' : 'DETERMINISTIC BRIEF'}
                </span>
              </div>
              <p className="mt-3 font-semibold text-[#ffb259]">{result.narrative.headline}</p>
              <div className="mt-3 grid gap-4 md:grid-cols-3">
                <div className="border border-[#252a33] bg-[#080a0d] p-3 text-sm leading-relaxed text-[#d1d5db]">
                  {result.narrative.worst_case_summary}
                </div>
                <div className="border border-[#252a33] bg-[#080a0d] p-3 text-sm leading-relaxed text-[#d1d5db]">
                  {result.narrative.tipping_warning}
                </div>
                <div className="border border-[#34d399]/35 bg-[#08120e] p-3 text-sm leading-relaxed text-[#d1fae5]">
                  {result.narrative.avoidable_exit_summary}
                </div>
              </div>
            </section>

            {/* Mandatory Exit Panel + Side-by-Side Compare */}
            <AvoidableLevers language={language} simulation={result.simulation} />
          </>
        )}
      </main>

      {result && (
        <DisclaimerBanner
          language={language}
          simulation={result.simulation}
          baseline={result.baseline}
        />
      )}
    </div>
  )
}
