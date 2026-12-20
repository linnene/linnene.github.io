import {
  cities,
  cats,
  blank,
  dates,
  today,
  changeDates,
  checkLocation,
  isMapLink,
  validate,
} from './trip.mjs'
import { openStore, write, prefs, readStore } from './store.mjs'
import { $, esc, link, icon, motion, burst, reveal, dateLabel, dayName } from './ui.mjs'
import { createMap } from './map.mjs'
import { exportPocket, download, cacheApp, updateLabel } from './portable.mjs'
import './snow.mjs'
const all = window.NorthData,
  original = new Map(all.map((p) => [p.id, p])),
  phone = matchMedia('(max-width:800px)')
const options = prefs(),
  panel = $('panel')
let c = Object.hasOwn(cities, options.c) ? options.c : 'S',
  theme = ['snow', 'old', 'night'].includes(options.theme) ? options.theme : 'snow'
let mode = options.mode === 'map' ? 'map' : 'album',
  tag = '',
  zone = '',
  near = false,
  me = null,
  selected = '',
  trip = blank(),
  activeDay = 0,
  route = false,
  scroll = 0,
  form = null,
  pinning = false,
  previous = null,
  showing = [],
  busy = false,
  toastTimer,
  heldImport = null,
  anyChange = false
const setOf = () => new Set(trip.favorites)
const pos = (id) =>
  trip.places.find((p) => p.id === id) ||
  original.get(id) ||
  (trip.refs[id]
    ? {
        ...trip.refs[id],
        archived: true,
        im: '',
        z: trip.refs[id].c + 'X',
        short: '旧藏',
        zone: '已下架',
        cap: trip.refs[id].b,
      }
    : null)
const records = (saved = false) => [
  ...trip.places.filter((p) => !p.archived),
  ...all,
  ...(saved
    ? trip.favorites.filter((id) => !id.startsWith('local-') && !original.has(id)).map(pos)
    : []),
]
const nameCity = (k) => cities[k][0]
const kind = (p) => cats[[...p.t].find((t) => t !== '远')] || '散步'
const day = () => trip.days[activeDay]
const here = () => records(tag === 'saved').filter((p) => p.c === c)
const img = (p, cls = '') =>
  p.im
    ? `<img class="${cls}" alt="${esc(p.n)}" loading="lazy" decoding="async" src="${p.im}">`
    : `<span class="placeholder ${cls}">${icon('point')}${p.archived ? '已下架' : '我的地点'}</span>`
const cityTitle = (p) => (p.archived ? '已归档' : p.local ? '仅本机' : p.short)
const addr = (p) =>
  p.local || p.photo || p.archived || p.id === 'T13' ? p.a : cities[p.c][2] + ' ' + p.a
const sheet = (body, before = '') => {
  $('detail').innerHTML = before + body
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}
function close() {
  if (panel.open) panel.close()
}
function toast(s, button = '', run = null) {
  clearTimeout(toastTimer)
  const n = $('toast')
  ;(panel.open ? panel : document.body).append(n)
  n.textContent = s
  if (button) {
    const b = document.createElement('button')
    b.textContent = button
    b.onclick = () => {
      n.hidden = true
      run()
    }
    n.append(b)
  }
  n.hidden = false
  toastTimer = setTimeout(() => (n.hidden = true), button ? 4600 : 2650)
}
function finishPanel() {
  if (panel.contains($('toast'))) {
    $('toast').hidden = true
    document.body.append($('toast'))
  }
}
panel.addEventListener('close', () => {
  if (!panel.open) finishPanel()
})
panel.onclick = (e) => {
  if (e.target === panel) {
    const box = panel.getBoundingClientRect()
    if (e.clientY < box.top || e.clientX < box.left || e.clientX > box.right || e.clientY > box.bottom)
      close()
  }
}
let startY
panel.addEventListener(
  'touchstart',
  (e) => {
    startY =
      panel.scrollTop <= 0 && e.touches[0].clientY - panel.getBoundingClientRect().top < 65
        ? e.touches[0].clientY
        : null
  },
  { passive: true },
)
panel.addEventListener(
  'touchend',
  (e) => {
    if (startY && e.changedTouches[0].clientY - startY > 85) close()
  },
  { passive: true },
)
function rebuildRefs(s) {
  const ids = new Set([
    ...s.favorites,
    ...[...s.days, ...s.held].flatMap((d) => d.stops.map((p) => p.id)),
  ])
  const refs = {}
  for (const id of ids) {
    if (id.startsWith('local-')) continue
    const p = original.get(id) || s.refs[id]
    if (!p) throw Error('找不到行程地点')
    refs[id] = { id, c: p.c, n: p.n, a: p.a, b: p.b, t: p.t, xy: p.xy }
  }
  s.refs = refs
}
async function save(edit, then, recovering = false) {
  if (busy) {
    toast('正在保存…')
    return
  }
  busy = true
  try {
    const s = structuredClone(trip)
    edit(s)
    rebuildRefs(s)
    s.rev = trip.rev + 1
    validate(s)
    await write(s, recovering)
    trip = s
    anyChange = true
  } catch (e) {
    toast(e.message, '导出备份', () => saveJSON())
    return
  } finally {
    busy = false
  }
  then?.()
  if (anyChange && !window.NorthPocket && navigator.storage?.persist && !sessionStorageSafe()) {
    navigator.storage.persist().catch(() => {})
  }
}
function sessionStorageSafe() {
  try {
    if (sessionStorage.getItem('north-requested')) return true
    sessionStorage.setItem('north-requested', 'yes')
  } catch {}
  return false
}
const atlas = createMap({
  esc,
  icon,
  toast,
  select: (id) => {
    if (!id) {
      selected = ''
      draw()
      return
    }
    if (selected === id) return detail(id)
    selected = id
    draw()
  },
})
const dist = (p) => (me && p.xy ? atlas.distance(me, p.xy) : Infinity)
const units = (m) => (m > 990 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m')
function changeCity(key, animate = true) {
  c = key
  zone = ''
  tag = ''
  selected = ''
  route = false
  near = false
  scroll = 0
  window.scrollTo(0, 0)
  refresh(true)
  if (animate) reveal($('en'), cities[c][1])
}
function chooseCity() {
  sheet(
    '<h2 id="heading">去哪里逛</h2>' +
      Object.entries(cities)
        .map(([k, [zh, en]]) => {
          const front =
            original.get({ S: 'S02', O: 'O09', T: 'T09', H: 'H15', A: 'A02' }[k]) ||
            all.find((p) => p.c === k)
          return `<button class="list" data-city="${k}">${img(front)}<span><b>${zh}</b><small>${en}</small></span><small>${all.filter((p) => p.c === k).length} 处</small>${icon('next')}</button>`
        })
        .join(''),
  )
}
function active(p) {
  return (
    (!zone || p.z === zone) &&
    (!tag || (tag === 'saved' ? trip.favorites.includes(p.id) : p.t.includes(tag)))
  )
}
function heart(p) {
  return `<button class="heart" data-fav="${p.id}" aria-label="收藏 ${esc(p.n)}" aria-pressed="${trip.favorites.includes(p.id)}">${icon('heart')}</button>`
}
function card(p) {
  let flag = p.local
    ? p.xy
      ? '仅本机'
      : '待定位'
    : p.archived
      ? '已下架'
      : p.s === '冬季受限'
        ? p.s
        : p.t.includes('远')
          ? '另乘车'
          : ''
  return `<article><button data-open="${p.id}"><figure>${img(p)}${flag ? '<small class="flag">' + flag + '</small>' : ''}</figure><span class="caption"><span>${esc(cityTitle(p))}</span><span>·</span><span>${kind(p)}</span>
 ${near && p.xy ? '<span>' + units(dist(p)) + '</span>' : p.gm ? '<span class="rating">★ ' + esc(p.gm) + '</span>' : ''}</span><b class="cardName">${esc(p.n)}</b><span class="summary">${esc(p.local ? p.b || p.a || '只存于这台设备' : p.cap)}</span></button>${heart(p)}</article>`
}
function dock() {
  $('dock').innerHTML = [
    ['album', '图册'],
    ['map', '地图'],
    ['plan', '日程'],
    ['add', '加入'],
  ]
    .map(
      ([key, n]) =>
        `<button data-do="${key}" class="${key === mode ? 'current' : ''}" aria-current="${key === mode ? 'page' : 'false'}"><span>${icon(key)}</span>${n}</button>`,
    )
    .join('')
}
function filters() {
  const ps = here(),
    zones = new Map(ps.map((p) => [p.z, p.zone]))
  if (!zones.has(zone)) zone = ''
  $('zone').innerHTML =
    '<option value="">全部片区</option>' +
    [...zones].map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')
  $('zone').value = zone
  const buttons = [
    ['', '全部'],
    ['saved', '想去'],
    ...Object.entries(cats).filter(([k]) => ps.some((p) => p.t.includes(k))),
  ]
  const chips = buttons
    .map(
      ([k, v]) =>
        `<button data-tag="${k}" class="${k === tag ? 'active' : ''}" aria-pressed="${k === tag}">${k === 'saved' ? icon('heart') : ''}${v}</button>`,
    )
    .join('')
  $('filters').innerHTML = chips
  $('mapTabs').innerHTML = route
    ? '<button data-do="plan">‹ 返回日程</button>' +
      [...new Set(day().stops.map((s) => pos(s.id).c))]
        .map(
          (k) =>
            `<button data-routecity="${k}" class="${c === k ? 'active' : ''}">${nameCity(k)}</button>`,
        )
        .join('')
    : chips
  for (let root of [$('filters'), $('mapTabs')]) {
    const b = root.querySelector('.active')
    if (b) root.scrollLeft = Math.max(0, b.offsetLeft - root.clientWidth * 0.45)
  }
}
function refresh(fit = false, focus = null) {
  document.body.classList.toggle('map', mode === 'map')
  document.body.classList.toggle('night', theme === 'night')
  $('cn').textContent = nameCity(c)
  $('en').textContent = cities[c][1]
  $('mapCity').innerHTML = nameCity(c) + ' ' + icon('down')
  for (const b of document.querySelectorAll('[data-do=near]'))
    b.setAttribute('aria-pressed', String(near))
  if (!day()) route = false
  dock()
  filters()
  showing = here().filter(active)
  if (near) showing.sort((a, b) => dist(a) - dist(b))
  $('count').textContent = (near ? '距离 · ' : '') + showing.length + ' 处'
  $('cards').innerHTML =
    showing.map(card).join('') ||
    `<div class="empty"><pre aria-hidden="true">  *  .   +\n /\_  /\  </pre>${tag === 'saved' ? '这座城市还没有收藏。点照片上的心形，把想去的地方留在这里。' : '这片街区没有匹配的地点。'}<br><button data-do="clear">看全部地点</button></div>`
  if (motion() && fit)
    $('cards').animate(
      [
        { opacity: 0.45, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 200 },
    )
  prefs({ c, theme, mode })
  draw(fit, focus)
}
function draw(fit = false, focus = null) {
  if (phone.matches && mode !== 'map') return
  const line = route && day() ? day().stops.map((s) => ({ ...pos(s.id), done: s.done })) : null
  const points = line ? line.filter((p) => p.c === c) : showing
  if (!points.some((p) => p.id === selected)) selected = ''
  const x = pos(selected)
  $('peek').hidden = !(x || line || !points.some((p) => p.xy))
  $('peek').innerHTML = x
    ? `<button class="hrow" data-open="${x.id}">${img(x)}<span><b>${esc(x.n)}</b><small>${esc(x.cap || x.b || x.a)}</small></span></button><button class="icon" data-schedule="${x.id}" aria-label="加日程">${icon('plan')}</button>`
    : line
      ? `<button data-do="plan">${dateLabel(day().date)} · ${points.length} 处<small>按清单连线，跨城或待定位处断开</small></button>`
      : '<button data-do="clear">暂无可标记的位置 · 查看全部</button>'
  $('mapView').classList.toggle('hasPeek', !$('peek').hidden)
  atlas.draw({
    c,
    points,
    route: line,
    selected,
    theme,
    zone,
    fit,
    focus,
    favorites: setOf(),
    me,
    pin: pinning,
    defaultXY: all.find((p) => p.c === c).xy,
  })
}
function switchMode(next) {
  if (mode === 'album') scroll = window.scrollY
  if (next === 'album') {
    route = false
    selected = ''
  }
  mode = next
  refresh(true)
  if (phone.matches) window.scrollTo(0, mode === 'album' ? scroll : 0)
}
function locate(p) {
  close()
  if (!p.xy) return editPlace(p)
  if (p.archived && !p.local && !route) {
    tag = 'saved'
    zone = ''
    near = false
    c = p.c
  }
  if (c !== p.c || !active(p)) {
    tag = ''
    zone = ''
    near = false
  }
  if (mode === 'album') scroll = window.scrollY
  c = p.c
  mode = 'map'
  selected = p.id
  route = route && day().stops.some((s) => s.id === p.id)
  refresh(false, p.xy)
}
function list(p, attr, meta = '') {
  return `<button class="list" ${attr}>${img(p)}<span>${esc(p.n)}<small>${esc(meta || cityTitle(p))}</small></span>${icon('next')}</button>`
}
function relatedEntry(p, a) {
  return (
    a.c === p.c &&
    (normalize(a.n) === normalize(p.n) ||
      (p.url && a.url === p.url) ||
      (p.a && normalize(a.a) === normalize(p.a)) ||
      (p.xy && a.xy && atlas.distance(a.xy, p.xy) < 18))
  )
}
function association(p) {
  if (!p.local) return ''
  const ref = original.get(p.related)
  if (ref && p.c === ref.c)
    return (
      '<h3>关联的推荐</h3>' +
      list(ref, 'data-open="' + ref.id + '"', addr(ref)) +
      '<button class="pill" data-disconnect="' +
      p.id +
      '">取消关联</button>'
    )
  const suggestions = all.filter((a) => relatedEntry(p, a)).slice(0, 3)
  if (!suggestions.length) return ''
  return (
    '<h3>可能是同一地点</h3><small>点选关联推荐，保留自己的备注、位置和日程。</small>' +
    suggestions
      .map((a) => list(a, 'data-associate="' + a.id + '" data-owner="' + p.id + '"', addr(a)))
      .join('')
  )
}
function detail(id) {
  const p = pos(id),
    loved = trip.favorites.includes(id)
  if (!p) return
  const google =
    p.url ||
    (p.xy
      ? 'https://www.google.com/maps/search/?api=1&query=' + p.xy.join(',')
      : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.n + ' ' + p.a))
  const nearby = p.xy
    ? here()
        .filter((a) => a.xy && a.id !== p.id)
        .map((a) => [a, atlas.distance(a.xy, p.xy)])
        .sort((a, b) => a[1] - b[1])
    : []
  const local = p.local || p.archived
  const recommendations = [true, false]
    .map((food) => {
      const arr = nearby.filter(([a, m]) => m < 2500 && a.t.includes('餐') === food).slice(0, 2)
      return arr.length
        ? '<h3>' +
            (food ? '附近吃喝' : '顺路再逛') +
            '</h3>' +
            arr.map(([a, d]) => list(a, `data-open="${a.id}"`, units(d) + ' · ' + kind(a))).join('')
        : ''
    })
    .join('')
  sheet(`${p.im ? img(p, 'hero') : ''}<span class="kicker">${esc(cityTitle(p))}　·　${kind(p)}</span><h2 id="heading">${esc(p.n)}</h2>
 ${p.gm ? '<small>' + link('Google ★ ' + p.gm + ' · ' + p.reviews + ' 条 · Wanderlog 所录历史评分', p.rateSource) + '</small>' : ''}
 <button class="copy" data-copy="${p.id}">${esc(addr(p) || p.url)}${icon('copy')}</button><p>${esc(p.b)}</p>
 ${p.s ? '<small>' + esc(p.s) + '</small>' : ''}
 ${local ? '' : `<div class="credits">${link('地点资料', p.src)}${link('补充资料', p.more)}${link('旅客讨论', p.talk)}${link('照片出处', p.photo || p.src)}${link('许可', p.license)}<br>${esc(p.credit)} · 压缩展示</div>`}
 ${p.local ? `<button class="pill" data-edit="${id}">编辑地点</button>` : ''}
 ${association(p)}
 ${recommendations}
 <div class="bar">
 <button class="secondary" data-locate="${id}">${p.xy ? '地图' : '补位置'}</button>
 <button class="primary" data-schedule="${id}">加日程</button>
 <button class="secondary ${loved ? 'loved' : ''}" data-fav="${id}" aria-label="想去" aria-pressed="${loved}">${icon('heart')}</button>
 ${link('Google', google, 'secondary')}</div>`)
}
function favorite(id, b) {
  const was = trip.favorites.includes(id),
    box = b.getBoundingClientRect()
  save(
    (s) => {
      s.favorites = was ? s.favorites.filter((k) => k !== id) : [...s.favorites, id]
    },
    () => {
      if (!was) burst(box)
      if (tag === 'saved') refresh()
      else {
        for (const el of document.querySelectorAll('[data-fav="' + id + '"]')) {
          el.setAttribute('aria-pressed', String(!was))
          if (!el.classList.contains('heart')) el.classList.toggle('loved', !was)
        }
        draw()
      }
    },
  )
}
function styles() {
  sheet(
    '<h2 id="heading">地图样式</h2>' +
      [
        ['snow', '雪蓝', '#b6d9f0', '#eaf3fc'],
        ['old', '雾灰', '#becdda', '#f0f4f7'],
        ['night', '极夜', '#0c2438', '#284764'],
      ]
        .map(
          ([k, name, sea, land]) =>
            `<button class="list" data-theme="${k}"><svg width="94" height="58" viewBox="0 0 94 58"><rect width="94" height="58" rx="10" fill="${land}"/><path d="M52 0L41 25L59 39L38 58H84Q94 58 94 48V10Q94 0 84 0Z" fill="${sea}"/><path d="M0 21L43 47M26 0L8 58M0 44L46 11" stroke="white" stroke-width="3"/></svg><span>${name}</span>${theme === k ? '✓' : ''}</button>`,
        )
        .join('') +
      '<button role="switch" id="snowMotion" data-do="snow" aria-checked="true"><span>飘雪</span><i></i></button>',
  )
  window.syncSnow()
}
function info() {
  sheet(`<h2 id="heading">雪岸 · 旅行地图</h2><h3 id="offlineStatus">${window.NorthPocket ? '随身快照' : document.documentElement.dataset.offline === 'ready' ? '地图和照片可离线打开' : '离线保存尚未确认'}</h3><p>首次用 Wi-Fi 打开，完成保存后可以断网重开。安卓浏览器菜单可安装到桌面。外部地图与来源需联网。</p>
 ${!window.NorthPocket ? '<button class="pill" id="checkUpdate" data-do="update">' + updateLabel() + '</button>' : '<p>随身网页是保存时的版本。先导出个人备份，再到新版恢复。</p>' + link('打开最新地图', 'https://linnene.github.io/hokkaido/public/', 'pill')}
 <h3>只在本机</h3><p>收藏、日程和新地点留在这个浏览器。换手机或清理网站数据前，请导出备份。共用同一浏览器的人可以看到同一份记录。</p><button class="pill" data-do="backup">备份与恢复</button>
 <h3>资料与地图</h3><p>${all.length} 处。地点照片含往期影像，拍摄前请确认店内规定。评分为此前收集的参考值，营业和季节性开放请以最新公告为准。部分标记为拍摄位置或区域参考点，请按门牌找入口。连线仅表示顺序。郊区采用较简略的底图。</p>
 <div class="credits">${link('日本国土地理院 · 矢量数据加工', 'https://github.com/gsi-cyberjapan/optimal_bvmap')}${link('© OpenStreetMap 贡献者', 'https://www.openstreetmap.org/copyright')}${link('Leaflet', 'https://leafletjs.com/')}${link('飘雪 · asciitopia', 'https://github.com/flawnn/asciitopia')}</div>`)
}

let pending = '',
  moving = -1,
  undoState = null
function planner() {
  activeDay = Math.min(Math.max(activeDay, 0), Math.max(0, trip.days.length - 1))
  const d = day(),
    start = trip.days[0]?.date,
    end = trip.days.at(-1)?.date
  const tabs = trip.days
    .map(
      (v, i) =>
        `<button class="${activeDay === i ? 'active' : ''}" data-day="${i}"><small>${v.date === today() ? '今天' : dayName(v.date)}</small>${dateLabel(v.date)}<small>${v.stops.length ? v.stops.length + ' 处' : '—'}</small></button>`,
    )
    .join('')
  const stops = d?.stops
    .map((e, i) => {
      const p = pos(e.id)
      return `<div class="stop ${e.done ? 'done' : ''}" data-row="${e.id}"><div class="hrow">
  <button class="pill ${e.done ? 'active' : ''}" data-done="${i}" aria-label="${e.done ? '撤销完成' : '标记已逛'}">${e.done ? '✓' : i + 1}</button>
  <button data-open="${e.id}" style="text-align:left;flex:1"><b>${esc(p.n)}</b><br><small>${nameCity(p.c)} · ${!p.xy ? '待定位' : esc(cityTitle(p))}</small></button>
  <button data-up="${i}" aria-label="上移" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button><button data-down="${i}" aria-label="下移" ${i === d.stops.length - 1 ? 'disabled' : ''}>${icon('down')}</button></div>
  <div class="tools"><span class="spacer"></span><button data-move="${i}">移到另一天</button><button data-remove="${i}">移出</button></div></div>`
    })
    .join('')
  sheet(`<h2 id="heading">我的日程</h2>
 ${
   d
     ? `<button id="dates" class="muted" data-do="dates">${start} — ${end}　改期</button><div class="strip days">${tabs}</div>
 <div class="hrow"><select aria-label="当天城市" id="dayCity"><option value="">不限城市</option>${cityOptions(d.city)}</select><span class="spacer"></span><button class="pill" data-do="route" ${!d.stops.some((s) => pos(s.id).xy) ? 'disabled' : ''}>${icon('map')} 看连线</button></div>
 ${stops || '<div class="empty">今天先留白，随时可以加地点。</div>'}
 <div class="actions"><button class="primary" data-do="picker">＋ 选择地点</button><button class="secondary" data-do="note">${d.note ? '编辑备注' : '写备注'}</button></div>
 ${d.note ? '<p style="white-space:pre-wrap;margin-top:12px">' + esc(d.note) + '</p>' : ''}`
     : `<div class="empty"><pre aria-hidden="true">    *   .      +\n    /\\   /\\_    .\n __/  \\/   \\___  </pre>先选旅行日期，再慢慢排地点。</div>
 <button id="dates" data-do="dates" class="primary block">设置旅行日期</button>`
 }
 ${trip.held.length ? '<h3>待安排</h3>' + trip.held.map((v, i) => `<button class="list" data-held="${i}"><span>${v.date} · ${v.stops.length} 处<small>${esc(v.note)}</small></span>放入当天</button>`).join('') : ''}
 <button class="block muted" id="backup" data-do="backup" style="margin-top:20px">备份与恢复</button>`)
  const tab = panel.querySelector('[data-day].active')
  if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - panel.clientWidth / 2 + 33
}
function showDates() {
  sheet(`<h2 id="heading">旅行日期</h2><form class="form" id="dateForm"><label>出发<input type="date" required id="from" value="${trip.days[0]?.date || ''}"></label><label>返回<input type="date" required id="to" value="${trip.days.at(-1)?.date || ''}"></label>
 ${trip.days.length ? '<label>已排好的地点<select id="shift"><option value="yes">按天数整体平移</option><option value="no">留在原来的日期</option></select></label>' : ''}
 <p class="muted" id="dateHint">按日本当地日期，包含出发和返回当天。</p><button class="primary" id="applyDates">保存日期</button></form>`)
  const f = $('dateForm')
  let approval = false
  f.oninput = () => {
    approval = false
    $('applyDates').textContent = '保存日期'
    $('dateHint').textContent = '日期范围包含首尾两天。'
  }
  f.onsubmit = (e) => {
    e.preventDefault()
    try {
      const next = changeDates(trip, $('from').value, $('to').value, $('shift')?.value === 'yes')
      const surplus = next.held.slice(trip.held.length)
      if (!approval && surplus.length) {
        $('dateHint').textContent =
          surplus
            .map((v) => v.date + ' · ' + v.stops.length + ' 处' + (v.note ? '和备注' : ''))
            .join('，') + ' 将移入待安排，可放到其他日期。'
        approval = true
        $('applyDates').textContent = '确认调整'
        return
      }
      save(
        (s) => Object.assign(s, next),
        () => {
          activeDay = 0
          route = false
          pending ? askDate(pending) : planner()
          refresh()
        },
      )
    } catch (e) {
      toast(e.message)
    }
  }
}
function picker() {
  sheet(
    `<h2 id="heading">选择地点</h2><div class="form"><div class="hrow"><select id="pickCity"><option value="">全部城市</option>${cityOptions(day().city || c)}</select><select id="pickType"><option value="">所有地点</option><option value="saved">想去</option><option value="mine">我的地点</option></select></div></div><div id="candidates"></div>`,
  )
  function show() {
    const q = $('pickCity').value,
      t = $('pickType').value
    $('candidates').innerHTML =
      records(t === 'saved')
        .filter(
          (p) =>
            (!q || q === p.c) &&
            (t === 'saved' ? trip.favorites.includes(p.id) : t === 'mine' ? p.local : true) &&
            !day().stops.some((s) => s.id === p.id),
        )
        .map((p) => list(p, 'data-pick="' + p.id + '"'))
        .join('') || '<p class="empty">这个范围里没有待选地点。</p>'
  }
  $('pickCity').onchange = $('pickType').onchange = show
  show()
}
function askDate(id, from = -1) {
  pending = id
  moving = from
  if (!trip.days.length) {
    showDates()
    return
  }
  sheet(
    `<h2 id="heading">${from < 0 ? '加入日程' : '移到另一天'}</h2><p>${esc(pos(id).n)}</p>` +
      trip.days
        .map((d, i) => {
          const exists = d.stops.some((s) => s.id === id)
          return `<button class="list" data-pickday="${i}" ${exists ? 'disabled' : ''}><span>${d.date}　${dayName(d.date)}</span><small>${exists ? '已在清单' : d.stops.length + ' 处'}</small></button>`
        })
        .join(''),
  )
}
function insert(id, index, from = -1) {
  save(
    (s) => {
      const target = s.days[index]
      if (target.stops.some((v) => v.id === id)) throw Error('当天已有这个地点')
      const stop = from < 0 ? { id, done: false } : s.days[activeDay].stops.splice(from, 1)[0]
      target.stops.push(stop)
    },
    () => {
      activeDay = index
      route = false
      pending = ''
      refresh()
      planner()
      toast('已保存到 ' + dateLabel(day().date))
    },
  )
}
function changeStop(i, which) {
  const scrollTop = panel.scrollTop
  const before = panel.querySelector('[data-row="' + day().stops[i].id + '"]')?.getBoundingClientRect()
  const item = day().stops[i]
  save(
    (s) => {
      const a = s.days[activeDay].stops
      if (which === 'done') a[i].done = !a[i].done
      else if (which === 'remove') a.splice(i, 1)
      else a.splice(which === 'up' ? i - 1 : i + 1, 0, a.splice(i, 1)[0])
    },
    () => {
      planner()
      panel.scrollTop = scrollTop
      draw()
      if (which === 'remove') {
        const date = day().date
        toast('已从当天移出', '撤销', () =>
          save(
            (s) => {
              const d = s.days.find((v) => v.date === date)
              if (d && !d.stops.some((v) => v.id === item.id)) d.stops.splice(i, 0, item)
            },
            () => {
              planner()
              draw()
            },
          ),
        )
      } else {
        const el = panel.querySelector('[data-row="' + item.id + '"]')
        if (before && el && motion())
          el.animate(
            [
              {
                transform: 'translateY(' + (before.top - el.getBoundingClientRect().top) + 'px)',
                background: '#d7edff',
              },
              { transform: 'none', background: 'white' },
            ],
            { duration: 235 },
          )
      }
    },
  )
}
function note() {
  sheet(
    `<h2 id="heading">当天备注</h2><div class="form"><textarea id="note" rows="5" maxlength="1500">${esc(day().note)}</textarea><button class="primary" data-do="saveNote">保存</button></div>`,
  )
}
function cityOptions(key) {
  return Object.keys(cities)
    .map((k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${nameCity(k)}</option>`)
    .join('')
}
function routeView(k) {
  const first = day().stops.find((v) => pos(v.id).xy)
  if (!first) return
  c = k || pos(first.id).c
  tag = zone = selected = ''
  near = false
  route = true
  mode = 'map'
  close()
  refresh(true)
}
const normalize = (t) => t.normalize('NFKC').toLowerCase().replace(/\s/g, '')
function editPlace(p) {
  form = p ? { ...p } : { n: '', a: '', c, t: '街', xy: null, b: '', url: '', im: '' }
  formView()
}
function formView() {
  const p = form
  sheet(`<h2 id="heading">${p.id ? '编辑地点' : '加入一个地点'}</h2><div class="form">
 <label>名称<input id="placeName" maxlength="100" value="${esc(p.n)}" placeholder="例如，街角的旧书店"></label>
 <div class="hrow"><label>城市<select id="placeCity">${cityOptions(p.c)}</select></label><label>分类<select id="category">${Object.entries(
   cats,
 )
   .filter(([k]) => k !== '远')
   .map(([k, v]) => `<option value="${k}" ${p.t === k ? 'selected' : ''}>${v}</option>`)
   .join('')}</select></label></div>
 <label>地址或 Google Maps 链接<input id="placeAddress" maxlength="1200" value="${esc(p.a || p.url)}" placeholder="粘贴地址或地图链接"></label>
 <button class="secondary" data-do="pin">${icon('point')} ${p.xy ? '调整位置 · ' + p.xy.join(', ') : '在地图上标记（选填）'}</button>
 <label>备注<textarea id="memo" rows="2" maxlength="800" placeholder="想尝的菜、拍摄角度…">${esc(p.b)}</textarea></label>
 <label>照片 · 仅存本机<input type="file" id="photo" accept="image/png,image/jpeg,image/webp"></label>
 <div id="thumb">${p.im ? img(p) : ''}</div><small>只保存在这个浏览器中。没有坐标也能加入日程。</small><div id="duplicate" hidden></div>
 <button id="savePlace" data-do="savePlace" class="primary">保存到我的地图</button>
 ${p.id ? '<button data-do="deletePlace" class="danger">移除地点</button>' : ''}</div>`)
  $('placeCity').onchange = () => {
    form.xy = null
    readForm()
    formView()
  }
  $('photo').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    $('savePlace').disabled = true
    try {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20000000) throw Error()
      const bmp = await createImageBitmap(file),
        can = document.createElement('canvas'),
        r = Math.min(1, 850 / Math.max(bmp.width, bmp.height))
      can.width = Math.round(bmp.width * r)
      can.height = Math.round(bmp.height * r)
      can.getContext('2d').drawImage(bmp, 0, 0, can.width, can.height)
      bmp.close()
      p.im = can.toDataURL('image/webp', 0.78)
      $('thumb').innerHTML = img(p)
    } catch {
      toast('请选择可读取的照片，大小不超过 20 MB')
    } finally {
      if ($('savePlace')) $('savePlace').disabled = false
    }
  }
}
function readForm() {
  let raw = $('placeAddress').value.trim(),
    link = /^https?:/i.test(raw)
  Object.assign(form, {
    n: $('placeName').value.trim(),
    a: link ? '' : raw,
    url: link ? raw : '',
    b: $('memo').value.trim(),
    t: $('category').value,
    c: $('placeCity').value,
  })
}
function markPin() {
  readForm()
  previous = { c, mode, tag, zone, route, selected, scroll: scrollY }
  c = form.c
  zone = tag = selected = ''
  route = false
  mode = 'map'
  pinning = true
  close()
  document.body.classList.add('picking')
  document.querySelector('.choosePin').hidden = false
  refresh(true, form.xy)
}
function endPin(use) {
  if (use) form.xy = atlas.center()
  ;({ c, mode, tag, zone, route, selected } = previous)
  pinning = false
  document.body.classList.remove('picking')
  document.querySelector('.choosePin').hidden = true
  refresh(true)
  window.scrollTo(0, previous.scroll)
  formView()
}
function savePlace() {
  readForm()
  const p = form
  if (!p.n || (!p.a && !p.url)) return toast('请填写名称，以及地址或地图链接')
  if ((p.url && !isMapLink(p.url)) || p.a.includes('://'))
    return toast('请填写有效的 Google Maps 链接或文字地址')
  const u = p.url ? new URL(p.url) : null
  const m = (u?.searchParams.get('q') || u?.searchParams.get('query') || '').match(
    /^\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)\s*$/,
  )
  if (!p.xy && m) p.xy = [+m[1], +m[2]]
  if (!checkLocation(p.c, p.xy)) return toast('坐标离所选城市较远，请重新选点或检查链接')
  if (!p.id && $('duplicate').hidden) {
    const dup = records().find((a) => relatedEntry(p, a))
    if (dup) {
      $('duplicate').hidden = false
      $('duplicate').innerHTML = '附近可能已有「' + esc(dup.n) + '」。确认是另一处后再点保存。'
      return
    }
  }
  const id = p.id || 'local-' + crypto.randomUUID()
  save(
    (s) => {
      const next = { ...p, id, local: true, z: p.c + 'L', short: '本机', zone: '我的地点' }
      s.places = [next, ...s.places.filter((k) => k.id !== id)]
    },
    () => {
      close()
      selected = id
      tag = zone = ''
      c = p.c
      route = near = false
      if (!p.xy) mode = 'album'
      refresh(true, p.xy)
      window.scrollTo(0, 0)
      toast(window.NorthPocket ? '本次已加入，记得重新导出' : '已保存到本机', '加到日程', () =>
        askDate(id),
      )
    },
  )
}
function removePlace(confirm = false) {
  const id = form.id
  const days = [...trip.days, ...trip.held].filter((d) => d.stops.some((s) => s.id === id))
  if (!confirm)
    return sheet(
      `<h2 id="heading">移除 ${esc(form.n)}？</h2><p>同时从收藏和 ${days.length} 天的清单中移除。${days.length ? '若要保留日程中的地点，选择保留记录。' : ''}</p><div class="actions"><button data-do="close">取消</button>${days.length ? '<button class="secondary" data-do="archive">保留记录</button>' : ''}<button class="danger" data-do="confirmDelete">确认移除</button></div>`,
    )
  save(
    (s) => {
      s.places = s.places.filter((p) => p.id !== id)
      s.favorites = s.favorites.filter((k) => k !== id)
      for (const d of [...s.days, ...s.held]) d.stops = d.stops.filter((k) => k.id !== id)
    },
    () => {
      close()
      route = false
      selected = zone = ''
      refresh(true)
    },
  )
}

function saveJSON() {
  download(
    new Blob([JSON.stringify({ ...trip, exportedAt: new Date().toISOString() })], {
      type: 'application/json',
    }),
    '雪岸-' + today() + '.json',
  )
}
function backup() {
  sheet(`<h2 id="heading">备份与恢复</h2><p>文件包含自己的收藏、备注和照片，请妥善保管。</p>
 <div class="form"><button id="json" class="primary" data-do="json">导出个人备份</button>
 <button class="secondary" data-do="pocket">保存随身网页</button>
 <small>备份用于恢复或换机。随身网页包含完整地图，离线修改后需重新导出。</small>
 <label>从备份恢复<input type="file" accept=".json,application/json" id="restore"></label><div id="restoreSummary"></div></div>`)
  $('restore').onchange = async (e) => {
    heldImport = null
    $('restoreSummary').replaceChildren()
    try {
      const file = e.target.files[0]
      if (!file) return
      const t = validate(JSON.parse(await file.text()))
      heldImport = t
      $('restoreSummary').innerHTML =
        `<p>${t.days.length} 天 · ${t.favorites.length} 个收藏 · ${t.places.length} 处个人地点。将替换当前内容，建议先导出备份。</p><button class="primary block" id="importOK" data-do="restore">确认恢复</button>`
    } catch {
      toast('无法读取该备份，原记录没有变化')
    }
  }
}
function nearMe() {
  if (near) {
    near = false
    me = null
    refresh(true)
    return
  }
  if (!navigator.geolocation) return toast('浏览器无法定位')
  toast('正在获取当前位置…')
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      me = [coords.latitude, coords.longitude]
      if (!checkLocation(c, me)) {
        me = null
        toast('当前位置在这座城市以外')
        return
      }
      near = true
      refresh(false, me)
      toast('已按直线距离排序')
    },
    () => toast('未能取得位置，仍可手动看地图'),
    { timeout: 9500, maximumAge: 30000 },
  )
}
let swipeX = 0
$('peek').className = 'hrow'
$('peek').addEventListener('touchstart', (e) => (swipeX = e.touches[0].clientX), { passive: true })
$('peek').addEventListener(
  'touchend',
  (e) => {
    if (!selected) return
    const dx = e.changedTouches[0].clientX - swipeX,
      ps = (route ? day().stops.map((v) => pos(v.id)) : showing).filter((p) => p.c === c && p.xy)
    if (Math.abs(dx) > 48 && ps.length > 1) {
      const p = ps[(ps.findIndex((v) => v.id === selected) + (dx < 0 ? 1 : -1) + ps.length) % ps.length]
      selected = p.id
      draw(false, p.xy)
    }
  },
  { passive: true },
)
const actions = {
  cities: chooseCity,
  info,
  near: nearMe,
  styles,
  snow: () => window.flipSnow(),
  close,
  top: () => window.scrollTo(0, 0),
  fit: () => {
    selected = ''
    draw(true)
  },
  album: () => switchMode('album'),
  map: () => switchMode('map'),
  plan: () => {
    pending = ''
    planner()
  },
  add: () => editPlace(),
  dates: showDates,
  route: () => routeView(),
  picker,
  note,
  saveNote: () => save((s) => (s.days[activeDay].note = $('note').value), planner),
  savePlace,
  pin: markPin,
  cancelPin: () => endPin(false),
  acceptPin: () => endPin(true),
  deletePlace: () => removePlace(false),
  confirmDelete: () => removePlace(true),
  archive: () =>
    save(
      (s) => {
        s.places.find((p) => p.id === form.id).archived = true
        s.favorites = s.favorites.filter((id) => id !== form.id)
      },
      () => {
        close()
        refresh(true)
        toast('已保留行程记录')
      },
    ),
  backup,
  json: saveJSON,
  pocket: async () => {
    toast('正在打包随身网页…')
    await exportPocket(trip)
    toast('已生成随身网页')
  },
  restore: () =>
    heldImport &&
    save(
      (s) => {
        for (const k of Object.keys(blank())) if (k !== 'rev') s[k] = heldImport[k]
        s.places = s.places.map((p) => ({
          id: p.id,
          n: p.n,
          a: p.a,
          c: p.c,
          im: p.im || '',
          url: p.url || '',
          b: p.b,
          xy: p.xy || null,
          t: p.t,
          z: p.c + 'L',
          zone: '我的地点',
          short: '本机',
          local: true,
          archived: !!p.archived,
          related: p.related || '',
        }))
      },
      () => {
        heldImport = null
        activeDay = 0
        route = false
        changeCity(c, false)
        planner()
        toast('恢复完成')
      },
      true,
    ),
  update: () => cacheApp(toast, true),
  clear: () => changeCity(c, false),
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b || b.disabled || (b.type === 'submit' && b.form)) return
  const a = b.dataset,
    k = Object.keys(a)[0],
    v = a[k],
    i = Number(v)
  if (!k) return
  const run = () => {
    if (k === 'do') return actions[v]?.()
    if (k === 'city') {
      close()
      changeCity(v)
      return
    }
    if (k === 'tag') {
      tag = tag === v ? '' : v
      zone = selected = ''
      route = false
      refresh(true)
      window.scrollTo(0, 0)
      return
    }
    if (k === 'theme') {
      theme = v
      close()
      refresh()
      return
    }
    if (k === 'open') return detail(v)
    if (k === 'copy') {
      if (!navigator.clipboard) return toast('请长按地址复制')
      navigator.clipboard.writeText(addr(pos(v)) || pos(v).url).then(
        () => toast('已复制'),
        () => toast('请长按地址复制'),
      )
      return
    }
    if (k === 'locate') return locate(pos(v))
    if (k === 'fav') return favorite(v, b)
    if (k === 'edit') return editPlace(pos(v))
    if (k === 'associate' || k === 'disconnect') {
      const owner = k === 'associate' ? a.owner : v
      return save(
        (s) => {
          s.places.find((p) => p.id === owner).related = k === 'associate' ? v : ''
        },
        () => detail(owner),
      )
    }
    if (k === 'schedule') return askDate(v)
    if (k === 'pickday') return insert(pending, i, moving)
    if (k === 'pick') return insert(v, activeDay)
    if (k === 'day') {
      route = false
      activeDay = i
      planner()
      refresh(true)
      return
    }
    if (k === 'move') return askDate(day().stops[i].id, i)
    if (['up', 'down', 'done', 'remove'].includes(k)) return changeStop(i, k)
    if (k === 'routecity') return routeView(v)
    if (k === 'held')
      return save(
        (s) => {
          const d = s.days[activeDay],
            h = s.held[i]
          if (h.stops.some((a) => d.stops.some((b) => a.id === b.id)))
            throw Error('当天已有相同地点，已保留待安排，请另选一天')
          d.stops.push(...h.stops)
          d.note = [d.note, h.note].filter(Boolean).join('\n')
          s.held.splice(i, 1)
        },
        () => {
          planner()
          draw()
        },
      )
  }
  try {
    Promise.resolve(run()).catch((e) => toast(e.message))
  } catch (e) {
    console.error(e)
    toast('操作未完成，请重试')
  }
})
$('zone').onchange = (e) => {
  zone = e.target.value
  route = false
  selected = ''
  refresh(true)
}
$('panel').addEventListener('change', (e) => {
  if (e.target.id === 'dayCity') save((s) => (s.days[activeDay].city = e.target.value), planner)
})
function start() {
  $('chev').innerHTML = icon('down')
  for (const key of ['info', 'near', 'fit', 'styles', 'close'])
    for (const b of document.querySelectorAll('[data-do="' + key + '"]')) b.innerHTML = icon(key)
  if (trip.days.length)
    activeDay = Math.max(
      0,
      trip.days.findIndex((d) => d.date === today()),
    )
  refresh(true)
  phone.addEventListener('change', () => refresh(true))
  window.addEventListener('pageshow', () => draw())
  window.addEventListener('focus', async () => {
    if (panel.open || busy || window.NorthPocket) return
    try {
      const s = await readStore()
      if (s.rev !== trip.rev) {
        trip = s
        activeDay = 0
        route = false
        refresh(true)
      }
    } catch {}
  })
  cacheApp(toast)
}
openStore()
  .then((s) => (trip = s))
  .catch(() => toast('本机存储暂不可用，仍可浏览地图'))
  .finally(start)
