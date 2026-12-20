export const cities = {
  S: ['札幌', 'Sapporo', '札幌市'],
  O: ['小樽', 'Otaru', '小樽市'],
  T: ['洞爷湖', 'Lake Tōya', '洞爺湖町'],
  H: ['函馆', 'Hakodate', '函館市'],
  A: ['青森', 'Aomori', '青森市'],
}
export const cats = {
  拍: '出片点',
  餐: '吃喝',
  物: '手作杂货',
  书: '书与纸品',
  展: '展览',
  音: '唱片漫画',
  建: '老建筑',
  街: '街景散步',
  玩: '体验',
  食: '咖啡小吃',
  远: '另乘车',
}
export const blank = () => ({
  version: 1,
  rev: 0,
  days: [],
  held: [],
  favorites: [],
  places: [],
  refs: {},
})
const iso = (t) => new Date(t).toISOString().slice(0, 10)
export const today = () => iso(Date.now() + 9 * 3600000)
export function dates(from, to) {
  const a = Date.parse(from),
    b = Date.parse(to)
  if (!(b >= a) || b - a > 730 * 86400000 || iso(a) !== from || iso(b) !== to)
    throw Error('请检查起止日期，一次最多安排两年')
  return Array.from({ length: (b - a) / 86400000 + 1 }, (_, i) => iso(a + i * 86400000))
}
export function changeDates(st, from, to, move) {
  const held = [...st.held],
    used = new Set()
  const days = dates(from, to).map((date, i) => {
    const d = move ? st.days[i] : st.days.find((x) => x.date === date)
    if (d) used.add(d)
    return d ? { ...d, date } : { date, note: '', city: '', stops: [] }
  })
  for (const d of st.days) if (!used.has(d) && (d.stops.length || d.note)) held.push(d)
  return { ...st, days, held }
}
export function segments(ps, c) {
  let paths = [],
    line = []
  for (const p of ps) {
    if (p?.c === c && p.xy) line.push(p.xy)
    else {
      if (line.length > 1) paths.push(line)
      line = []
    }
  }
  if (line.length > 1) paths.push(line)
  return paths
}
export function checkLocation(c, xy) {
  if (xy == null) return true
  const [a, b] = {
    S: [43.06, 141.36],
    H: [41.78, 140.74],
    A: [40.83, 140.76],
    T: [42.56, 140.81],
    O: [43.19, 141],
  }[c]
  return (
    Array.isArray(xy) &&
    xy.length === 2 &&
    xy.every(Number.isFinite) &&
    Math.abs(xy[0] - a) < 0.28 &&
    Math.abs(xy[1] - b) < 0.36
  )
}
export const isMapLink = (s) => {
  try {
    let u = new URL(s)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      (/^(maps\.app\.goo\.gl|maps\.google\.(com|co\.jp)|goo\.gl)$/.test(u.hostname) ||
        (/^(www\.)?google\.(com|co\.jp)$/.test(u.hostname) && u.pathname.startsWith('/maps')))
    )
  } catch {
    return false
  }
}
export function validate(s) {
  const require = (x) => {
    if (!x) throw Error('文件损坏或版本不匹配，未更改本机数据')
  }
  const text = (x, n = 1500) => typeof x === 'string' && x.length <= n
  const id = (x) => text(x, 70) && /^(?:[SHOTA]\d{2,4}|local-[a-f0-9-]{36})$/.test(x)
  require(
    s?.version === 1 &&
      [s.favorites, s.days, s.held, s.places].every(Array.isArray) &&
      s.refs &&
      typeof s.refs === 'object' &&
      !Array.isArray(s.refs),
  )
  require(new Set(s.places.map((p) => p.id)).size === s.places.length && s.favorites.every(id))
  for (const [k, p] of [...Object.entries(s.refs), ...s.places.map((p) => [p.id, p])]) {
    require(
      id(k) &&
        k === p.id &&
        Object.hasOwn(cities, p.c) &&
        text(p.n, 180) &&
        text(p.a) &&
        text(p.b) &&
        checkLocation(p.c, p.xy),
    )
    require(
      !p.im ||
        (typeof p.im === 'string' && /^data:image\/(jpeg|png|webp);base64,[0-9a-z+/=]+$/i.test(p.im)),
    )
    require(!p.url || (text(p.url, 1500) && isMapLink(p.url)))
    require(!p.related || (id(p.related) && !p.related.startsWith('local-')))
    require(typeof p.t === 'string' && [...p.t].every((t) => Object.hasOwn(cats, t)))
  }
  require(
    s.places.every((p) => p.id.startsWith('local-')) &&
      Object.keys(s.refs).every((k) => !k.startsWith('local-')),
  )
  if (s.days.length) {
    const r = dates(s.days[0].date, s.days.at(-1).date)
    require(r.length === s.days.length && r.every((x, i) => s.days[i].date === x))
  }
  for (const d of [...s.days, ...s.held]) {
    require(
      dates(d.date, d.date).length === 1 &&
        text(d.note) &&
        (!d.city || Object.hasOwn(cities, d.city)) &&
        Array.isArray(d.stops),
    )
    require(
      d.stops.every((p) => id(p.id) && typeof p.done === 'boolean') &&
        new Set(d.stops.map((p) => p.id)).size === d.stops.length,
    )
  }
  const ids = new Set([...s.places.map((p) => p.id), ...Object.keys(s.refs)])
  for (const k of [...s.favorites, ...[...s.days, ...s.held].flatMap((d) => d.stops.map((p) => p.id))])
    require(ids.has(k))
  return s
}
