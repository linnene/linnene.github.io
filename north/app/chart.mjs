// SVG renderer shared with the original guide. Geometry is in z14 tile coordinates.
export function mountChart(map, esc) {
  let c,
    theme,
    inside = false,
    raw = false
  const styles = {
    snow: [
      0,
      0,
      [
        '#e6eff7',
        '#b4d8f1',
        '#ffffff',
        '#fffefd',
        '#bcd0e0',
        '#86badd',
        '#cfe4e5',
        '#d0dfef',
        '#7993a9',
        '#325f88',
        '#175e95',
      ],
    ],
    old: [
      0,
      0,
      [
        '#edf1f5',
        '#d0dfea',
        '#fff',
        '#fff',
        '#d1dce5',
        '#bacddd',
        '#dfe9eb',
        '#dde5eb',
        '#8192a0',
        '#46596a',
        '#2e6694',
      ],
    ],
    night: [
      0,
      0,
      [
        '#1b344a',
        '#0c2438',
        '#2c4a65',
        '#365675',
        '#203a53',
        '#375e7e',
        '#294e59',
        '#233e55',
        '#7a98b0',
        '#b3ddff',
        '#8ec4ee',
      ],
    ],
  }
  const charts = {}
  async function load(k, palette) {
    c = k
    theme = palette
    if (!charts[k])
      charts[k] = await new Response(
        new Blob([Uint8Array.from(atob(window.NorthMaps[k]), (v) => v.charCodeAt(0))])
          .stream()
          .pipeThrough(new DecompressionStream('gzip')),
      ).json()
    return charts[k][10]
  }
  const NS = 'http://www.w3.org/2000/svg',
    sheet = document.createElementNS(NS, 'svg')
  sheet.id = 'atlas'
  sheet.setAttribute('role', 'img')
  sheet.setAttribute('aria-label', '街道与建筑矢量地图')
  sheet.style.cssText =
    'pointer-events:none;position:absolute;overflow:hidden;transform-origin:0 0;will-change:transform'
  map.getPane('tilePane').appendChild(sheet)
  let lastDraw = null
  function svgEl(parent, name, attributes) {
    const n = document.createElementNS(NS, name)
    for (let k in attributes) n.setAttribute(k, attributes[k])
    parent.append(n)
    return n
  }
  const pathPool = new WeakMap()
  function cachedShape(parent, row, key, t) {
    const paths = pathPool.get(row) || {}
    let node = paths[key]
    if (!node) {
      node = svgEl(parent, 'path', { d: row[2][t] })
      paths[key] = node
      pathPool.set(row, paths)
    } else parent.append(node)
  }
  function vectorBase(reserved) {
    const obj = charts[c]
    if (!obj) {
      sheet.replaceChildren()
      lastDraw = null
      return
    }
    const [x, y, r, b, tiles, labels, parks, stops, fine, captions] = obj,
      z = map.getZoom(),
      s = 2 ** (z - 18),
      pixel = map.getPixelOrigin(),
      origin = pixel.subtract(map._getMapPanePos()),
      dx = x * 4096 * s - origin.x,
      dy = y * 4096 * s - origin.y
    const { x: w, y: h } = map.getSize(),
      pad = Math.min(550, Math.ceil(Math.max(w, h) * 0.61)),
      P = styles[theme][2],
      dark = theme === 'night',
      plain = theme === 'old'
    if (
      !lastDraw ||
      lastDraw.city !== c ||
      lastDraw.theme !== theme ||
      lastDraw.z !== z ||
      lastDraw.w !== w ||
      lastDraw.h !== h ||
      lastDraw.origin.distanceTo(origin) > pad * 0.58
    ) {
      const group = document.createElementNS(NS, 'g')
      group.id = 'rendering'
      const g = svgEl(group, 'g', {
        transform: `translate(${pad + dx} ${pad + dy}) scale(${s})`,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
      const inBox = (i, j, u) =>
        i * s + dx < w + pad &&
        (i + u) * s + dx > -pad &&
        j * s + dy < h + pad &&
        (j + u) * s + dy > -pad
      const rows = tiles.filter(([i, j]) => inBox(i, j, 4096)),
        micro = z >= 15.85 ? fine.filter(([i, j]) => inBox(i, j, 1024)) : []
      const v = Math.max(0.68, Math.min(4, 2 ** ((z - 14.4) * 0.58)))
      function line(t, col, width = 0, dash = null, min = 0, m = false, layer = t) {
        if (z < min) return
        let u = m ? 0.25 : 1,
          attrs = width ? { stroke: col, 'stroke-width': width / (u * s), fill: 'none' } : { fill: col }
        if (m) attrs.transform = 'scale(.25)'
        if (dash) attrs['stroke-dasharray'] = dash.map((n) => n / (s * u)).join(' ')
        const grp = svgEl(g, 'g', attrs)
        for (const row of m ? micro : rows) if (row[2][t]) cachedShape(grp, row, layer, t)
      }
      svgEl(g, 'rect', {
        x: (obj[10][0] - x) * 4096,
        y: (obj[10][1] - y) * 4096,
        width: (obj[10][2] - obj[10][0]) * 4096,
        height: (obj[10][3] - obj[10][1]) * 4096,
        fill: P[0],
      })
      if (!plain) line('h', dark ? '#243e3a' : '#dce5db', 0.8)
      if (parks) svgEl(g, 'path', { d: parks, fill: P[6], 'fill-rule': 'evenodd' })
      if (z >= 15 && z < 15.85) line('b', P[7])
      if (z >= 15.85) line('b', P[7], 0, null, 0, true)
      line('r', P[5], 1.7 * v)
      line('w', P[5], 1.8, null, 0, false, 'shore')
      line('w', P[1])
      line('1', P[2], 1.85 * v, null, 13.45)
      line('2', P[2], 2.9 * v, null, 12.5)
      line('4', P[4], 6.1 * v)
      line('3', P[4], 4.85 * v)
      line('3', P[3], 3.75 * v, null, 0, false, 'major')
      line('4', P[3], 5 * v, null, 0, false, 'high')
      line('e', dark ? '#4c615f' : '#c7d2cd', 0.7, null, 16.7, true)
      line('m', dark ? '#769f9c' : '#83a5a5', 1.7 * v, [5 * v, 4 * v], 13)
      line('t', dark ? '#d3a075' : plain ? '#83898c' : '#af885e', 2 * v, null, 13)
      line('t', P[3], 0.95 * v, [3, 4], 13, false, 'tram')
      line('j', P[8], 2.95 * v)
      line('j', P[3], 1.42 * v, [4 * v, 6 * v], 0, false, 'rail')
      if (z >= 14)
        for (let [k, i, j] of stops)
          if (inBox(i, j, 3))
            svgEl(g, 'circle', {
              cx: i,
              cy: j,
              r: 3.55 / s,
              fill: P[9],
              stroke: P[3],
              'stroke-width': 1.5 / s,
            })
      const text = svgEl(group, 'g', {
        id: 'geotext',
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'stroke-linejoin': 'round',
        style: 'paint-order:stroke fill;font-family:system-ui,sans-serif',
      })
      sheet.setAttribute('width', w + pad * 2)
      sheet.setAttribute('height', h + pad * 2)
      sheet.replaceChildren(group)
      lastDraw = { city: c, theme, z, w, h, pad, origin, group, text }
    }
    const anchor = lastDraw.origin.subtract([pad, pad])
    L.DomUtil.setPosition(sheet, anchor.subtract(pixel))
    lastDraw.text.setAttribute('transform', `translate(${origin.x - anchor.x} ${origin.y - anchor.y})`)
    const parts = []
    let txtbox = reserved.slice()
    function textAt(str, X, Y, size, col, bold, halo = P[0], extra = 6) {
      if (X < 0 || Y < 13 || X > w || Y > h - 15) return
      let ww = [...str].reduce((a, k) => a + (k.charCodeAt(0) > 255 ? 0.51 : 0.3) * size, extra),
        hh = size * 0.7 + extra * 0.55
      if (
        X - ww < 2 ||
        X + ww > w - 2 ||
        txtbox.some((a) => Math.abs(a[0] - X) < a[2] + ww && Math.abs(a[1] - Y) < a[3] + hh)
      )
        return
      parts.push(
        `<text x="${X}" y="${Y}" font-size="${size}" font-weight="${bold ? 650 : 500}" stroke="${halo}" stroke-width="3" fill="${col}">${esc(str)}</text>`,
      )
      txtbox.push([X, Y, ww, hh])
    }
    const seaTitles = {
      S: [
        [43.0508, 141.366, '丰 平 川'],
        [43.0761, 141.3391, '北海道大学'],
        [43.0608, 141.3373, '大 通 公 园'],
      ],
      O: [
        [43.2036, 141.0081, '小 樽 港'],
        [43.199, 141.0023, '小 樽 运 河'],
      ],
      H: [
        [41.7699, 140.7129, '函 馆 港'],
        [41.7663, 140.755, '津 轻 海 峡'],
        [41.757, 140.703, '函 馆 山'],
      ],
      T: [
        [42.5682, 140.8169, '洞　爷　湖'],
        [42.5723, 140.835, '洞 爷 湖'],
      ],
      A: [
        [40.8311, 140.7401, '青 森 湾'],
        [40.83035, 140.73545, '青 森 湾'],
      ],
    }
    let seen = new Set()
    if (!raw)
      for (let [la, lo, tt] of seaTitles[c]) {
        let pt = map.latLngToContainerPoint([la, lo])
        if (seen.has(tt.replace(/\s/g, ''))) continue
        let n = txtbox.length
        textAt(tt, pt.x, pt.y, 14, dark ? '#94cfca' : '#31648a', true, dark ? P[0] : '#f2faf9', 11)
        if (txtbox.length !== n) seen.add(tt.replace(/\s/g, ''))
      }
    let place = (code, txt, i, j, detailed = false) => {
      if (
        !raw &&
        theme === 'snow' &&
        code === 422 &&
        z < 13.6 &&
        !/札幌|小樽|函館|青森|大通|すすきの|円山公園/.test(txt)
      )
        return
      let station = code === 422,
        neigh = code <= 220 || code === 800
      if ((neigh && z < (raw ? 13 : 14)) || (!station && z < (theme === 'snow' && !raw ? 14.2 : 12.25)))
        return
      if (z < 15 && txt.includes('（')) txt = txt.split('（')[0]
      let X = dx + i * s,
        Y = dy + j * s
      if (seen.has(txt)) return
      let n = txtbox.length
      textAt(
        txt,
        X,
        Y,
        station ? 12.5 : neigh ? 11.5 : 11.5,
        station ? P[9] : dark ? '#b7cccc' : neigh ? '#60788d' : '#546a83',
        station,
        P[0],
        raw ? 4 : station ? 6 : z < 15 ? 12 : 6,
      )
      if (txtbox.length !== n) seen.add(txt)
    }
    for (let t of labels) if (t[0] === 422) place(...t)
    if (z >= (raw ? 14.75 : 16.05))
      for (let t of captions)
        if (t[0] === 800 || (t[0] > 800 && t[0] < 900 && (raw || z > 17))) place(...t, true)
    for (let t of labels)
      if (
        t[0] !== 422 &&
        t[1].length <= 14 &&
        (![432, 413, 631, 681].includes(t[0]) || z >= (raw ? 13.8 : 15))
      )
        place(...t)

    lastDraw.text.innerHTML = parts.join('')
  }
  map.on('zoom', () => {
    if (!lastDraw || inside) return
    const { pad, origin, z } = lastDraw,
      K = 2 ** (map.getZoom() - z)
    L.DomUtil.setTransform(
      sheet,
      origin.subtract([pad, pad]).multiplyBy(K).subtract(map.getPixelOrigin()),
      K,
    )
  })

  return { load, paint: vectorBase }
}
