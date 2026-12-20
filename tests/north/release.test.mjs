import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkRelease } from '../../tools/north/verify.mjs'
const root = 'dist/hokkaido/public'
test('installation files are identical to the offline release', () => {
  const result = checkRelease(root)
  assert.deepEqual(result.errors, [])
  assert.ok(result.bytes > 1000000)
})
test('protect the app scope, archive and private fields', () => {
  for (const [path, mutate, reason] of [
    ['index.html', (h) => h + '<script src="https://example.org/a.js"></script>', 'external'],
    ['index.html', (h) => h + 'window.NorthPocket={"private":true}', 'personal'],
    ['manifest.webmanifest', (h) => h.replaceAll('/hokkaido/public/', '/hokkaido/'), 'scope'],
    ['index.html', (h) => h + '//# sourceMappingURL=old.js.map', 'source map'],
    ['index.html', (h) => h + '{"mine":true}', 'personal'],
    ['index.html', (h) => h + '{"travelDates":["2027-01-14"]}', 'personal'],
    ['index.html', (h) => h.replace(/<script src="[^"]+photos-[^"]+"><\/script>/, ''), 'pack'],
    ['icons/icon-192.png', () => null, 'missing'],
  ]) {
    const result = checkRelease(root, (f) =>
      f === path ? mutate(readFileSync(root + '/' + path, 'utf8')) : readFileSync(root + '/' + f),
    )
    assert.ok(
      result.errors.some((e) => e.includes(reason)),
      reason,
    )
  }
})
