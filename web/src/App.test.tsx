import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('Worst-Case Air App', () => {
  it('renders telemetry, switches demo presets, toggles quick-fill, and translates to Hindi', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'text/html' }),
      }),
    )

    render(<App />)

    expect(screen.getByRole('link', { name: /Skip to main telemetry/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /EVERY BREATH LEAVES EVIDENCE/i })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /RUN PRE-MORTEM/i })).toBeTruthy()
    expect(await screen.findByRole('heading', { name: /AVOIDABLE EXIT:/i })).toBeTruthy()

    // Click Clean Habits preset and verify location updates
    fireEvent.click(screen.getByRole('button', { name: /CLEAN HABITS MODEL/i }))
    const locInput = screen.getByLabelText(/City \/ Locality/i) as HTMLInputElement
    expect(locInput.value).toBe('Noida Sector 62')

    // Toggle quick-fill parameter controls
    fireEvent.click(screen.getByRole('button', { name: /QUICK-FILL PARAMETERS/i }))
    expect(screen.getByLabelText(/Flats/i)).toBeTruthy()

    // Switch language to Hindi and verify translation
    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }))
    expect(await screen.findByRole('heading', { name: /हर सांस सबूत छोड़ती है/i })).toBeTruthy()
  })
})
