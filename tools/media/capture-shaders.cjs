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

async function record(id, sample) {
  assert(['enamel', 'film'].includes(id))
  const out = resolve(process.env.RUNNER_TEMP, id)
  mkdirSync(out, { recursive: true })
  const url = pathToFileURL(resolve(__dirname, '../../dist/GFEM.html'))
  url.hash = id === 'film' ? 'film' : 'media'
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({
      viewport: { width: 1240, height: 720 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce'
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(60000)
    await page.goto(url.href)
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
