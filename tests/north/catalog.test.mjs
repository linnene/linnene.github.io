import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
test('expanded catalog keeps branch identities and offline images', () => {
  const dir = 'north/catalog/'
  assert.ok(existsSync(dir + 'places.json'), 'Public catalog missing')
  const places = JSON.parse(readFileSync(dir + 'places.json'))
  const ids = new Map(places.map((p) => [p.id, p]))
  assert.equal(ids.size, places.length)
  for (const [city, min] of Object.entries({ S: 140, O: 54, T: 36, H: 96, A: 46 })) {
    assert.ok(places.filter((p) => p.c === city).length >= min, city)
  }
  assert.match(ids.get('H47').n, /五稜郭/)
  assert.match(ids.get('H48').n, /漁火通/)
  for (const p of places) {
    assert.ok(p.xy.length === 2 && p.xy[0] > 40 && p.xy[0] < 44 && p.xy[1] > 139 && p.xy[1] < 142, p.id)
    assert.ok(p.cap && p.b && p.src.startsWith('https://'), p.id)
    assert.equal('mine' in p, false)
    assert.doesNotMatch(
      JSON.stringify(p),
      /我选的|已订酒店|Hotel\s+N\w+|(?:^|\s)\d{1,2}\/\d{1,2}(?:\s|$)|取\s*JR\s*票/i,
    )
    assert.ok(!p.t.includes('私') && existsSync('north/assets/' + p.im), p.id)
  }
})
test('public captions never assume a specific onward journey', () => {
  const places = JSON.parse(readFileSync('north/catalog/places.json'))
  for (const p of places)
    assert.doesNotMatch(p.cap + p.b, /天后你|取完.{0,5}票|最后一晚|回旅馆|你也要|你的行程/, p.id)
})
