import { KeyRound, X } from 'lucide-react'
import { useState } from 'react'
import { getBrowserApiKeys, setBrowserApiKeys } from '../engine/browserServices'
import type { LanguageCode } from '../types/simulation'

interface ApiKeyPanelProps {
  language: LanguageCode
  open: boolean
  onClose: () => void
  onApplied: () => void
}

export function ApiKeyPanel({ language, open, onClose, onApplied }: ApiKeyPanelProps) {
  const initial = getBrowserApiKeys()
  const [geminiKey, setGeminiKey] = useState(initial.geminiKey)
  const [mapsKey, setMapsKey] = useState(initial.mapsKey)

  if (!open) return null

  const isHi = language === 'hi'

  return (
    <section
      aria-label="Optional Google API keys"
      className="instrument-panel border-[#ff8a2a]/50 p-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#252a33] pb-2.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#ffb259]" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold tracking-[0.1em] text-[#f3f4f6] uppercase">
            {isHi ? 'वैकल्पिक लाइव GOOGLE API कुंजियाँ (ब्राउज़र सत्र)' : 'OPTIONAL LIVE GOOGLE API KEYS (SESSION ONLY)'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close API key panel"
          className="cursor-pointer p-1 text-[#9ca3af] hover:text-[#f3f4f6]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-xs text-[#9ca3af]">
        {isHi
          ? 'कुंजियाँ केवल आपके ब्राउज़र के sessionStorage में रहती हैं। इनके बिना भी सटीक मॉडल और फ़ॉलबैक बेसलाइन पूरी तरह काम करते हैं।'
          : 'Keys stay strictly in browser sessionStorage and are never uploaded or saved to disk. Without keys, the deterministic model and fallback baseline run fully offline.'}
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-[#a1aab8]">
          <span className="font-mono-tabular block text-[11px] uppercase">GEMINI_API_KEY (AI Studio)</span>
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIza..."
            className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-3 text-xs text-[#f3f4f6]"
          />
        </label>
        <label className="block text-xs text-[#a1aab8]">
          <span className="font-mono-tabular block text-[11px] uppercase">GOOGLE_MAPS_API_KEY (Geocoding + Air Quality)</span>
          <input
            type="password"
            value={mapsKey}
            onChange={(e) => setMapsKey(e.target.value)}
            placeholder="AIza..."
            className="font-mono-tabular mt-1 min-h-[40px] w-full border border-[#252a33] bg-[#07080a] px-3 text-xs text-[#f3f4f6]"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setGeminiKey('')
            setMapsKey('')
            setBrowserApiKeys('', '')
            onApplied()
            onClose()
          }}
          className="hardware-btn-secondary min-h-[38px] cursor-pointer px-3 font-mono-tabular text-xs uppercase"
        >
          {isHi ? 'साफ़ करें' : 'CLEAR KEYS'}
        </button>
        <button
          type="button"
          onClick={() => {
            setBrowserApiKeys(geminiKey, mapsKey)
            onApplied()
            onClose()
          }}
          className="hardware-btn-primary min-h-[38px] cursor-pointer px-4 font-mono-tabular text-xs font-semibold uppercase"
        >
          {isHi ? 'लागू करें व पुनः चलाएं' : 'SAVE TO SESSION & RE-RUN'}
        </button>
      </div>
    </section>
  )
}
