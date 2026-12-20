import { test, expect } from '@playwright/test'
const url = '/hokkaido/public/'
test('incomplete first visit offers recovery instead of a blank screen', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/photos-S-0-*.js', (r) => r.abort())
  await page.goto(url)
  await expect(page.getByRole('button', { name: '重新载入' })).toBeVisible()
  await page.unroute('**/photos-S-0-*.js')
  await page.getByRole('button', { name: '重新载入' }).click()
  await expect(page.locator('#cards article')).toHaveCount(140)
  expect(errors).toEqual([])
})
test('first visit uses only app files and offline map covers every city', async ({ page, context }) => {
  const unexpected = []
  context.on('request', (r) => {
    const u = new URL(r.url())
    if (
      u.protocol !== 'blob:' &&
      (u.origin !== 'http://127.0.0.1:41963' ||
        !u.pathname.startsWith(url) ||
        u.search ||
        r.method() !== 'GET')
    )
      unexpected.push(r.url())
  })
  await page.goto(url)
  await page.waitForFunction(() => document.documentElement.dataset.offline === 'ready')
  await context.setOffline(true)
  await page.reload()
  await page.click('[data-do=map]')
  for (const c of 'SOHTA') {
    await page.click('#mapCity')
    await page.click('[data-city=' + c + ']')
    await expect(page.locator('#atlas path').first()).toBeAttached()
    await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()
  }
  expect(unexpected).toEqual([])
})
test('catalog retirement and a repeat visit survive updates and rescheduling', async ({ page }) => {
  await page.goto(url)
  await page.click('[data-do=plan]')
  await page.click('#backup')
  const entry = {
    id: 'S999',
    n: '旧书屋',
    a: '旧街',
    c: 'S',
    t: '书',
    b: '留作回忆',
    xy: [43.06, 141.35],
  }
  const day = (date, done) => ({ date, city: 'S', note: 'memo', stops: [{ id: entry.id, done }] })
  const data = {
    version: 1,
    places: [],
    refs: { S999: entry },
    favorites: ['S999'],
    days: [day('2029-04-02', false), { date: '2029-04-03', city: 'S', note: '', stops: [] }],
    held: [day('2029-04-01', true)],
  }
  await page.setInputFiles('#restore', {
    name: 'saved.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.click('#importOK')
  await page.click('[data-held="0"]')
  await expect(page.locator('#toast')).toContainText('已有')
  await expect(page.locator('[data-held]')).toHaveCount(1)
  await page.click('[data-day="1"]')
  await page.click('[data-held="0"]')
  await expect(page.locator('[data-row=S999]')).toHaveClass(/done/)
  await page.click('#close')
  await page.click('#filters [data-tag=saved]')
  await expect(page.locator('#cards')).toContainText('旧书屋')
  await page.click('[data-open=S999]')
  await page.click('[data-locate=S999]')
  await expect(page.locator('#peek')).toContainText('旧书屋')
})
test('invalid device data still allows browsing and explicitly confirmed recovery', async ({
  page,
}) => {
  await page.goto(url)
  await page.waitForSelector('#cards article')
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('north-public-v2')
        req.onsuccess = () => {
          const tx = req.result.transaction('trip', 'readwrite')
          tx.objectStore('trip').put({ version: 99, rev: 3 }, 'current')
          tx.oncomplete = () => resolve()
        }
      }),
  )
  await page.reload()
  await expect(page.locator('#cards article')).toHaveCount(140)
  await page.click('[data-do=plan]')
  await page.click('#backup')
  await page.setInputFiles('#restore', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ version: 1, days: [], places: [], refs: {}, held: [], favorites: [] }),
    ),
  })
  await page.click('#importOK')
  await expect(page.locator('#toast')).toContainText('恢复完成')
})
test('manual link to a catalog branch keeps the private text and its own ID', async ({ page }) => {
  await page.goto(url)
  await page.click('[data-do=add]')
  await page.fill('#placeName', 'Brown Books Vintage')
  await page.fill('#placeAddress', 'https://maps.app.goo.gl/test')
  await page.fill('#memo', 'personalExample')
  await page.click('#savePlace')
  await page.click('#savePlace')
  await page.locator('[data-open^=local-]').first().click()
  await page.click('[data-associate=S01]')
  await expect(page.locator('[data-disconnect]')).toBeVisible()
  await page.reload()
  await page.locator('[data-open^=local-]').first().click()
  await expect(page.locator('#detail')).toContainText('personalExample')
  await expect(page.locator('#detail [data-open=S01]').first()).toBeVisible()
  await page.click('[data-disconnect]')
  await expect(page.locator('[data-associate=S01]')).toBeVisible()
})
