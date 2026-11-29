import { describe, expect, it } from 'vitest'
import { getFallbackBaselineBrowser, runSimulationBrowser } from './emissionModel'

describe('Browser deterministic emission model parity', () => {
  it('computes bounded ranges, 100% shares, 30d timeline, and avoidable comparison', () => {
    const baseline = getFallbackBaselineBrowser('Gurugram Sector 56')
    const sim = runSimulationBrowser(
      {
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
      },
      baseline,
    )

    expect(sim.combined_pm25.low).toBeLessThan(sim.combined_pm25.high)
    const shareSum = sim.source_breakdown.reduce((acc, s) => acc + s.share_percent, 0)
    expect(Math.abs(shareSum - 100)).toBeLessThanOrEqual(0.2)
    expect(sim.timeline_30d).toHaveLength(30)
    expect(sim.top_levers).toHaveLength(3)
    expect(sim.avoidable_share_percent_low).toBeGreaterThan(30)
    expect(sim.avoidable_share_percent_high).toBeLessThan(70)
    expect(sim.comparison[1].pm25_high).toBeLessThan(sim.comparison[0].pm25_high)
  })
})
