import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
const root = resolve('dist')
// Only the test server serves two consecutive builds in the isolated upgrade scope.
const original = await readFile(resolve(root, 'hokkaido/public/index.html'), 'utf8')
const prior = original.replace(/data-version="[^"]+"/, 'data-version="preview"')
const digest = (page) => createHash('sha256').update(page).digest('hex')
let advanced = false
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.avif': 'image/avif',
  '.json': 'application/json',
}
createServer(async (req, res) => {
  try {
    let p = new URL(req.url, 'http://localhost').pathname
    if (p === '/advance' && req.method === 'POST') {
      advanced = true
      res.writeHead(204)
      res.end()
      return
    }
    const preview = p.startsWith('/upgrade/') && !advanced
    p = p.replace(/^\/upgrade\//, '/hokkaido/public/')
    const f = resolve(root, '.' + p + (p.endsWith('/') ? 'index.html' : ''))
    if (!f.startsWith(root + sep)) throw Error()
    let data = await readFile(f)
    if (preview && f.endsWith('/index.html')) data = prior
    if (preview && f.endsWith('/sw.js'))
      data = data
        .toString()
        .replace(/"version":"[^"]+"/, '"version":"preview"')
        .replace(digest(original), digest(prior))
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('missing')
  }
}).listen(41963, '127.0.0.1')
