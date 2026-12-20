import { test, expect } from '@playwright/test'
const url = '/hokkaido/public/'
for (const width of [360, 393, 430, 1280])
  test('album and map at ' + width, async ({ page }) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: 850 })
    await page.goto(url)
    await expect(page.locator('#cards article')).toHaveCount(140)
    await expect(page.locator('body')).not.toContainText('我选的')
    await page.locator('#city').click()
    await page.locator('[data-city=H]').click()
    await expect(page.locator('#cards article')).toHaveCount(96)
    await page.locator('#filters [data-tag="餐"]').click()
    await page.locator('[data-open=H47]').first().click()
    await page.locator('[data-locate=H47]').click()
    await expect(page.locator('#atlas path').first()).toBeAttached()
    await expect(page.locator('#peek')).toContainText('六花亭')
    await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
