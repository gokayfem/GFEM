'use strict'
// Hosted capture only. Seek the real workbench timeline instead of timing a
// software renderer in real time. Each image corresponds to one known phase.
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted')
  throw Error('Use the hosted shader preview workflow.')

const { chromium } = require('playwright')
const { mkdirSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

// Rotate the camera with the ordinary orbit control. The solution, load,
// stress scale and deformation magnification stay fixed for the whole loop.
async function orbitStress(page, out, sample) {
  await page.locator('#pjstatus').filter({hasText: 'Computed'}).waitFor()
  assert.equal(await page.locator('#pjfield').inputValue(), 'vm')
  await page.evaluate(() => document.fonts.ready)
  const box = await page.locator('#pjink').boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, -72)
  await page.mouse.down()
  const count = 150
  for (const i of sample ? [0, 38, 74] : Array.from({length: count}, (_, n) => n)) {
    const t = 2 * Math.PI * i / count + 0.9
    await page.mouse.move(x - 66 + 75 * Math.sin(t), y - 20 + 21 * Math.cos(t))
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    await page.screenshot({path: resolve(out, 'ui-' + String(i).padStart(3, '0') + '.png'), scale: 'device'})
    if (i % 30 === 0) console.log('stress', i)
  }
  await page.mouse.up()
  assert.equal(await page.locator('#pjfield').inputValue(), 'vm')
}

async function record(id, sample) {
  assert(['enamel', 'film', 'stress'].includes(id))
  const out = resolve(process.env.RUNNER_TEMP, id)
  mkdirSync(out, { recursive: true })
  const url = pathToFileURL(resolve(__dirname, '../../dist/GFEM.html'))
  url.hash = id === 'stress' ? 'stress' : id === 'film' ? 'film' : 'media'
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({
      viewport: { width: 1240, height: 720 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce'
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(60000)
    await page.goto(url.href)
    if (id === 'stress') {
      await orbitStress(page, out, sample)
      assert.deepEqual(errors, [])
      return
    }
    await page.locator('#msPreview').waitFor()
    await page.waitForFunction(() => document.querySelector('#msClock')?.textContent.includes(' s'))
    assert.equal(await page.locator('#msEffect').inputValue(), id === 'film' ? 'Matte blue' : 'Shaded')
    const period = Number(await page.locator('#msSeconds').inputValue())
    assert.equal(period, 6)
    await page.locator('#msDetail').selectOption('Fine')
    const count = 150
    for (const i of sample ? [0, 68] : Array.from({length: count}, (_, n) => n)) {
      // Start near full load. The phase wraps without repeating an endpoint.
      const seek = Math.round(((i + 60) % count) * 10000 / count)
      await page.evaluate(value => {
        const bar = document.querySelector('#msSeek')
        bar.value = value
        bar.dispatchEvent(new Event('input'))
      }, seek)
      const clock = (seek / 10000 * period).toFixed(2) + ' s'
      await page.waitForFunction(clock => document.querySelector('#msClock').textContent === clock, clock)
      const frame = String(i).padStart(3, '0')
      const png = await page.locator('#msPreview').evaluate(c => c.toDataURL('image/png').split(',')[1])
      assert(png.length > 12000, 'Missing scene')
      writeFileSync(resolve(out, 'scene-' + frame + '.png'), Buffer.from(png, 'base64'))
      await page.screenshot({ path: resolve(out, 'ui-' + frame + '.png'), scale: 'device' })
      if (i % 30 === 0) console.log(id, i, clock)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
record(process.argv[2], process.argv.includes('--sample')).catch(e => { console.error(e); process.exitCode = 1 })
