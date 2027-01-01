'use strict'

// Assemble the standalone app without network access or a package install.
// The engine runs in both the main page and workers. Keep its load order explicit.
const fs = require('node:fs')
const path = require('node:path')
const engineOrder = require('./engine-order.json')
const catalog = require('../src/materials/catalog-core')
const root = path.resolve(__dirname, '..')
let site = null, bundled = null
const read = file => {
  if (bundled && file.endsWith('.js')) bundled.push(file)
  return fs.readFileSync(path.join(root, file), 'utf8')
}
const base64 = file => fs.readFileSync(path.join(root, file), 'base64')
const json = file => JSON.parse(read(file))
const template = name => read('web/templates/' + name + '.html')
const style = name => read('web/styles/' + name + '.css')
const shader = name => read('web/shaders/' + name + '.glsl')
const ui = name => read('web/ui/' + name + '.js')
const media = name => read('web/media/media-' + name + '.js')
const example = name => json('examples/' + name + '.json')
const scripts = parts => parts.join('\n;\n')
const safe = value => JSON.stringify(value).replace(/</g, '\\u003c')
const tabs = ['project', 'elements', 'fluids', 'remesh', 'motion', 'coupon', 'heat', 'import', 'points', 'printing','geometry']

// This function is embedded in the document. Defer parsing large fixtures until
// first use and keep them out of the engine script copied to each worker.
function gfemLazy(obj, key, build) {
  Object.defineProperty(obj, key, {
    enumerable: true, configurable: true,
    get() {
      const value = build()
      Object.defineProperty(obj, key, { value, writable: true, configurable: true, enumerable: true })
      return value
    }
  })
}

// Embedded in the hosted page only. The offline bundle inlines these bytes.
function gfemSiteEnv(url) {
  let pending
  globalThis.gfemEnvBytes = null
  globalThis.loadGFEMEnv = () => pending ??= fetch(url).then(response => {
    if (!response.ok) throw Error('Could not load the workshop environment map (' + response.status + ').')
    return response.arrayBuffer()
  }).then(buffer => { globalThis.gfemEnvBytes = new Uint8Array(buffer) }, error => {
    pending = null
    throw error
  })
}

// GitHub Pages cannot send headers. The assistant companion listens on a
// configurable loopback port. Workers start from blob URLs.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' blob: data: ws://127.0.0.1:*",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'"
].join('; ')

function asset(name, bytes, folder = 'assets') {
  const key = require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  const file = folder + '/' + key + '-' + name
  fs.mkdirSync(path.join(site.directory, folder), { recursive: true })
  fs.writeFileSync(path.join(site.directory, file), bytes)
  return file
}
const copy = file => asset(path.basename(file), fs.readFileSync(path.join(root, file)))

// Synchronous consumers keep reading the same globals. The hosted page loads
// them from one separately cached script that runs before any other code.
function shared(code) {
  if (!site) return code
  site.data.push(code)
  return ''
}

function fixture(obj, key, value) {
  return shared('gfemLazy(' + obj + ',' + safe(key) + ',()=>JSON.parse(' + safe(JSON.stringify(value)) + '));')
}

function modelData() {
  const parts = { Lug: 'lug', Impact: 'impact', Refined: 'lug-fine', Tube: 'tube' }
  return scripts([
    gfemLazy.toString(), shared('globalThis.gfemParts={}'),
    ...Object.entries(parts).map(([k, n]) => fixture('gfemParts', k, example(n))),
    'globalThis.localStudy=' + safe(example('local-study')),
    fixture('globalThis', 'denseLug', example('lug-dense'))
  ])
}

function mediaData() {
  const environment = shader('media-env')
  const sky = shader('media-sky')
  const lit = name => shader(name).replace('/*sky*/', environment + '\n' + sky)
  const sources = [
    shader('media.vert'),
    lit('media.frag').replace('/*pbr*/', shader('media-pbr')),
    lit('media-post').replace('/*liquid*/', shader('media-liquid')),
    shader('media-aa'), shader('media-temporal')
  ]
  const textures = ['Diffuse', 'nor_gl'].map(name => site ? copy('web/assets/' + name + '.jpg') :
    'data:image/jpeg;base64,' + base64('web/assets/' + name + '.jpg'))
  const tracer = shader('media-trace').replace('/*env*/', environment).replace('/*sky*/', sky)
  return scripts([
    'const gfemMediaUI=' + safe(template('media')),
    'const gfemMediaShaders=' + safe(sources),
    'const gfemRock=' + safe(textures),
    site ? '(' + gfemSiteEnv + ')(' + safe(copy('web/assets/hall.hdr')) + ')' :
    'const gfemEnvBytes=' + safe(base64('web/assets/hall.hdr')),
    'const gfemTraceGLSL=' + safe(tracer)
  ])
}

// Pages fetches only the selected recording. The portable app embeds both.
function galleryAssets(directory) {
  const assets = {}
  for (const id of ['enamel', 'film']) {
    const item = assets[id] = {}
    for (const type of ['loop', 'poster']) {
      const ext = type === 'poster' ? 'png' : 'webp'
      const name = id + (type === 'poster' ? '-poster' : '') + '.' + ext
      const bytes = fs.readFileSync(path.join(root, 'web/assets/previews', name))
      if (directory) {
        item[type] = asset(name, bytes, 'previews')
      } else {
        item[type] = 'data:image/' + ext + ';base64,' + bytes.toString('base64')
      }
    }
  }
  return assets
}

// The hosted worker fetches Manifold on first use. The blob bootstrap keeps
// the page's security policy and the synchronous launch in studio-solid.js.
function solid(source) {
  const binary = safe(base64('native/manifold/manifold.wasm'))
  const license = ',solidLicense=' + safe(read('notices/Manifold.txt'))
  if (!site) return 'const solidSource=' + safe(source) + ',solidBinary=' + binary + license
  const url = asset('solid-worker.js', scripts([source,
    '{const run=self.onmessage,binary=' + binary + ';self.onmessage=({data})=>run({data:{...data,binary}})}']))
  return 'const solidSource=\'importScripts(\'+JSON.stringify(new URL(' + safe(url) + ',document.baseURI).href)+\')\',solidBinary=null' + license
}

function renderer(directory) {
  const credits = [
    'notices/README.md',
    'materials/ATTRIBUTIONS.md',
    'materials/NOTICES.md', 'materials/ANSYS.md', 'notices/LGPL-2.0-or-later.txt',
    'notices/LGPL-2.1-or-later.txt', 'notices/GPL-2.0-only.txt'
  ].map(read).join('\n\n')
  return scripts([
    fixture('globalThis', 'gfemRotor', example('rotor.gfem')),
    'globalThis.studyGuide=' + safe(json('web/assets/tasks.json')), ui('guide'),
    fixture('globalThis', 'materialRecords', catalog.load(read)),
    shared('globalThis.materialCredits=' + safe(credits)),
    read('src/materials/catalog-core.js'), read('src/io/abaqus-reader.js'),
    read('src/io/ansys-reader.js'), read('src/io/csv-cards.js'),
    ui('catalog-targets'), ui('catalog'),
    shared('globalThis.localMeshes=[]'),
    ...example('local-study').map((q, i) => fixture('localMeshes', i, example(q.mesh))),
    ...['bore', 'parts-ui', 'shell', 'ortho-fit',
        'view-input',
        'render3', 'cycleplot', 'spatial',
        'bushing-panel', 'local-view', 'mode-view', 'history-view', 'analysis-panel',
        'contact-view', 'contact-editor', 'equation-editor'].map(ui),
    read('src/mesh/facet-selection.js'), ui('region-editor'), ui('check-ui'),
    read('src/studies/bracket-study.js'),
    ...['storage', 'storage-notice', 'project-storage', 'drafts'].map(ui),
    ...['project-chart', 'project-data', 'project-contact', 'project-actuator',
        'project-pressure', 'project-transform', 'case-combination', 'project-geometry',
        'project-loads', 'project-log', 'project-support', 'outline', ...tabs.filter(name=>!['printing','geometry'].includes(name))].map(ui),
    'const fieldShaders=' + safe([shader('field.vert'), shader('field.frag')]),
    ...['field-options', 'field-renderer', 'orientation', 'extrema', 'scope',
        'element-view', 'secondary', 'convert'].map(ui),
    mediaData(),
    ...['shot', 'effects', 'env', 'bvh', 'trace', 'visibility', 'temporal',
        'render', 'bake', 'topology', 'glb', 'export'].map(media),
    read('web/media/media.js'), ui('commands'), ui('workbench'), ui('split'), ui('workspace'),
    ...['print-preview', 'print-section', 'print-study', 'print-material', 'print-design', 'printing'].map(ui),
    ...['primitives','profiles','curves','implicit','engine','remesh','mesh-ops','modifiers','scene','volume'].map(name=>read('src/geometry/'+name+'.js')),
    solid(scripts([read('native/manifold/manifold.mjs').replaceAll('import.meta.url','self.location.href').replace('export default Module;',''),read('src/print/audit.js'),
      read('src/print/intersections.js'),read('src/geometry/boolean.js'),read('src/geometry/float-solid.js'),ui('solid-worker')])),
    ui('studio-solid'), 'const studioNormalShader='+safe(read('web/shaders/studio-normals.wgsl')), ui('studio-compute'),
    ...['geometry-view','geometry-io','geometry-examples','geometry-editor','studio-reference','studio-demo','studio-radial','studio-edit','studio-glb','studio-material','studio-fea','studio-modifiers','studio-sculpt','studio-gizmo','studio-objects','geometry','study-commands','command-buttons'].map(ui),
    'const gfemGalleryAssets=' + safe(galleryAssets(directory)), ui('shader-gallery'),
    ...['agent-read','agent-plan','agent-results'].map(name=>read('src/project/'+name+'.js')),
    ...['assistant-workspaces','assistant-review','assistant-actions','assistant-connection',
        'assistant-local','assistant-preview','assistant-images','assistant-dock','assistant'].map(ui)
  ])
}

function build(directory) {
  site = directory ? { directory, data: [] } : null
  try { return assemble(directory) } finally { site = null }
}

// Files concatenated into the page and its workers, in load order.
function bundledFiles() {
  bundled = []
  try { build(); return bundled } finally { bundled = null }
}

function assemble(directory) {
  const wasm = base64('native/gfem.wasm')
  const blocks = {
    SPHNOTICE: read('notices/SPlisHSPlasH.txt'),
    IMNOTICE: read('notices/Instant-Meshes.txt'),
    BLOODLICENSE: read('notices/BLOOD-LICENSE.txt'),
    MITTEXT: read('web/mit') + '\n\n' + read('notices/Source-Sans-3.txt'),
    BASE: style('fonts').replace(/\.\.\/assets\/fonts\/([\w.-]+\.woff2)/g,
      (_, file) => site ? copy('web/assets/fonts/' + file) : 'data:font/woff2;base64,' + base64('web/assets/fonts/' + file)) + style('base').replace(/svg/g, 'svg:not(.ico)'),
    SHELL: ['shell', 'secondary', 'bore', 'elements', 'spatial', 'catalog', 'check-ui',
            'guide', 'project', 'legacy-desktop', 'workbench', 'project-log', 'commands',
            'split', 'subpages', 'material-units', 'measure', 'convert', 'media', 'shader-gallery', 'layout', 'workspace', 'inspector', 'printing','assistant','geometry','geometry-editor','studio','studio-material','studio-fea','studio-modifiers','studio-objects','command-buttons'].map(style).join('\n'),
    CAMERA: shader('camera').split('/// Focal')[0],
    PRINTCORE: scripts(require('./print-order.json').map(read)),
    CATALOG: template('catalog'),
    CONTENT: tabs.map(template).join('\n'),
    DEMODATA: modelData(),
    ENGINE: scripts([
      'globalThis.gfemBytes=((s)=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0)))("' + wasm + '")',
      ...engineOrder.map(read)
    ]),
    CONTROLLER: scripts([
      'globalThis.GFEMSources={};globalThis.GFEMPrintSources={}', media('sources'), media('fe'), media('bars'),
      read('src/materials/quantities.js'), ui('measure'), ui('subpages'), ui('icons'),
      ui('command-icons'), ui('ribbon'),
      ui('focus-keep'),
      ui('controller')
    ]),
    RENDERER: renderer(directory)
  }
  let source = template('studio')
  for (const token of Object.keys(blocks)) {
    if (!source.includes(token)) throw Error('Missing template token ' + token)
  }
  const insert = (anchor, before, after = '') => {
    if (!source.includes(anchor)) throw Error('Missing template anchor ' + anchor)
    source = source.replace(anchor, () => before + anchor + after)
  }
  insert('<meta charset=utf-8>', '', '<meta http-equiv="Content-Security-Policy" content="' + policy + '">')
  if (site) {
    const data = asset('data.js', scripts([gfemLazy.toString(), ...site.data]))
    insert('<script>DEMODATA</script>', '<script src="' + data + '"></script>')
    insert('<details><summary>Software licenses</summary>', '<p><a href="GFEM.html" download>Download GFEM for offline use</a></p>')
  }
  return source.replace(new RegExp(Object.keys(blocks).join('|'), 'g'), token => blocks[token])
}

if (require.main === module) {
  if (process.argv[2] === '--site') {
    const directory = path.join(root, '.site')
    for (const folder of ['previews', 'assets']) fs.rmSync(path.join(directory, folder), { recursive: true, force: true })
    fs.mkdirSync(path.join(directory, 'previews'), { recursive: true })
    fs.writeFileSync(path.join(directory, 'index.html'), build(directory))
    fs.writeFileSync(path.join(directory, 'GFEM.html'), build())
    fs.copyFileSync(path.join(root, 'LICENSE'), path.join(directory, 'LICENSE'))
  } else {
    const output = process.argv[2] || path.join(root, 'dist/GFEM.html')
    fs.mkdirSync(path.dirname(output), { recursive: true })
    fs.writeFileSync(output, build())
  }
}
module.exports = { build, bundledFiles, policy }
