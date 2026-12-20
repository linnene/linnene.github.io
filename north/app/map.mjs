import { mountChart } from './chart.mjs'
import { segments } from './trip.mjs'
export function createMap({ esc, icon, select, showZone, peek, toast }) {
  const map = L.map('map', {
    zoomControl: false,
    attributionControl: false,
    zoomSnap: 0.25,
    minZoom: 9,
    maxZoom: 19,
    preferCanvas: true,
    zoomAnimation: false,
    fadeAnimation: false,
    markerZoomAnimation: false,
    maxBoundsViscosity: 0.9,
  })
  L.control.zoom({ position: 'bottomright', zoomInTitle: '放大', zoomOutTitle: '缩小' }).addTo(map)
  L.control
    .attribution({ prefix: false })
    .addTo(map)
    .addAttribution(
      '<a target="_blank" rel="noreferrer" href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院 ↗</a> · <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OSM ↗</a>',
    )
  const chart = mountChart(map, esc),
    layer = L.layerGroup().addTo(map)
  let session,
    gen = 0,
    active = false,
    frame = 0,
    city,
    bounds
  function defer() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(paint)
  }
  map
    .on('movestart', () => {
      active = true
    })
    .on('moveend', () => {
      active = false
      defer()
    })
  map.on('click', () => {
    if (!session?.pin) select(null)
  })
  async function draw(s) {
    const seq = ++gen
    session = s
    if (!map.getContainer().offsetWidth) return
    map.invalidateSize({ pan: false })
    let rect
    try {
      rect = await chart.load(s.c, s.theme)
    } catch {
      toast('此区域底图未能打开，请重试')
      return
    }
    if (gen !== seq) return
    const [x, y, r, b] = rect
    bounds = L.latLngBounds(
      map.unproject([x * 256, y * 256], 14),
      map.unproject([r * 256, b * 256], 14),
    )
    if (city !== s.c) {
      city = s.c
      map.setMaxBounds(null)
      map.setMinZoom(9)
    }
    const v = map.getSize()
    map.setMinZoom(
      Math.min(
        14,
        Math.max(9, Math.ceil(4 * (14 + Math.log2(Math.max(v.x / (r - x), v.y / (b - y)) / 256))) / 4),
      ),
    )
    const pts = s.points.filter((p) => p.xy)
    if (s.focus) map.setView(s.focus, Math.max(15.75, map.getZoom() || 0), { animate: false })
    else if (s.fit || !map._loaded) {
      const coords = pts.length ? pts.map((p) => p.xy) : [s.defaultXY]
      map.fitBounds(coords, {
        paddingTopLeft: [36, 120],
        paddingBottomRight: [38, s.route ? 136 : 65],
        maxZoom: s.zone ? 16.25 : 15.25,
        animate: false,
      })
    }
    map.setMaxBounds(bounds)
    defer()
  }
  function paint() {
    if (!map._loaded || active || !city || city !== session.c || !map.getContainer().offsetWidth) return
    layer.clearLayers()
    const { points, route, c, selected, favorites, me, pin } = session
    const zoom = map.getZoom(),
      size = map.getSize(),
      boxes = [],
      groups = []
    const overlap = (x, y, w, h) =>
      boxes.some(([xx, yy, ww, hh]) => Math.abs(x - xx) < w + ww && Math.abs(y - yy) < h + hh)
    if (route)
      for (const path of segments(route, c)) {
        L.polyline(path, { color: '#fff', weight: 6, opacity: 0.9, interactive: false }).addTo(layer)
        L.polyline(path, { color: '#2166a1', weight: 3.2, dashArray: '6 5', interactive: false }).addTo(
          layer,
        )
      }
    const ps = points
      .filter((p) => p.xy && map.getBounds().contains(p.xy))
      .sort(
        (a, b) =>
          Number(b.id === selected) - Number(a.id === selected) ||
          Number(favorites.has(b.id)) - Number(favorites.has(a.id)),
      )
    for (const p of ps) {
      const pt = map.latLngToContainerPoint(p.xy)
      const near =
        !route &&
        !pin &&
        zoom < 16.5 &&
        p.id !== selected &&
        groups.find((g) => g.items[0].id !== selected && g.pt.distanceTo(pt) < (zoom < 13 ? 59 : 42))
      if (near) {
        near.items.push(p)
        continue
      }
      groups.push({ pt, items: [p] })
    }
    for (const { pt, items } of groups) {
      let p = items[0],
        group = items.length > 1
      const label = p.id.startsWith('local-') ? '自存' : p.short
      const w = group ? Math.min(56, 22 + label.length * 6) : 20
      const within = (point) =>
        L.point(
          Math.max(w + 3, Math.min(size.x - w - 3, point.x)),
          Math.max(120, Math.min(size.y - 28, point.y)),
        )
      let q = within(pt)
      for (let t = 0; t < 75 && overlap(q.x, q.y, w, 20); t++) {
        let radius = 9 * Math.sqrt(t + 1),
          a = t * 2.4
        q = within(pt.add([Math.cos(a) * radius, Math.sin(a) * radius]))
      }
      const xy = map.containerPointToLatLng(q)
      if (pt.distanceTo(q) > 10) {
        L.polyline([p.xy, xy], { color: '#557c9b', weight: 1, interactive: false }).addTo(layer)
        L.circleMarker(p.xy, {
          radius: 2.8,
          weight: 1,
          fillOpacity: 1,
          color: '#fff',
          fillColor: '#215986',
          interactive: false,
        }).addTo(layer)
      }
      boxes.push([q.x, q.y, w, 20])
      const isSaved = favorites.has(p.id),
        food = p.t.includes('餐'),
        hot = p.id === selected
      const index = route ? route.findIndex((a) => a?.id === p.id) : -1
      const sym = route
        ? (p.done ? '✓ ' : '') + (index + 1)
        : icon(
            isSaved
              ? 'heart'
              : food
                ? 'food'
                : p.t.includes('拍')
                  ? 'camera'
                  : p.t.includes('书')
                    ? 'book'
                    : 'point',
          )
      const text = esc((p.label || p.n.split('｜')[0]).slice(0, 9))
      const title = group ? label + '等 ' + items.length + ' 处' : p.n
      const caption =
        !group &&
        q.x > 44 &&
        q.x < size.x - 44 &&
        !overlap(q.x, q.y + 30, 43, 9) &&
        q.y < size.y - 32 &&
        q.y > 83
      if (caption) boxes.push([q.x, q.y + 30, 43, 9])
      const html = group
        ? '<' +
          'span>' +
          esc(items.every((i) => i.z === p.z) ? label.slice(0, 5) : '附近') +
          '<small>' +
          items.length +
          '</small></span>'
        : '<span>' + sym + '</span>' + (caption ? '<em>' + text + '</em>' : '')
      let m = L.marker(xy, {
        title,
        zIndexOffset: hot ? 500 : 0,
        icon: L.divIcon({
          iconSize: [w * 2, 40],
          className:
            'pin ' + (group ? 'group' : hot ? 'chosen' : isSaved ? 'saved' : food ? 'meal' : ''),
          html,
        }),
      }).addTo(layer)
      m.getElement().setAttribute('aria-label', title)
      m.on('click', () => {
        if (group) {
          map.fitBounds(
            items.map((i) => i.xy),
            { padding: [62, 126], maxZoom: 17, animate: false },
          )
          if (map.getZoom() <= zoom) map.setView(p.xy, Math.min(18, zoom + 1.5), { animate: false })
        } else if (!pin) select(p.id)
      })
    }
    if (me && bounds.contains(me))
      L.circleMarker(me, {
        radius: 7,
        color: '#fff',
        weight: 3,
        fillColor: '#317eef',
        fillOpacity: 1,
        interactive: false,
      }).addTo(layer)
    chart.paint(boxes)
  }
  return {
    draw,
    center() {
      let p = map.getCenter()
      return [+p.lat.toFixed(6), +p.lng.toFixed(6)]
    },
    contains: (xy) => !!bounds?.contains(xy),
    distance: (p, q) => map.distance(p, q),
  }
}
