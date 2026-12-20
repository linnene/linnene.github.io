import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const sha = (s) => createHash('sha256').update(s).digest('hex')
const root = 'https://example.org/hokkaido/public/'
const source = readFileSync('north/pwa/sw.js', 'utf8')
for (const problem of ['broken', 'quota', 'offline', 'success'])
  test('partial updates keep working offline until activation: ' + problem, async () => {
    const existing = 'north-public:old',
      updated = 'north-public:new',
      legacy = 'north-trip:old'
    const cacheNames = new Map(),
      events = {},
      requests = []
    const caches = {
      keys: async () => [...cacheNames.keys()],
      open: async (name) => {
        if (!cacheNames.has(name)) cacheNames.set(name, new Map())
        const db = cacheNames.get(name)
        return {
          match: async (url) => db.get(url)?.clone(),
          put: async (url, res) => {
            if (name === updated && url.endsWith('new.js') && problem === 'quota')
              throw new Error('QuotaExceededError')
            db.set(url, res.clone())
          },
        }
      },
      delete: async (name) => cacheNames.delete(name),
    }
    const prev = await caches.open(existing)
    await prev.put(root + 'base.js', new Response('map'))
    await prev.put(root + 'index.html', new Response('old'))
    await caches.open(legacy)
    const files = { 'index.html': 'new', 'base.js': 'map', 'new.js': 'gallery' }
    const release = {
      version: 'new',
      resources: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha(v)])),
    }
    const fetch = async (url) => {
      assert.ok(url.startsWith(root))
      requests.push(url.slice(root.length))
      if (problem === 'offline') throw Error('network unavailable')
      return new Response(problem === 'broken' ? 'damaged' : files[url.slice(root.length)])
    }
    const self = {
      registration: { scope: root },
      clients: { claim: async () => {} },
      addEventListener: (event, run) => (events[event] = run),
    }
    runInNewContext(source.replace('__RELEASE__', JSON.stringify(release)), {
      self,
      URL,
      crypto,
      caches,
      fetch,
    })
    const fire = (k) => new Promise((resolve) => events[k]({ waitUntil: resolve }))
    if (problem === 'success') {
      await fire('install')
      assert.equal(await (await prev.match(root + 'index.html')).text(), 'old')
      await fire('activate')
      assert.ok(!cacheNames.has(existing))
      assert.equal(await (await (await caches.open(updated)).match(root + 'index.html')).text(), 'new')
    } else {
      await assert.rejects(fire('install'))
      assert.ok(cacheNames.has(existing))
      assert.equal(await (await prev.match(root + 'index.html')).text(), 'old')
      assert.equal(await (await caches.open(updated)).match(root + 'index.html'), undefined)
    }
    assert.ok(cacheNames.has(legacy))
    assert.ok(!requests.includes('base.js'))
  })
