import { test, expect } from '@playwright/test'
const url = '/hokkaido/public/'
test('device isolation and portable local state', async ({ browser, page }) => {
  const b = await browser.newPage()
  try {
    await page.goto(url)
    await page.locator('[data-fav=S01]').first().click()
    await expect(page.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'true')
    await b.goto(url)
    await expect(b.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'false')
    await page.locator('[data-do=add]').first().click()
    await page.fill('#placeName', 'quiet-测试点 <b>')
    await page.fill('#placeAddress', 'privateTestStreet')
    await page.click('#savePlace')
    await expect(page.locator('#cards')).toContainText('quiet-测试点 <b>')
    await page.click('[data-do=plan]')
    await page.click('#dates')
    await page.fill('#from', '2028-02-28')
    await page.fill('#to', '2028-03-01')
    await page.click('#applyDates')
    await expect(page.locator('[data-day]')).toHaveCount(3)
    await page.click('#backup')
    const download = page.waitForEvent('download')
    await page.click('#json')
    await b.click('[data-do=plan]')
    await b.click('#backup')
    await b.setInputFiles('#restore', await (await download).path())
    await b.click('#importOK')
    await expect(b.locator('[data-day]')).toHaveCount(3)
    await b.reload()
    await expect(b.locator('#cards')).toContainText('quiet-测试点 <b>')
  } finally {
    await b.close()
  }
})
test('public offline after reopening and visiting the blog', async ({ context, page }) => {
  const bad = []
  context.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().includes('privateTestStreet')) bad.push(r.url())
  })
  await page.goto(url)
  await page.waitForFunction(
    () => document.documentElement.dataset.offline === 'ready',
    {},
    { timeout: 27000 },
  )
  await page.goto('/')
  const p = await context.newPage()
  await context.setOffline(true)
  await p.goto(url)
  await expect(p.locator('#cards article')).toHaveCount(140)
  await p.click('[data-do=add]')
  await p.fill('#placeName', 'cafe')
  await p.fill('#placeAddress', 'privateTestStreet')
  await p.click('#savePlace')
  await expect(p.locator('#cards')).toContainText('cafe')
  await p.reload()
  await expect(p.locator('#cards')).toContainText('cafe')
  await context.setOffline(false)
  await p.reload()
  expect(bad).toEqual([])
})
