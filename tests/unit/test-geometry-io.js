'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const geometry = require('../../src/geometry/engine')

// Keep browser stubs local and exercise the real codecs and solid checks.
const links = new Map(), clicks = [], timers = []
const browser = {
  Blob, Uint8Array, GFEMGeometry:geometry,
  surfaceIO:require('../../src/io/surface-io'),
  PrintSTL:require('../../src/print/stl'),
  PrintAudit:require('../../src/print/audit'),
  PrintIntersections:require('../../src/print/intersections'),
  URL:{
    createObjectURL(blob) {
      const url = 'blob:test-' + clicks.length
      links.set(url, blob)
      return url
    },
    revokeObjectURL(url) { assert(links.delete(url)) }
  },
  document:{
    createElement(tag) {
      assert.equal(tag, 'a')
      return {click() { clicks.push({name:this.download, blob:links.get(this.href)}) }}
    }
  },
  setTimeout(callback) { timers.push(callback) }
}
const source = require.resolve('../../web/ui/geometry-io')
vm.runInNewContext(fs.readFileSync(source,'utf8'), browser, {filename:source})
const {read, download} = browser.GFEMGeoIO
const file = (name, data) => Object.assign(new Blob([data]), {name})

async function test() {
  const tetra = {
    kind:'mesh', name:'Small tetra',
    vertices:[[0,0,0],[2,0,0],[0,3,0],[0,0,4]],
    triangles:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
  }
  const mesh = geometry.build(tetra)
  for (const [format,type] of [['json','application/json'],['obj','text/plain'],['stl','model/stl']]) {
    download(tetra, mesh, format)
    const {name,blob} = clicks.pop()
    assert.equal(name, 'Small-tetra.' + format)
    assert.equal(blob.type, type)
    assert.equal(links.size, 1)
    timers.shift()()
    assert.equal(links.size, 0)
    const recipe = await read(file(name, blob))
    if (format === 'json') assert.deepEqual(structuredClone(recipe), tetra)
    else {
      assert.equal(recipe.kind, 'mesh')
      assert.equal(recipe.name, 'Small-tetra')
      assert.equal(recipe.triangles.length, 4)
      const {report} = geometry.build(recipe)
      assert(report.ok)
      assert.equal(report.volume, 4)
    }
  }

  const bird = require('../../web/ui/studio-demo')()
  const model = geometry.build(bird)
  assert(model.vertices.length > 30000)
  const surface = {vertices:model.vertices, faces:model.triangles}
  assert.throws(() => browser.surfaceIO.writeOBJ(surface), /30,000/)
  assert.throws(() => browser.surfaceIO.asShell(surface), /30,000/)
  download(bird, model, 'obj')
  const exported = clicks.pop()
  timers.shift()()
  const imported = await read(file(exported.name, exported.blob))
  assert.deepEqual(imported.vertices, model.vertices)
  assert.deepEqual(Array.from(imported.triangles), model.triangles)

  const quad = await read(file('plate.v1.OBJ','v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4'))
  assert.equal(quad.name, 'plate.v1')
  assert.deepEqual(structuredClone(quad.triangles), [[0,1,2],[0,2,3]])
  assert.throws(() => download(quad, geometry.build(quad), 'stl'), /open edges/)
  assert.throws(() => download(tetra, mesh, 'pdf'), /JSON, OBJ or STL/)
  assert.equal(links.size, 0)
  assert.equal(clicks.length, 0)

  download({kind:'bezier'}, {vertices:[[0,0,0],[1,2,3]],lines:[[0,1]]}, 'obj')
  const curve = clicks.pop()
  assert.equal(curve.name, 'bezier.obj')
  assert.match(await curve.blob.text(), /^v 0 0 0\nv 1 2 3\nl 1 2$/m)
  timers.shift()()

  for (const [input,error] of [
    [null, /nonempty/],
    [file('empty.json',''), /nonempty/],
    [{name:'large.obj',size:32*1024*1024+1}, /32 MiB/],
    [file('wrong.txt','{}'), /JSON recipe/],
    [file('broken.json','{'), {name:'SyntaxError'}],
    [file('invalid.json','{"kind":"unknown"}'), /supported geometry/],
    [file('broken.obj','v 0 0 0\nf 1 2 3'), /invalid index/],
    [file('broken.stl','invalid'), /STL:/],
    [file('large.obj','v 0 0 0\n'.repeat(120001)), /120,000 vertices/],
    [file('large.obj','f 1 2 3\n'.repeat(120001)), /120,000 faces/]
  ]) await assert.rejects(read(input), error)
  console.log('Geometry I/O passed')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
