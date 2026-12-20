// Floating snow uses only transform and opacity after initial layout.
/*
Single-glyph snow adapted from Flawn's asciitopia SnowPattern
https://github.com/flawnn/asciitopia/blob/main/packages/core/src/patterns/snow.ts

MIT License

Copyright (c) 2026 Flawn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

;(() => {
  const field = document.createElement('div'),
    motion = matchMedia('(prefers-reduced-motion: reduce)')
  const key = 'north-public-snow',
    pi2 = 2 * Math.PI,
    range = (a, b) => a + (b - a) * Math.random()
  let enabled = true,
    live = false,
    lastW = 0,
    lastH = 0,
    resize
  try {
    enabled = localStorage.getItem(key) !== 'off'
  } catch {}
  field.id = 'powder'
  field.inert = true
  field.setAttribute('aria-hidden', 'true')
  document.body.append(field)

  // Integrate the two-layer drift ahead of time. The compositor can play it
  // even while the map is busy moving, with no scroll events or repaint loop.
  function fall() {
    const w = field.clientWidth,
      h = field.clientHeight
    if (!w || !h) return
    if (live && w === lastW && h === lastH) return
    lastW = w
    lastH = h
    live = true
    const batch = document.createDocumentFragment(),
      distance = h + 44
    const cell = 8,
      row = 14,
      count = Math.max(16, Math.min(100, Math.round((w / cell) * 0.54)))
    const start = range(0, 1),
      shift = range(0, 1),
      breeze = range(0, pi2)
    for (let i = 0; i < count; i++) {
      const near = i % 2 === 1
      const speed = near ? range(2.5, 4) : range(1, 2.5)
      const type = (speed - 1) / 3
      const flake = document.createElement('span')
      flake.className = near ? 'grain' : 'grain far'
      flake.textContent = type < 0.33 ? '.' : type > 0.66 ? '*' : '+'
      flake.style.fontSize =
        (type < 0.33 ? range(14, 18) : type > 0.66 ? range(13.5, 17) : range(9, 12)) + 'px'
      const x = ((start + i * 0.618034 + range(-0.022, 0.022)) % 1) * w
      const duration = distance / (speed * row)
      const progress = (shift + i / count + range(-0.32, 0.32) / count + 1) % 1
      const sway = (cell * (near ? 1 : 0.5)) / (0.2 * speed)
      const phase = range(0, pi2),
        wind = range(-0.9, 1.5),
        alpha = near ? range(0.73, 0.96) : range(0.52, 0.79)
      const gusts = Math.max(1, Math.round(duration / 11))
      const frames = [],
        steps = Math.ceil(duration * 4)
      for (let k = 0; k <= steps; k++) {
        const u = k / steps,
          t = duration * u,
          elapsed = t - progress * duration
        const y = distance * u - 22
        const ripple = -Math.cos(0.2 * speed * t + phase) * sway
        const gust = Math.sin((u - progress) * pi2 * gusts + breeze + y * 0.0015) * (near ? 9 : 5)
        const dx = x + ripple + wind * elapsed + gust
        const fade = Math.min(1, (u * distance) / 56, ((1 - u) * distance) / 48)
        const light = alpha * (0.95 + 0.05 * Math.sin(0.81 * t + phase))
        frames.push({
          transform: `translate3d(${dx.toFixed(2)}px,${y.toFixed(2)}px,0)`,
          opacity: fade * light,
        })
      }
      batch.append(flake)
      flake.animate(frames, {
        duration: duration * 1000,
        delay: -progress * duration * 1000,
        iterations: Infinity,
        easing: 'linear',
      })
    }
    field.replaceChildren(batch)
  }
  function sync() {
    const show = enabled && !motion.matches && typeof field.animate === 'function'
    field.hidden = !show
    if (show) fall()
    else if (live) {
      field.replaceChildren()
      live = false
    }
    const control = document.getElementById('snowMotion')
    if (!control) return
    control.disabled = motion.matches
    control.setAttribute('aria-checked', String(show))
    control.querySelector('span').textContent = motion.matches ? '跟随系统减少动态效果' : '飘雪'
  }
  window.flipSnow = () => {
    enabled = !enabled
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off')
    } catch {}
    sync()
  }
  window.syncSnow = sync
  if (motion.addEventListener) motion.addEventListener('change', sync)
  else motion.addListener(sync)
  window.addEventListener(
    'resize',
    () => {
      clearTimeout(resize)
      resize = setTimeout(() => {
        if (
          !field.hidden &&
          (Math.abs(lastW - field.clientWidth) > 16 || Math.abs(lastH - field.clientHeight) > 150)
        )
          fall()
      }, 240)
    },
    { passive: true },
  )
  sync()
})()
