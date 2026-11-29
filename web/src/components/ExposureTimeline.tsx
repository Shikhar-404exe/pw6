import { useMemo } from 'react'
import { UI_COPY } from '../i18n/copy'
import type { LanguageCode, TimelinePoint } from '../types/simulation'

interface ExposureTimelineProps {
  language: LanguageCode
  timeline: TimelinePoint[]
}

export function ExposureTimeline({ language, timeline }: ExposureTimelineProps) {
  const t = UI_COPY[language]
  const width = 420
  const height = 190
  const padX = 28
  const padY = 20

  const { maxVal, doNothingPath, avoidablePath } = useMemo(() => {
    const computedMax = Math.max(300, ...timeline.map((p) => p.do_nothing_pm25_high))
    const xFn = (day: number) => padX + ((day - 1) / 29) * (width - padX * 2)
    const yFn = (val: number) => height - padY - (val / computedMax) * (height - padY * 2)
    return {
      maxVal: computedMax,
      doNothingPath: timeline
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFn(p.day).toFixed(1)} ${yFn(p.do_nothing_pm25_mid).toFixed(1)}`)
        .join(' '),
      avoidablePath: timeline
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFn(p.day).toFixed(1)} ${yFn(p.avoidable_pm25_mid).toFixed(1)}`)
        .join(' '),
    }
  }, [timeline])

  const toY = (val: number) => height - padY - (val / maxVal) * (height - padY * 2)

  const last = timeline[timeline.length - 1]

  return (
    <section id="timeline" aria-labelledby="timeline-heading" className="instrument-panel flex flex-col justify-between p-4">
      <div className="border-b border-[#252a33] pb-2.5">
        <h2 id="timeline-heading" className="font-display text-lg font-semibold tracking-[0.12em] text-[#f3f4f6] uppercase">
          {t.signalRateTitle}
        </h2>
        <p className="mt-0.5 text-xs text-[#9ca3af]">{t.signalRateSub}</p>
      </div>

      <div className="my-3 border border-[#1f242c] bg-[#07080a] p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label="30-day exposure chart">
          {/* Subtle grid */}
          {[0.25, 0.5, 0.75].map((frac) => (
            <line
              key={frac}
              x1={padX}
              x2={width - padX}
              y1={padY + frac * (height - padY * 2)}
              y2={padY + frac * (height - padY * 2)}
              stroke="#1b2028"
              strokeWidth="1"
            />
          ))}

          {/* Severe 250 & Very Poor 120 threshold lines */}
          {[
            { val: 120, label: 'V.POOR 120', color: '#ff8a2a' },
            { val: 250, label: 'SEVERE 250', color: '#f87171' },
          ].map((line) =>
            line.val <= maxVal ? (
              <g key={line.val}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={toY(line.val)}
                  y2={toY(line.val)}
                  stroke={line.color}
                  strokeOpacity="0.55"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text
                  x={width - padX - 2}
                  y={toY(line.val) - 4}
                  textAnchor="end"
                  fill={line.color}
                  className="font-mono text-[9px]"
                >
                  {line.label}
                </text>
              </g>
            ) : null,
          )}

          <path d={doNothingPath} fill="none" stroke="#ff8a2a" strokeWidth="2.2" />
          <path d={avoidablePath} fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="5 3" />

          <text x={padX} y={height - 4} className="fill-[#788292] font-mono text-[9px]">
            D01
          </text>
          <text x={width / 2} y={height - 4} textAnchor="middle" className="fill-[#788292] font-mono text-[9px]">
            D15
          </text>
          <text x={width - padX} y={height - 4} textAnchor="end" className="fill-[#788292] font-mono text-[9px]">
            D30
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 font-mono-tabular">
          <span className="flex items-center gap-1.5 text-[#ffb259]">
            <span className="h-0.5 w-4 bg-[#ff8a2a]" aria-hidden="true" />
            {t.doNothingLegend}
          </span>
          <span className="flex items-center gap-1.5 text-[#34d399]">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#34d399]" aria-hidden="true" />
            {t.avoidableLegend}
          </span>
        </div>

        {last && (
          <div className="font-mono-tabular text-[11px] text-[#a1aab8]">
            {t.cumCigLabel}:{' '}
            <span className="font-semibold text-[#ffb259]">{last.cumulative_cigarettes_do_nothing}</span>
            {' vs '}
            <span className="font-semibold text-[#34d399]">{last.cumulative_cigarettes_avoidable}</span>
          </div>
        )}
      </div>
    </section>
  )
}
