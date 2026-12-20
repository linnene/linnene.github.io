import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
export function checkRelease(dir, read = (path) => readFileSync(join(dir, path))) {
  const errors = [],
    warnings = []
  let bytes = 0
  const fail = (s) => errors.push(s)
  try {
    const sw = read('sw.js').toString()
    const version = JSON.parse(sw.match(/const RELEASE\s*=\s*(\{"version".+?\}\})/)[1])
    const approved = new Set(['sw.js', ...Object.keys(version.resources)])
    const actual = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => !f.isDirectory())
      .map((f) => join(f.parentPath, f.name).slice(dir.length + 1))
    for (const f of actual) if (!approved.has(f)) fail('unexpected file ' + f)
    const html = read('index.html').toString()
    const manifest = JSON.parse(read('manifest.webmanifest'))
    const scope = '/hokkaido/public/'
    if (
      !['id', 'scope', 'start_url'].every((k) => manifest[k] === scope) ||
      manifest.display !== 'standalone'
    )
      fail('manifest scope')
    if (
      !html.includes('data-version="' + version.version + '"') ||
      !html.includes('data-pagefind-ignore="all"')
    )
      fail('version or index')
    if (/sourceMappingURL=/.test(html + sw)) fail('source map')
    if (
      /<script\b[^>]*\bsrc=["'](?!\.\/assets\/)|<link\b[^>]*href=["'](?:https?:)?\/\/|googletagmanager\.com|google-analytics\.com/i.test(
        html,
      )
    )
      fail('external request')
    if (
      /"mine"\s*:|"travelDates"\s*:|我选的|window\.NorthPocket\s*=\s*\{|\/Users\/|file:\/\/\/|已订酒店/.test(
        html,
      )
    )
      fail('personal data')
    for (const [path, digest] of Object.entries(version.resources)) {
      if (
        !/^(?:assets\/(?:photos|map)-[A-Z]-[\da-f-]+\.js|index\.html|manifest\.webmanifest|icons\/icon-\d+\.png)$/.test(
          path,
        )
      ) {
        fail('unexpected ' + path)
        continue
      }
      if (path.startsWith('assets/') && !html.includes('src="./' + path + '"'))
        fail('unlinked pack ' + path)
      let data
      try {
        data = read(path)
      } catch {}
      if (!data) {
        fail('missing ' + path)
        continue
      }
      bytes += Buffer.byteLength(data)
      if (createHash('sha256').update(data).digest('hex') !== digest) fail('digest ' + path)
    }
    for (const file of [
      'index.html',
      'manifest.webmanifest',
      ...manifest.icons.map((i) => i.src),
      ...Array.from(html.matchAll(/<script src="\.\/([^"]+)"/g), (m) => m[1]),
    ]) {
      if (!approved.has(file)) fail('offline dependency missing ' + file)
    }
  } catch (e) {
    fail('invalid release ' + e.message)
  }
  return { errors, warnings, bytes }
}
