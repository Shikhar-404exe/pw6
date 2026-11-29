import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('renders VECTRA pre-mortem dashboard, toggles Hindi, and passes axe a11y', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: /EVERY BREATH LEAVES EVIDENCE/i })).toBeVisible()
  await expect(page.locator('#avoidable')).toBeVisible()
  await expect(page.locator('#channels')).toBeVisible()
  await expect(page.locator('#timeline')).toBeVisible()
  await expect(page.locator('#tipping')).toBeVisible()

  // Accessibility check on dark obsidian + amber palette (EN)
  const axeEn = await new AxeBuilder({ page }).analyze()
  expect(axeEn.violations).toEqual([])

  // Capture desktop screenshot for visual inspection
  await page.screenshot({ path: 'test-results/desktop-en.png', fullPage: true })

  // Switch to Hindi and verify bilingual update
  await page.getByRole('button', { name: 'हिन्दी' }).click()
  await expect(page.getByRole('heading', { name: /हर सांस सबूत छोड़ती है/i })).toBeVisible()

  // Mobile viewport check (375px) for horizontal overflow
  await page.setViewportSize({ width: 375, height: 812 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})
