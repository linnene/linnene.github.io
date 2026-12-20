export function download(data, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
const inline = (v) => JSON.stringify(v).replaceAll('<', '\\u003c')
export async function exportPocket(trip) {
  const doc = document.implementation.createHTMLDocument()
  doc.documentElement.innerHTML = window.NorthShell
  const head = doc.head
  head.querySelectorAll('link').forEach((n) => n.remove())
  doc.querySelectorAll('script[src]').forEach((n) => n.remove())
  const node = doc.createElement('script')
  node.id = 'personal'
  node.textContent =
    'window.NorthPocket=' +
    inline(trip) +
    ';window.NorthMaps=' +
    inline(window.NorthMaps) +
    ';window.NorthImages=' +
    inline(window.NorthImages)
  doc.getElementById('personal')?.remove()
  head.append(node)
  const files = '<!doctype html>' + doc.documentElement.outerHTML
  download(new Blob([files], { type: 'text/html;charset=utf-8' }), '雪岸·随身地图.html')
}
// One listener set per window. Updating never closes another tab's unsaved form.
const scope = new URL('./', location.href).href
const flags = document.documentElement.dataset
let registration,
  starting,
  lastCheck = 0,
  applying = false,
  updateReady = false
const button = () => document.getElementById('checkUpdate')
function renderStatus(label) {
  const b = button()
  if (b) {
    b.textContent = label || (updateReady ? '更新并重开' : '检查更新')
    document.getElementById('offlineStatus').textContent =
      flags.offline === 'ready' ? '地图和照片可离线打开' : '离线保存尚未确认'
  }
}
export function updateLabel() {
  return updateReady ? '更新并重开' : '检查更新'
}
function canRestart() {
  return !document.getElementById('panel').open || !!button()
}
async function verifyLocal(toast, manual) {
  const name = 'north-public:' + flags.version
  if (registration?.active?.state !== 'activated') return
  const saved = (await caches.has(name))
    ? new Set((await (await caches.open(name)).keys()).map((r) => r.url))
    : new Set()
  if (
    !saved.has(scope + 'index.html') ||
    [...document.scripts].some((s) => s.src && !saved.has(s.src))
  ) {
    delete flags.offline
    if (manual) toast('离线资源不完整，请联网重新打开地图')
    renderStatus()
    return false
  }
  flags.offline = 'ready'
  renderStatus()
  try {
    if (localStorage.getItem('north-public-ready') !== name) {
      localStorage.setItem('north-public-ready', name)
      toast('地图和照片已保存，可离线打开')
    }
  } catch {}
  return true
}
function offer(toast) {
  if (applying) return
  const fresh = !updateReady
  updateReady = true
  renderStatus()
  if (fresh && canRestart() && !button()) toast('新版已保存', '更新并重开', () => activate(toast))
}
function activate(toast) {
  if (!canRestart() || applying) return
  const worker = registration?.waiting
  if (!worker) {
    if (updateReady && registration?.active?.state === 'activated') location.reload()
    return
  }
  applying = true
  renderStatus('正在重开…')
  const timer = setTimeout(() => {
    applying = false
    renderStatus()
    toast('请关闭地图窗口再重新打开')
  }, 12000)
  const done = () => {
    if (worker.state === 'activated') {
      clearTimeout(timer)
      location.reload()
    }
  }
  worker.addEventListener('statechange', done)
  worker.postMessage({ type: 'apply-map-update' })
  done()
}
async function setup(toast) {
  const sw = navigator.serviceWorker
  registration = await sw.register('./sw.js', { scope, updateViaCache: 'none' })
  lastCheck = Date.now()
  function installing() {
    const worker = registration.installing
    if (!worker) return
    const previous = !!registration.active
    if (previous) renderStatus('正在下载更新…')
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && previous) offer(toast)
      if (worker.state === 'activated' && !previous) verifyLocal(toast, false).catch(() => {})
      if (worker.state === 'redundant' && !applying) {
        renderStatus()
        if (button()) toast(previous ? '更新未完成，仍可用旧版' : '离线保存未完成，联网后重试')
      }
    })
  }
  registration.addEventListener('updatefound', installing)
  installing()
  if (registration.waiting) offer(toast)
  const openingController = sw.controller
  sw.addEventListener('controllerchange', () => {
    if (applying) return
    if (openingController?.scriptURL === scope + 'sw.js' && sw.controller !== openingController)
      offer(toast)
    else verifyLocal(toast, false).catch(() => {})
  })
  // Regain connectivity even when Android has kept the app alive for several days.
  window.addEventListener('online', () => refresh(toast, false))
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && navigator.onLine && Date.now() - lastCheck > 1800000) refresh(toast, false)
  })
}
async function refresh(toast, manual) {
  try {
    if (manual && updateReady) return activate(toast)
    if (registration.waiting) return offer(toast)
    if (!navigator.onLine) {
      if (manual) toast('当前离线，恢复联网后自动检查')
      return
    }
    if (!registration.installing) {
      if (manual) renderStatus('正在检查…')
      lastCheck = Date.now()
      await registration.update()
    }
    if (registration.waiting) return offer(toast)
    if (registration.installing) return renderStatus('正在下载…')
    if (manual && (await verifyLocal(toast, true))) toast('已是最新版，地图和照片可离线使用')
  } catch {
    renderStatus()
    if (manual) toast('暂时无法更新，请稍后重试')
  }
}
export async function cacheApp(toast, manual = false) {
  if (location.protocol === 'file:' || window.NorthPocket || !('serviceWorker' in navigator)) return
  try {
    if (!starting)
      starting = setup(toast).catch((e) => {
        starting = null
        throw e
      })
    await starting
    if (manual) return refresh(toast, true)
    const saved = await verifyLocal(toast, false)
    if (saved && navigator.onLine && !registration.installing && !registration.waiting)
      refresh(toast, false)
  } catch {
    if (manual) toast('离线保存未完成，请联网后再试')
    else window.addEventListener('online', () => cacheApp(toast), { once: true })
  }
}
