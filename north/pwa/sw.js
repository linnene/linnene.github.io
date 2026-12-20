const ROOT = self.registration.scope
const RELEASE = __RELEASE__
const PREFIX = 'north-public:',
  CURRENT = PREFIX + RELEASE.version
const FILES = new Map(
  Object.entries(RELEASE.resources).map(([file, sha]) => [new URL(file, ROOT).href, sha]),
)
const PAGE = new URL('index.html', ROOT).href
async function match(response, hash) {
  if (!response || !response.ok) return false
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('') === hash
}
async function install() {
  const target = await caches.open(CURRENT)
  const old = await Promise.all(
    (await caches.keys())
      .filter((k) => k.startsWith(PREFIX) && k !== CURRENT)
      .map((k) => caches.open(k)),
  )
  const pending = Array.from(FILES.keys()).filter((k) => k !== PAGE)
  const store = async (url) => {
    const hash = FILES.get(url)
    if (await match(await target.match(url), hash)) return
    let r
    for (const cache of old) {
      r = await cache.match(url)
      if (await match(r, hash)) return target.put(url, r)
    }
    r = await fetch(url, { cache: 'force-cache' })
    if (!(await match(r, hash))) r = await fetch(url, { cache: 'reload' })
    if (!(await match(r, hash))) throw Error('Incomplete map update')
    await target.put(url, r)
  }
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (pending.length) await store(pending.pop())
    }),
  )
  await store(PAGE)
}
self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const k of await caches.keys())
        if (k.startsWith(PREFIX) && k !== CURRENT) await caches.delete(k)
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  const url = new URL(e.request.url)
  url.hash = ''
  url.search = ''
  const key = url.href === ROOT ? PAGE : url.href
  if (!FILES.has(key)) return
  e.respondWith(
    (async () => {
      const cache = await caches.open(CURRENT)
      const saved = await cache.match(key)
      if (saved) return saved
      const r = await fetch(e.request)
      if (await match(r, FILES.get(key))) await cache.put(key, r.clone())
      return r
    })(),
  )
})
// The waiting worker only activates on explicit request from this map.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'apply-map-update' && event.source?.url?.startsWith(ROOT)) {
    event.waitUntil(self.skipWaiting())
  }
})
