// Play the deployed build through the visible controls. Each operator starts
// with a fresh browser profile and must finish and reload the same mission.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const out = process.env.OUT
const software = process.env.RENDERER === 'software'
const devices = process.argv.length > 2 ? process.argv.slice(2) : ['desktop', 'phone']
for (const name of devices) assert.ok(['desktop', 'phone'].includes(name), 'Unknown device: ' + name)
if (software && process.env.GAME) throw Error('Software rendering is limited to the local build')

async function play(browser, base, mobile) {
  const name = mobile ? 'phone' : 'desktop'
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: mobile,
    hasTouch: mobile,
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(45000)
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(base).origin || ['blob:', 'data:'].includes(url.protocol))
      return route.continue()
    errors.push('External request blocked')
    return route.abort()
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname)
  })
  const touch = mobile && (await context.newCDPSession(page))
  const text = (selector) => page.locator(selector).textContent()
  const click = (selector) => (mobile ? page.locator(selector).tap() : page.locator(selector).click())
  const shot = async (label) => {
    if (out) await page.screenshot({ path: join(out, name + '-' + label + '.png') })
  }

  // Wait for the HUD instead of assuming a frame rate or driving the simulation directly.
  async function hold(key, control, until) {
    if (mobile) {
      const box = await page.locator(control).boundingBox()
      assert.ok(box, control + ' is hidden')
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      })
    } else await page.keyboard.down(key)
    try {
      await until()
    } finally {
      if (mobile) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else await page.keyboard.up(key)
    }
  }

  async function swing(left) {
    if (mobile) await click('#touchSlow')
    else await page.keyboard.down('Shift')
    try {
      await hold(left ? 'q' : 'e', left ? '#touchLeft' : '#touchRight', async () => {
        await page.waitForFunction((left) => {
          const degrees = parseInt(document.querySelector('#swing').textContent)
          return left ? degrees >= 52 : degrees <= 1
        }, left)
      })
    } finally {
      if (mobile) await click('#touchSlow')
      else await page.keyboard.up('Shift')
    }
  }

  try {
    await page.goto(base)
    await page.locator('#startup').waitFor({ state: 'hidden' })
    assert.equal(await text('#mode'), '自由模式')
    assert.equal(await page.locator('#touchControls').isVisible(), mobile)
    if (mobile) await page.setViewportSize({ width: 844, height: 390 })
    await click('#options')
    if (software) await click('[data-action="quality0"]')
    if (mobile) {
      await click('#hints')
      assert.ok(
        await page.locator('#panel').evaluate((panel) => panel.scrollTop > 0),
        'lost scroll position'
      )
      await click('#hints')
    } else {
      await page.locator('#resolution').focus()
      await page.keyboard.press('ArrowLeft')
      assert.ok(await page.locator('#resolution:focus').count(), 'slider lost keyboard focus')
      assert.match(await text('#qualityTitle'), /已自訂/)
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('.presets [aria-pressed="true"]').count(), 1)
    }
    await click('button.primary[data-action="close"]')
    if (mobile) {
      await click('#touchSlow')
      await click('#camera')
      assert.equal(await page.getAttribute('#touchSlow', 'aria-pressed'), 'true')
      await click('#touchSlow')
    } else {
      await hold('q', null, async () => {
        await page.waitForFunction(() => parseInt(document.querySelector('#swing').textContent) >= 5)
        await page.keyboard.press('c')
        const current = parseInt(await text('#swing'))
        await page.waitForFunction(
          (a) => parseInt(document.querySelector('#swing').textContent) > a + 12,
          current,
          { timeout: 8000 }
        )
      })
    }
    assert.equal(await text('#view'), '駕駛艙')
    await click('#camera')
    await click('#camera')
    await click('#jobs')
    await click('[data-action="site1"]')
    assert.equal(await text('#mode'), '砂石車裝載')
    assert.equal(await text('#progress'), '0%')
    for (let i = 1; i <= 7; i++) {
      if (i > 1) await swing(false)
      await hold('Space', '#touchAssist', () =>
        page.waitForFunction(
          () =>
            Number(document.querySelector('#amount').textContent) > 0 &&
            document.querySelector('#taskTip').textContent === ''
        )
      )
      await swing(true)
      await page.getByText('已對準車斗', { exact: true }).waitFor()
      if (i === 1) await shot('aim')
      const before = parseInt(await text('#progress'))
      await hold('Space', '#touchAssist', () =>
        page.waitForFunction(
          (before) =>
            document.querySelector('#amount').textContent === '0.00' &&
            document.querySelector('#touchAssist span').textContent === '按住挖土' &&
            parseInt(document.querySelector('#progress').textContent) > before,
          before
        )
      )
      console.log(name, i, await text('#target'))
      if ((await text('#progress')) === '100%') break
    }
    await page.getByRole('heading', { name: '施工完成' }).waitFor()
    assert.equal(await text('#target'), '裝載量 4.80 / 4.80 m³')
    await shot('complete')
    assert.match(await text('[data-action="next"]'), /開挖地基/)
    if (mobile) {
      await click('[data-action="next"]')
      assert.equal(await text('#mode'), '開挖地基')
      await click('#jobs')
      await click('[data-action="site1"]')
    } else {
      await click('button.primary[data-action="close"]')
    }
    assert.equal(await text('#progress'), '已完成')
    await page.reload()
    await page.locator('#startup').waitFor({ state: 'hidden' })
    assert.equal(await text('#mode'), '砂石車裝載')
    assert.equal(await text('#progress'), '已完成')
    assert.deepEqual(errors, [])
    console.log('PASS', name, 'completed and restored')
  } catch (error) {
    console.error(
      name,
      errors,
      await page
        .locator('body')
        .innerText()
        .catch(() => 'page unavailable')
    )
    await shot('failure').catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

const server = !process.env.GAME && (await preview({ preview: { host: '127.0.0.1', port: 0 } }))
let browser
try {
  const base = process.env.GAME || server.resolvedUrls.local[0]
  browser = await chromium.launch({
    channel: software ? undefined : 'chrome',
    args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu'],
  })
  const results = []
  for (const name of devices) {
    try {
      await play(browser, base, name === 'phone')
    } catch (error) {
      results.push(error)
    }
  }
  if (results.length) throw new AggregateError(results, 'Mission failed')
} finally {
  await browser?.close()
  if (server) await server.close()
}
