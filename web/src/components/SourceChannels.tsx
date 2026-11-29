import { useMemo } from 'react'
import { UI_COPY } from '../i18n/copy'
import type { LanguageCode, SourceContribution } from '../types/simulation'

interface SourceChannelsProps {
  language: LanguageCode
  sources: SourceContribution[]
}

const SLICE_COLORS = ['#ffb259', '#ff8a2a', '#d97706', '#9ca3af', '#60a5fa', '#6b7280']

export function SourceChannels({ language, sources }: SourceChannelsProps) {
  const t = UI_COPY[language]
  const radius = 50
  const circumference = 2 * Math.PI * radius
  const segments = useMemo(
    () =>
      sources.reduce<Array<{ src: SourceContribution; segmentLength: number; offset: number; color: string }>>(
        (acc, src, idx) => {
          const prevTotal = acc.reduce((sum, item) => sum + item.segmentLength, 0)
          const segmentLength = (src.share_percent / 100) * circumference
          acc.push({
            src,
            segmentLength,
            offset: -prevTotal,
            color: SLICE_COLORS[idx % SLICE_COLORS.length],
          })
          return acc
        },
        [],
      ),
    [sources, circumference],
  )

  return (
    <section id="channels" aria-labelledby="channels-heading" className="instrument-panel flex flex-col justify-between p-4">
      <div className="border-b border-[#252a33] pb-2.5">
        <h2 id="channels-heading" className="font-display text-lg font-semibold tracking-[0.12em] text-[#f3f4f6] uppercase">
          {t.channelsTitle}
        </h2>
        <p className="mt-0.5 text-xs text-[#9ca3af]">{t.channelsSub}</p>
      </div>

      <div className="my-4 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-36 w-36" role="img" aria-label="Source share donut chart">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#1b1f27" strokeWidth="16" />
          {segments.map(({ src, segmentLength, offset, color }) => (
            <circle
              key={src.id}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="16"
              strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
              strokeDashoffset={offset}
              transform="rotate(-90 70 70)"
            />
          ))}
          <text x="70" y="67" textAnchor="middle" className="fill-[#f3f4f6] font-mono text-sm font-bold">
            100%
          </text>
          <text x="70" y="83" textAnchor="middle" className="fill-[#9ca3af] font-mono text-[9px]">
            PM2.5 LOAD
          </text>
        </svg>
      </div>

      <ul className="space-y-2">
        {sources.map((src, idx) => (
          <li
            key={src.id}
            className="flex items-center justify-between gap-2 border-b border-[#1c2028] pb-1.5 text-xs last:border-none"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0"
                style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="truncate text-[#e5e7eb]">
                {language === 'hi' ? src.label_hi : src.label_en}
              </span>
              {src.assumption && (
                <span
                  title={src.citation}
                  className="shrink-0 border border-[#373f4d] px-1 py-0.5 font-mono-tabular text-[9px] text-[#9ca3af]"
                >
                  {t.assumptionBadge}
                </span>
              )}
            </div>
            <div className="shrink-0 text-right font-mono-tabular">
              <span className="font-semibold text-[#ffb259]">{src.share_percent}%</span>
              <span className="ml-2 text-[11px] text-[#9ca3af]">
                {Math.round(src.pm25_low)}–{Math.round(src.pm25_high)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
