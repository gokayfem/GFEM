'use strict'
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { join } = require('node:path')
const assert = require('node:assert/strict')

// Serve the exact Pages build, including independently cached loops, without
// accessing the network. Regression tests can opt into a software renderer.
async function run() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 720 }, reducedMotion: 'reduce' })
    const site = join(__dirname, '../../.site')
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.pathname === '/GFEM/') return route.fulfill({ path: join(site, 'index.html') })
      if (/^\/GFEM\/previews\/[\w-]+\.(webp|png)$/.test(url.pathname))
        return route.fulfill({ path: join(site, 'previews', url.pathname.split('/').pop()), contentType: url.pathname.endsWith('.webp') ? 'image/webp' : 'image/png' })
      if (/^\/GFEM\/assets\/[\w.-]+$/.test(url.pathname))
        return route.fulfill({ path: join(site, 'assets', url.pathname.split('/').pop()) })
      return route.abort()
    })
    const image = suffix => page.waitForFunction(s => {
      const i = document.querySelector('#sgPreview')
      return i && i.currentSrc.endsWith(s) && i.naturalWidth > 500
    }, suffix)
    await page.goto('https://preview.github.io/GFEM/')
    await image('-film-poster.png')
    if (process.env.GFEM_PREVIEW_DIR) {
      await page.screenshot({ path: join(process.env.GFEM_PREVIEW_DIR, 'desktop.png') })
      await page.setViewportSize({width: 390, height: 750})
      await page.screenshot({ path: join(process.env.GFEM_PREVIEW_DIR, 'phone.png') })
      await page.setViewportSize({width: 1240, height: 720})
    }
    await page.click('#sg-enamel')
    await image('-enamel-poster.png')
    await page.click('#sg-film')
    await image('-film-poster.png')
    await page.click('#sgPlay')
    await image('-film.webp')
    if (process.env.GFEM_PREVIEW_DIR) {
      await page.screenshot({ path: join(process.env.GFEM_PREVIEW_DIR, 'animated.png') })
    }
    const original = await page.evaluate(() => localStorage.getItem('gfem-project-v1'))
    for (const [id, effect] of [['film', 'Matte blue'], ['enamel', 'Shaded']]) {
      if (id === 'enamel') {
        await page.click('#examplesOpen')
        await page.click('#sg-enamel')
      }
      await page.click('#sgLive')
      try {
        await page.waitForFunction(expected => {
          const el = id => document.getElementById(id)
          return el('msEffect')?.value === expected && el('msClock')?.textContent.includes(' s') &&
            el('msPreview')?.width > 320 && !el('msPreview').hidden
        }, effect, { timeout: 60000 })
      } catch (e) {
        throw Error('Media launch failed: ' + await page.locator('#msStatus').textContent() + ' ' + errors.join(' / '), {cause:e})
      }
      assert.equal(await page.locator('#msFinish').inputValue(), '5')
      for (const setting of ['Env','Bloom','Floor','Outdoor','Meter','Shadows']) {
        assert.equal(await page.locator('#ms'+setting).isChecked(), false, setting)
      }
      assert.equal(await page.locator('#sgPreview').getAttribute('src'), null)
      assert.equal(await page.evaluate(() => localStorage.getItem('gfem-project-v1')), original)
      await page.click('#gfemBack')
    }
    await page.reload()
    assert.equal(await page.locator('#shaderGallery').isVisible(), false)
    await page.evaluate(() => { location.hash = 'examples/film' })
    await image('-film-poster.png')
    assert.deepEqual(errors, [])
    console.log('Shader recordings, reduced motion, isolated solve and return navigation passed.')
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
