'use strict'
// Serve the Pages build from loopback and check deferred assets, the content
// security policy and the features it must leave working.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const { createHash } = require('node:crypto')
const { join, extname } = require('node:path')

const root = join(__dirname, '../..'), site = join(root, '.site')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const requested = [], sockets = new Set()
let failEnv = false, paired = null

const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://x').pathname.replace(/^\/GFEM\//, '') || 'index.html'
  requested.push(name)
  const file = join(site, name)
  if (!/^[\w./-]+$/.test(name) || name.includes('..') || !fs.existsSync(file)) { res.writeHead(404); return res.end() }
  if (failEnv && name.endsWith('.hdr')) { res.writeHead(503); return res.end() }
  res.writeHead(200, { 'Content-Type': types[extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
  fs.createReadStream(file).pipe(res)
})
// Minimal companion handshake: accept the pairing key and announce readiness.
server.on('upgrade', (req, socket) => {
  sockets.add(socket)
  socket.on('error', () => {})
  socket.on('data', () => socket.end())
  paired = { url: req.url, key: req.headers['sec-websocket-protocol'] }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\nSec-WebSocket-Protocol: ' + paired.key + '\r\n\r\n')
  const body = Buffer.from(JSON.stringify({ type: 'ready', mcpAvailable: false }))
  socket.write(Buffer.concat([Buffer.from([0x81, body.length]), body]))
})

const count = suffix => requested.filter(name => name.endsWith(suffix)).length

function observe() {
  window.violations = []
  document.addEventListener('securitypolicyviolation', e => violations.push(e.effectiveDirective + ' ' + e.blockedURI))
}

// Runs inside either build.
async function capabilities() {
  const out = {}
  out.wasm = WebAssembly.validate(gfemBytes) && !!makeGFEM(gfemBytes)
  const url = URL.createObjectURL(new Blob([document.getElementById('elengine').textContent,
    '\n;self.onmessage=()=>postMessage(typeof GFEMProject.execute)'], { type: 'text/javascript' }))
  const worker = new Worker(url)
  out.worker = await new Promise((resolve, reject) => {
    worker.onmessage = e => resolve(e.data)
    worker.onerror = e => reject(Error(e.message || 'Worker failed'))
    worker.postMessage(0)
  })
  worker.terminate()
  const recipe = { kind: 'cylinder', radius: 10, height: 20, segments: 16 }
  const scene = { kind: 'scene', active: 0, objects: [{ recipe }, { recipe, position: [8, 0, 0] }] }
  const solid = await proposeStudioSolid({ scene, mesh: GFEMScene.build(scene) }, { operation: 'union', base: 0 })
  out.solid = GFEMGeometry.build(solid.scene.objects[0].recipe).report.components
  const { corners, groups } = prepareGeometryView(GFEMGeometry.build(studioDemo()), true).job
  out.gpu = !!(await GFEMStudioCompute.smooth(corners, groups, () => true))
  const canvas = document.createElement('canvas')
  canvas.width = 160; canvas.height = 90
  const ctx = canvas.getContext('2d')
  const movie = await GFEMMovie.encode({ canvas, frames: 6, fps: 12, format: 'webm',
    draw(i) { ctx.fillStyle = i % 2 ? 'red' : 'blue'; ctx.fillRect(0, 0, 160, 90) } })
  const video = document.createElement('video')
  await new Promise((resolve, reject) => {
    video.onloadedmetadata = resolve
    video.onerror = () => reject(Error('Movie playback failed'))
    video.src = URL.createObjectURL(movie)
  })
  out.movie = video.videoWidth
  out.fetched = (await (await fetch(video.src)).blob()).size === movie.size &&
    await (await fetch('data:text/plain,ok')).text() === 'ok'
  await document.fonts.ready
  out.remesh = typeof GFEMRemesh.planGeometryEdit + ' ' + typeof GFEMSurfaceRemesh.build
  return out
}

async function run() {
  const index = fs.readFileSync(join(site, 'index.html'), 'utf8')
  const offline = fs.readFileSync(join(site, 'GFEM.html'), 'utf8')
  assert(index.length < offline.length / 2, 'Hosted page should be much smaller than the offline file')
  assert(!/<script src=|assets\/[0-9a-f]{12}-/.test(offline), 'Offline file must stay self-contained')
  assert(!index.includes('/9j/4AAQ') && !index.includes('Iz9SQURJQU5DRQ'), 'Media assets are still inline')

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + '/GFEM/'
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const errors = []
    async function open(url) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', acceptDownloads: true })
      page.setDefaultTimeout(30000)
      page.on('pageerror', e => errors.push(e.message))
      await page.addInitScript(observe)
      await page.goto(url)
      return page
    }
    const check = result => {
      assert.deepEqual({ ...result, gpu: true }, { wasm: true, worker: 'function', solid: 1, gpu: true,
        movie: 160, fetched: true, remesh: 'function function' })
      if (process.env.REQUIRE_WEBGPU) assert(result.gpu, 'WebGPU unavailable')
    }

    const page = await open(base)
    const policy = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')
    assert.match(policy, /connect-src 'self' blob: data: ws:\/\/127\.0\.0\.1:\*(;|$)/)
    assert.equal(await page.getAttribute('#about a[download]', 'href'), 'GFEM.html')
    assert.equal(count('-data.js'), 1)
    assert.deepEqual(await page.evaluate(() => [gfemParts.Lug.name, denseLug.name, gfemRotor.name,
      localMeshes.filter(Boolean).length, materialRecords.length > 100, materialCredits.length > 100]),
      ['Lifting lug', 'Lifting lug', 'Six-spoke rotor', 7, true, true])

    await page.evaluate(() => openGFEMShader('film'))
    await page.waitForFunction(() => document.querySelector('#msClock').textContent.includes(' s'))
    for (const lazy of ['.jpg', '.hdr', '-solid-worker.js']) assert.equal(count(lazy), 0, lazy + ' loaded early')

    await page.click('#mediaStudio [data-tab=Shader]')
    await page.click('#msRock')
    await page.locator('#msMaps').filter({ hasText: 'Rock Boulder Dry' }).waitFor()
    assert.equal(count('.jpg'), 2)

    // A failed fetch reports an error and the next attempt retries.
    await page.click('#mediaStudio [data-tab=Look]')
    await page.selectOption('#msSize', '540')
    failEnv = true
    await page.check('#msEnv')
    await page.locator('#msStatus.error').filter({ hasText: 'environment map' }).waitFor()
    failEnv = false
    // Exporting immediately must wait for the map.
    const [still] = await Promise.all([page.waitForEvent('download'), page.click('#msSave')])
    assert.match(still.suggestedFilename(), /\.png$/)
    assert.equal(await page.evaluate(() => gfemEnvBytes.length), fs.statSync(join(root, 'web/assets/hall.hdr')).size)
    await page.locator('#msStatus').filter({ hasText: 'Exported PNG' }).waitFor()

    const hosted = await page.evaluate(capabilities)
    check(hosted)
    assert.equal(count('-solid-worker.js'), 1)
    assert.deepEqual(await page.evaluate(() => violations), [])
    const blocked = await page.evaluate(async () => {
      await fetch('https://example.invalid/').catch(() => {})
      await new Promise(r => setTimeout(r, 100))
      return violations
    })
    assert(blocked.some(v => v.startsWith('connect-src')), 'External fetch was not blocked')
    await page.close()

    // The geometry viewport also loads the map on demand and repaints.
    const view = await open(base)
    const frames = await view.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px'
      document.body.append(canvas)
      const v = createGeometryView(canvas)
      let paints = 0
      canvas.addEventListener('geometry-camera', () => paints++)
      v.set(GFEMGeometry.build(GFEMGeometryExamples.sphere))
      v.mode('rendered')
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      await loadGFEMEnv()
      const before = paints
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      const error = canvas.getContext('webgl2').getError()
      v.dispose()
      return { repainted: paints > before, error }
    })
    assert.deepEqual(frames, { repainted: true, error: 0 })
    assert.deepEqual(await view.evaluate(() => violations), [])
    await view.close()

    // The companion serves the self-contained build with a pairing fragment.
    const key = 'ab'.repeat(32)
    const local = await open(base + 'GFEM.html')
    const state = await local.evaluate(key => new Promise(resolve => {
      history.replaceState(null, '', '#assistant=' + key)
      GFEMAgentConnection.create({ onState: s => { if (s !== 'connecting') resolve(s) }, onEvent() {}, onCall() {} }).connect()
    }), key)
    assert.equal(state, 'connected')
    assert.deepEqual(paired, { url: '/agent/ws', key })
    check(await local.evaluate(capabilities))
    assert.deepEqual(await local.evaluate(() => violations), [])
    assert.deepEqual(errors, [])
    console.log('Hosted assets, security policy, workers, WebAssembly, media export and assistant link passed (WebGPU ' +
      (hosted.gpu ? 'active' : 'unavailable') + ').')
  } finally {
    await browser.close()
    for (const socket of sockets) socket.destroy()
    server.closeAllConnections()
    server.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
