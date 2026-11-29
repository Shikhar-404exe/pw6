import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('Worst-Case Air App', () => {
  it('renders headline, language toggle, and run button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/health')) {
          return {
            ok: true,
            json: async () => ({
              status: 'nominal',
              service: 'worst-case-air',
              gemini_configured: false,
              maps_air_configured: false,
              firestore_enabled: false,
              models: { parser: 'gemini-2.5-flash', narrator: 'gemini-2.5-pro' },
            }),
          }
        }
        return {
          ok: false,
          status: 503,
          json: async () => ({ detail: 'Offline in unit test' }),
        }
      }),
    )

    render(<App />)
    expect(screen.getByRole('heading', { name: /EVERY BREATH LEAVES EVIDENCE/i })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /RUN PRE-MORTEM/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toBeTruthy()
  })
})
