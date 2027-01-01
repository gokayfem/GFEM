'use strict'

// Assemble the standalone app without network access or a package install.
// The engine runs in both the main page and workers. Keep its load order explicit.
const fs = require('node:fs')
const path = require('node:path')
const engineOrder = require('./engine-order.json')
const catalog = require('../src/materials/catalog-core')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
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

function fixture(obj, key, value) {
  return 'gfemLazy(' + obj + ',' + safe(key) + ',()=>JSON.parse(' + safe(JSON.stringify(value)) + '));'
}

function modelData() {
  const parts = { Lug: 'lug', Impact: 'impact', Refined: 'lug-fine', Tube: 'tube' }
  return scripts([
    gfemLazy.toString(), 'globalThis.gfemParts={}',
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
  const textures = ['Diffuse', 'nor_gl'].map(name =>
    'data:image/jpeg;base64,' + base64('web/assets/' + name + '.jpg'))
  const tracer = shader('media-trace').replace('/*env*/', environment).replace('/*sky*/', sky)
  return scripts([
    'const gfemMediaUI=' + safe(template('media')),
    'const gfemMediaShaders=' + safe(sources),
    'const gfemRock=' + safe(textures),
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
      const ext = type === 'poster' ? 'png' : 'gif'
      const name = id + (type === 'poster' ? '-poster' : '') + '.' + ext
      const bytes = fs.readFileSync(path.join(root, 'web/assets/previews', name))
      if (directory) {
        const key = require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0, 12)
        item[type] = 'previews/' + key + '-' + name
        fs.writeFileSync(path.join(directory, item[type]), bytes)
      } else {
        item[type] = 'data:image/' + ext + ';base64,' + bytes.toString('base64')
      }
    }
  }
  return assets
}

function renderer(directory) {
  const credits = [
    'materials/NOTICES.md', 'materials/ANSYS.md', 'notices/LGPL-2.0-or-later.txt',
    'notices/LGPL-2.1-or-later.txt', 'notices/GPL-2.0-only.txt'
  ].map(read).join('\n\n')
  return scripts([
    fixture('globalThis', 'gfemRotor', example('rotor.gfem')),
    'globalThis.studyGuide=' + safe(json('web/assets/tasks.json')), ui('guide'),
    fixture('globalThis', 'materialRecords', catalog.load(read)),
    'globalThis.materialCredits=' + safe(credits),
    read('src/materials/catalog-core.js'), read('src/io/abaqus-reader.js'),
    read('src/io/ansys-reader.js'), read('src/io/csv-cards.js'),
    ui('catalog-targets'), ui('catalog'),
    'globalThis.localMeshes=[]',
    ...example('local-study').map((q, i) => fixture('localMeshes', i, example(q.mesh))),
    ...['bore', 'parts-ui', 'shell', 'ortho-fit', 'render3', 'cycleplot', 'spatial',
        'bushing-panel', 'local-view', 'mode-view', 'history-view', 'analysis-panel',
        'contact-view', 'contact-editor', 'equation-editor'].map(ui),
    read('src/mesh/facet-selection.js'), ui('region-editor'), ui('check-ui'),
    read('src/studies/bracket-study.js'),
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
    'const solidSource='+safe(scripts([read('native/manifold/manifold.mjs').replaceAll('import.meta.url','self.location.href').replace('export default Module;',''),read('src/print/audit.js'),
      read('src/print/intersections.js'),read('src/geometry/boolean.js'),read('src/geometry/float-solid.js'),ui('solid-worker')]))+
      ',solidBinary='+safe(base64('native/manifold/manifold.wasm'))+',solidLicense='+safe(read('notices/Manifold.txt')),
    ui('studio-solid'), 'const studioNormalShader='+safe(read('web/shaders/studio-normals.wgsl')), ui('studio-compute'),
    ...['geometry-view','geometry-io','geometry-examples','geometry-editor','studio-reference','studio-demo','studio-radial','studio-edit','studio-glb','studio-material','studio-fea','studio-modifiers','studio-sculpt','studio-gizmo','studio-objects','geometry','study-commands','command-buttons'].map(ui),
    'const gfemGalleryAssets=' + safe(galleryAssets(directory)), ui('shader-gallery'),
    ...['agent-read','agent-plan','agent-results'].map(name=>read('src/project/'+name+'.js')),
    ...['assistant-workspaces','assistant-review','assistant-actions','assistant-connection',
        'assistant-local','assistant-preview','assistant-images','assistant-dock','assistant'].map(ui)
  ])
}

function build(directory) {
  const wasm = base64('native/gfem.wasm')
  const blocks = {
    SPHNOTICE: read('notices/SPlisHSPlasH.txt'),
    IMNOTICE: read('notices/Instant-Meshes.txt'),
    BLOODLICENSE: read('notices/LICENSE'),
    MITTEXT: read('web/mit') + '\n\n' + read('notices/Source-Sans-3.txt'),
    BASE: style('fonts').replace(/\.\.\/assets\/fonts\/([\w.-]+\.woff2)/g,
      (_, file) => 'data:font/woff2;base64,' + base64('web/assets/fonts/' + file)) + style('base').replace(/svg/g, 'svg:not(.ico)'),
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
      ui('command-icons'), ui('ribbon'), ui('controller')
    ]),
    RENDERER: renderer(directory)
  }
  const source = template('studio')
  for (const token of Object.keys(blocks)) {
    if (!source.includes(token)) throw Error('Missing template token ' + token)
  }
  return source.replace(new RegExp(Object.keys(blocks).join('|'), 'g'), token => blocks[token])
}

if (require.main === module) {
  if (process.argv[2] === '--site') {
    const directory = path.join(root, '.site')
    fs.mkdirSync(path.join(directory, 'previews'), { recursive: true })
    fs.writeFileSync(path.join(directory, 'index.html'), build(directory))
    fs.copyFileSync(path.join(root, 'LICENSE'), path.join(directory, 'LICENSE'))
  } else {
    const output = process.argv[2] || path.join(root, 'dist/GFEM.html')
    fs.mkdirSync(path.dirname(output), { recursive: true })
    fs.writeFileSync(output, build())
  }
}
module.exports = { build }
