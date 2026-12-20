import fs from 'node:fs'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const root = 'north',
  out = 'dist/hokkaido/public'
const read = (f) => fs.readFileSync(join(root, f))
const source = (f) => read(f).toString()
const sha = (x) => createHash('sha256').update(x).digest('hex')
const safe = (s) => s.replace(/<\/script/gi, '<\\/script')
let resources = {},
  includes = []
function emit(path, data) {
  fs.mkdirSync(join(out, path, '..'), { recursive: true })
  fs.writeFileSync(join(out, path), data)
  resources[path] = sha(data)
}
function pack(name, value) {
  const file = 'assets/' + name + '-' + sha(value).slice(0, 14) + '.js'
  emit(file, value)
  includes.push('<script src="./' + file + '"></script>')
}
const records = JSON.parse(source('catalog/places.json'))
if (new Set(records.map((p) => p.id)).size !== records.length) throw Error('Duplicate id')
for (const c of 'SOTHA') {
  const local = records.filter((p) => p.c === c)
  pack(
    'map-' + c,
    'window.NorthMaps.' +
      c +
      '=' +
      JSON.stringify(read('assets/maps/' + c + '.bin').toString('base64')),
  )
  for (let i = 0; i < local.length; i += 20) {
    const photos = {}
    for (const p of local.slice(i, i + 20)) {
      if (
        p.t.includes('私') ||
        'mine' in p ||
        !/^[SOHTA]\d{2,4}$/.test(p.id) ||
        p.im !== 'photos/' + p.id + '.avif'
      )
        throw Error('Unexpected private data ' + p.id)
      photos[p.id] = read('assets/' + p.im).toString('base64')
    }
    pack('photos-' + c + '-' + i, 'Object.assign(window.NorthImages,' + JSON.stringify(photos) + ')')
  }
}
for (const name of fs.readdirSync('north/pwa/icons')) emit('icons/' + name, read('pwa/icons/' + name))
emit('manifest.webmanifest', read('pwa/manifest.webmanifest'))
const result = await build({
  entryPoints: ['north/app/main.mjs'],
  format: 'iife',
  bundle: true,
  write: false,
  target: 'es2021',
  legalComments: 'inline',
})
const css = ['vendor/leaflet.css', 'app/styles.css', 'app/snow.css']
  .map(source)
  .join('\n')
  .replace(/url\(images\/[^)]+\)/g, 'none')
const data =
  'window.NorthImages ||= {};window.NorthMaps ||= {};window.NorthData=' +
  safe(JSON.stringify(records)) +
  ';'
const guard = `
if (NorthData.some(p=>!NorthImages[p.id]||!NorthMaps[p.c])) {
 document.getElementById("gallery").innerHTML='<div class="empty"><p>地图或照片没有下载完整。请联网后重试。</p><button class="primary">重新载入</button></div>'
 document.querySelector('#gallery button').onclick=()=>location.reload()
} else {
`
const app =
  guard +
  'window.NorthShell=document.documentElement.innerHTML;for(const p of NorthData){p.im=URL.createObjectURL(new Blob([Uint8Array.from(atob(NorthImages[p.id]),x=>x.charCodeAt(0))],{type:"image/avif"}))};\n' +
  result.outputFiles[0].text +
  '\n}'
const vendor =
  source('vendor/leaflet.js').replace(/\/\/# sourceMappingURL=.*/g, '') +
  '\n/*' +
  source('vendor/LICENSE') +
  '*/'
const page = source('app/index.html')
  .replace('__CSS__', () => css)
  .replace('__DATA__', () => data)
  .replace('__LIB__', () => safe(vendor))
  .replace('<script>__APP__</script>', () => includes.join('\n') + '<script>' + safe(app) + '</script>')
const sw = source('pwa/sw.js')
const version = sha(page + JSON.stringify(resources) + sw).slice(0, 16)
emit('index.html', page.replace('__VERSION__', version))
fs.writeFileSync(join(out, 'sw.js'), sw.replace('__RELEASE__', JSON.stringify({ version, resources })))
const files = Object.keys(resources)
for (const f of fs.readdirSync(out + '/assets'))
  if (/^((photos|map)-[A-Z]-).*\.js$/.test(f) && !resources['assets/' + f])
    fs.unlinkSync(out + '/assets/' + f)
console.log(
  'North',
  version,
  records.length,
  files.length,
  files.reduce((n, f) => n + fs.statSync(join(out, f)).size, 0),
  'bytes',
)
import { checkRelease } from './verify.mjs'
const verified = checkRelease(out)
if (verified.errors.length) throw Error(verified.errors.join(', '))
