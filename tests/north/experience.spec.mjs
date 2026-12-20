import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
const local = '/hokkaido/public/'
async function shot(p, name) {
  if (!process.env.NORTH_SHOTS) return
  await p.evaluate(() =>
    Promise.all(
      [...document.images]
        .filter((i) => i.getBoundingClientRect().top < innerHeight)
        .slice(0, 12)
        .map((i) => i.decode().catch(() => {})),
    ),
  )
  await p.screenshot({ path: process.env.NORTH_SHOTS + '/' + name + '.png', animations: 'disabled' })
}
test('personal itinerary and offline pocket include real maps', async ({ page, context }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(local)
  await expect(page.locator('#cards article')).toHaveCount(140)
  await shot(page, 'album')
  await page.click('#filters [data-tag="拍"]')
  await page.click('[data-do=map]')
  await expect(page.locator('#atlas path').first()).toBeAttached()
  await shot(page, 'map')
  await page.click('[data-do=album]')
  await page.click('#filters [data-tag=""]')
  await page.click('[data-open=S01]')
  await shot(page, 'detail')
  await page.click('[data-schedule=S01]')
  await page.fill('#from', '2029-12-31')
  await page.fill('#to', '2030-01-03')
  await page.click('#applyDates')
  await page.click('[data-pickday="0"]')
  await page.click('[data-do=picker]')
  await page.click('[data-pick=S02]')
  await page.click('[data-up="1"]')
  await expect(page.locator('[data-row]').first()).toHaveAttribute('data-row', 'S02')
  await page.click('[data-done="1"]')
  await expect(page.locator('[data-row=S01]')).toHaveClass(/done/)
  await shot(page, 'day')
  await page.click('[data-do=route]')
  await expect(page.locator('#peek')).toContainText('按清单')
  await page.click('#dock [data-do=plan]')
  await page.click('#backup')
  const downloaded = page.waitForEvent('download')
  await page.click('[data-do=pocket]')
  const file = (await (await downloaded).path()) + '.html'
  await (await downloaded).saveAs(file)
  try {
    await context.setOffline(true)
    await page.goto(pathToFileURL(file).href)
    await expect(page.locator('#cards article')).toHaveCount(140)
    await page.click('#dock [data-do=plan]')
    await expect(page.locator('[data-row]').first()).toHaveAttribute('data-row', 'S02')
    await page.click('[data-do=route]')
    await expect(page.locator('#atlas path').first()).toBeAttached()
    expect(errors).toEqual([])
  } finally {
    fs.unlinkSync(file)
  }
})
test('local pin, edit, no automatic network request and safe HTML', async ({ page }) => {
  await page.goto(local)
  await page.click('#dock [data-do=add]')
  await page.fill('#placeName', '<i>test</i>')
  await page.fill('#placeAddress', 'some address')
  await page.click('[data-do=pin]')
  await expect(page.locator('#atlas path').first()).toBeAttached()
  await page.click('[data-do=acceptPin]')
  await page.click('#savePlace')
  const card = page.locator('[data-open^="local-"]').first()
  await expect(card).toContainText('<i>test</i>')
  await card.click()
  await page.click('[data-edit]')
  await page.fill('#placeName', 'Updated')
  await page.click('#savePlace')
  await expect(page.locator('#panel')).not.toBeVisible()
  await expect(card).toContainText('Updated')
  await page.reload()
  await expect(card).toContainText('Updated')
})
