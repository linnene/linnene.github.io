import { test, expect } from '@playwright/test'
const root = '/hokkaido/',
  url = root + 'public/'
for (const first of [true, false])
  test('offline scopes coexist, public first = ' + first, async ({ page, context }) => {
    const legacy = async () => {
      await page.goto(root)
      await page.waitForFunction(async () =>
        (await navigator.serviceWorker.getRegistrations()).some(
          (r) => r.scope === location.origin + '/hokkaido/' && r.active?.state === 'activated',
        ),
      )
    }
    const shared = async () => {
      await page.goto(url)
      await page.waitForFunction(() => document.documentElement.dataset.offline === 'ready')
    }
    if (first) {
      await shared()
      await legacy()
    } else {
      await legacy()
      await shared()
    }
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await context.setOffline(true)
    await page.goto(root)
    await expect(page.locator('html')).toHaveAttribute('data-guide', /^open-/)
    await page.goto(url)
    await expect(page.locator('#cards article')).toHaveCount(140)
    await expect(page.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'false')
    if (first) {
      const failures = await page.evaluate(async () => {
        let failures = []
        for (const p of window.NorthData) {
          const img = new Image()
          img.src = p.im
          try {
            await img.decode()
          } catch {
            failures.push(p.id)
          }
        }
        return failures
      })
      expect(failures).toEqual([])
    }
  })
test('street address and non-location links', async ({ page }) => {
  await page.goto(url)
  await page.click('[data-open=S01]')
  await expect(page.locator('.copy')).toContainText('札幌市 中央区北5条')
  await page.click('#close')
  await page.click('[data-do=add]')
  await page.fill('#placeName', '街景')
  await page.fill('#placeAddress', 'https://www.google.com/maps/@43.061,141.351,15z')
  await page.click('#savePlace')
  await expect(page.locator('[data-open^=local-]').first()).toContainText('待定位')
})
test('backup validation failure leaves saved data unchanged', async ({ page }) => {
  await page.goto(url)
  await page.click('[data-fav=S01]')
  await expect(page.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'true')
  await page.click('[data-do=plan]')
  await page.click('#backup')
  await page.setInputFiles('#restore', {
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1,"days":[]}'),
  })
  await expect(page.locator('#toast')).toContainText('无法读取')
  await expect(page.locator('#importOK')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('[data-fav=S01]').first()).toHaveAttribute('aria-pressed', 'true')
})

test('a real worker update preserves offline edits and sends no private fields', async ({
  page,
  context,
  request,
}) => {
  const entry = '/upgrade/'
  const marker = 'offline-private-cafe'

  const unsafe = []
  const allowed =
    /^\/upgrade\/(index\.html|sw\.js|manifest\.webmanifest|icons\/icon-\d+\.png|assets\/[a-zA-Z0-9-]+\.js)?$/
  context.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'blob:') return
    if (
      u.origin !== 'http://127.0.0.1:41963' ||
      !allowed.test(u.pathname) ||
      u.search ||
      r.method() !== 'GET' ||
      r.postData() ||
      JSON.stringify(r.headers()).includes(marker)
    )
      unsafe.push(u.pathname)
  })
  await page.goto(entry)
  await page.waitForFunction(() => document.documentElement.dataset.offline === 'ready')
  const old = await page.locator('html').getAttribute('data-version')
  expect(old).toBe('preview')
  await context.setOffline(true)
  await page.click('#cards [data-fav=S01]')
  await expect(page.locator('#cards [data-fav=S01]')).toHaveAttribute('aria-pressed', 'true')
  await page.click('[data-open=S01]')
  await page.click('[data-schedule=S01]')
  await page.fill('#from', '2031-03-05')
  await page.fill('#to', '2031-03-06')
  await page.click('#applyDates')
  await page.click('[data-pickday="1"]')
  await expect(page.locator('[data-row=S01]')).toBeVisible()
  await page.click('#close')
  await page.click('#dock [data-do=add]')
  await page.fill('#placeName', marker)
  await page.fill('#placeAddress', 'offline-private-cafe-lane')
  await page.fill('#memo', 'offline-private-cafe-notes')
  await page.click('#savePlace')
  await expect(page.locator('#cards')).toContainText(marker)

  await request.post('/advance')
  await context.setOffline(false)
  await page.click('#info')
  const update = page.locator('#checkUpdate')
  await expect(update).toHaveText('更新并重开', { timeout: 9000 })
  await context.setOffline(true)
  await update.click()
  await expect(page.locator('html')).not.toHaveAttribute('data-version', old)
  await page.waitForFunction(() => document.documentElement.dataset.offline === 'ready')
  await page.close()
  const next = await context.newPage()
  const navigation = await next.goto(entry)
  expect(navigation.fromServiceWorker()).toBe(true)
  expect(await next.locator('html').getAttribute('data-version')).not.toBe(old)
  await expect(next.locator('#cards [data-fav=S01]')).toHaveAttribute('aria-pressed', 'true')
  await next.click('#dock [data-do=plan]')
  await next.click('[data-day="1"]')
  await expect(next.locator('[data-row=S01]')).toBeVisible()
  await next.click('#close')
  await next.locator('[data-open^=local-]').first().click()
  await expect(next.locator('#detail')).toContainText(marker + '-notes')
  expect(unsafe).toEqual([])
})
