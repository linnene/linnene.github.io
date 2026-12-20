const paths = {
  album: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  book: 'M12 6C9 4 6 4 3 4v15q5 0 9 2 4-2 9-2V4q-5 0-9 2v15',
  plan: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5',
  add: 'M12 4v16M4 12h16',
  close: 'M6 6l12 12M18 6 6 18',
  heart: 'M12 21 4 13C-2 6 6 0 12 7 18 0 26 6 20 13Z',
  point: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M12 7v6M9.4 8.5l5.2 3M9.4 11.5l5.2-3',
  near: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 2v4m0 12v4M2 12h4m12 0h4m-8 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M11 11h1v5m-1 0h3M12 7v.5',
  styles: 'M3 8l9-5 9 5-9 5-9-5M3 12l9 5 9-5M3 16l9 5 9-5',
  down: 'M6 9l6 6 6-6',
  fit: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  copy: 'M9 8h11v13H9zM5 16H4V3h11v1',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  food: 'M4 3v6a3 3 0 1 0 6 0V3M7 3v18M18 3v18m0-18q-5 5-4 11h4',
  up: 'M6 14l6-6 6 6',
  next: 'M10 6l6 6-6 6',
}
export const icon = (k) =>
  '<svg aria-hidden="true" class="i" viewBox="0 0 24 24"><path d="' + paths[k] + '"/></svg>'
export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const $ = (id) => document.getElementById(id)
export const link = (title, url, cls = '') =>
  url && /^https?:\/\//.test(url)
    ? `<a class="${cls}" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(title)} ↗</a>`
    : ''
export const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
let job
export function reveal(el, name) {
  clearInterval(job)
  el.setAttribute('aria-label', name)
  el.textContent = name
  if (!motion()) return
  let i = 0
  job = setInterval(() => {
    el.textContent =
      name.slice(0, ++i) + Array.from(name.slice(i), (_, j) => '.+*~'[(i + j) % 4]).join('')
    if (i >= name.length) clearInterval(job)
  }, 27)
}
export function burst(rect) {
  if (!motion()) return
  for (let i = 0; i < 7; i++) {
    const n = document.createElement('i'),
      a = (i * 6.28) / 7
    n.className = 'spark'
    n.textContent = '*.+*.+*'[i]
    n.ariaHidden = 'true'
    n.style.left = rect.left + rect.width / 2 - 4 + 'px'
    n.style.top = rect.top + rect.height / 2 - 8 + 'px'
    ;($('panel').open ? $('panel') : document.body).append(n)
    n.animate(
      [
        { transform: 'scale(.4)' },
        { opacity: 1, offset: 0.4 },
        { opacity: 0, transform: `translate(${Math.sin(a) * 34}px,${Math.cos(a) * 31 - 9}px)` },
      ],
      { duration: 420, easing: 'ease-out' },
    ).onfinish = () => n.remove()
  }
}
export const dateLabel = (s) => s.slice(5).replace('-', ' / ')
export const yyyy = (s) => s.slice(0, 4)
export const dayName = (s) => '周' + '日一二三四五六'[new Date(s).getUTCDay()]
