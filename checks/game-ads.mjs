import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'vite'
import { blank, encode, presets } from '../src/save.ts'
import { TRUCK } from '../src/sim.ts'

const origin = 'https://strata.riverye.com'
const sdk =
  'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4799252410303973'
const outDir = await mkdtemp(join(tmpdir(), 'strata-h5-'))

// Skip the initial 45s of gameplay only in this disposable bundle. Keep the real ad cooldown.
const skipIntervals = {
  name: 'test-game-ads',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/gameAds.ts')) return
    return code.replace('const FIRST_BREAK = 45', 'const FIRST_BREAK = 0')
  },
}

// Exercise the actual adsbygoogle command queue, but never contact Google or display real ads.
function offlineSdk() {
  const mock = (window.mock = { placements: [] })
  function push(command) {
    if (command.onReady) mock.ready = command.onReady
    if (command.sound) mock.sound = command.sound
    if (command.type) {
      mock.placements.push(command.type)
      if (mock.noFill) command.adBreakDone({ breakStatus: 'noAdPreloaded' })
      else {
        command.beforeAd()
        mock.dismiss = () => {
          command.afterAd()
          command.adBreakDone({ breakStatus: 'viewed' })
        }
      }
    }
  }
  const queue = window.adsbygoogle || []
  queue.forEach(push)
  queue.push = push
  window.adsbygoogle = queue
}

async function completeOnPhone(page) {
  // Import a truck with its last load still settling, then let the simulation award the win.
  const { sites, settings } = blank()
  sites[1].m.truck = TRUCK
  sites[1].stable = 110
  Object.assign(settings, presets[0], { quality: 0 })
  await page.waitForFunction(() => !!window.mock?.ready)
  await page.evaluate(() => window.mock.ready())
  await page.locator('#options').tap()
  await page.locator('[data-action="files"]').tap()
  await page.locator('#loadFile').setInputFiles({
    name: 'truck.json',
    mimeType: 'application/json',
    buffer: Buffer.from(encode(sites, 1, settings)),
  })
  await page.locator('[data-action="commit"]').tap()
  await page.getByRole('heading', { name: '施工完成' }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.mock.placements), [])
  await page.locator('[data-action="next"]').tap()
  assert.deepEqual(await page.evaluate(() => window.mock.placements), ['next'])
  assert.equal(await page.locator('#mode').textContent(), '砂石車裝載')
  assert.ok(await page.locator('#touchControls').evaluate((el) => el.inert))
  await page.evaluate(() => window.mock.dismiss())
  assert.equal(await page.locator('#mode').textContent(), '開挖地基')
  assert.equal(await page.locator('#touchControls').evaluate((el) => el.inert), false)
}

async function check(browser, files, mode) {
  const blocked = mode === 'blocked'
  const phone = mode !== 'pause'
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: 'block',
    viewport: phone ? { width: 390, height: 844 } : { width: 1024, height: 640 },
    isMobile: phone,
    hasTouch: phone,
  })
  const requests = []
  const errors = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.slice(1) || 'index.html'
    if (url.origin === origin && files.has(path)) return route.fulfill({ path: join(outDir, path) })
    requests.push(url.href)
    if (!blocked && url.href === sdk)
      return route.fulfill({ contentType: 'application/javascript', body: '(' + offlineSdk + ')()' })
    return route.abort('blockedbyclient')
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(45000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(origin, { waitUntil: 'domcontentloaded' })
    await page.locator('#startup').waitFor({ state: 'hidden' })
    const resume = page.getByRole('button', { name: /繼續遊戲/ })
    // No readiness callback yet. The player should not have to wait for the SDK.
    if (phone) await page.locator('#pause').tap()
    else await page.keyboard.press('p')
    await resume.waitFor()
    assert.deepEqual(requests, [sdk])
    if (phone) {
      await resume.tap()
      if (!blocked) await completeOnPhone(page)
      else {
        // Back-to-back switches within one task, before the first write can finish.
        await page.evaluate(() => {
          for (const id of [2, 1]) {
            document.querySelector('#jobs').click()
            document.querySelector('[data-action="site' + id + '"]').click()
          }
        })
        await page.reload()
        await page.locator('#startup').waitFor({ state: 'hidden' })
        assert.equal(await page.locator('#mode').textContent(), '砂石車裝載')
      }
    } else {
      await resume.click()
      await page.waitForFunction(() => !!window.mock?.ready)
      assert.equal(
        await page.locator('script[data-ad-frequency-hint]').getAttribute('data-ad-frequency-hint'),
        '180s'
      )
      await page.evaluate(() => window.mock.ready())
      assert.deepEqual(await page.evaluate(() => window.mock.placements), [])
      await page.keyboard.down('w')
      await page.keyboard.press('p')
      await page.keyboard.up('w')
      await resume.click()
      assert.deepEqual(await page.evaluate(() => window.mock.placements), [])
      await page.locator('#sound').click()
      assert.equal(await page.evaluate(() => window.mock.sound), 'off')
      await page.evaluate(() => {
        window.mock.noFill = true
      })
      await page.keyboard.press('p')
      await resume.click()
      assert.deepEqual(await page.evaluate(() => window.mock.placements), ['pause'])
      await page.evaluate(() => {
        window.mock.noFill = false
      })
      await page.locator('#pause').click()
      await page.waitForFunction(() => !!window.mock.dismiss)
      assert.ok(await page.locator('#game').evaluate((el) => el.inert))
      assert.ok(await page.locator('#panel').isHidden())
      const view = await page.locator('#view').innerText()
      await page.keyboard.press('c')
      await page.keyboard.press('p')
      assert.equal(await page.locator('#view').innerText(), view)
      await page.evaluate(() => window.mock.dismiss())
      await resume.click()
      await page.locator('#sound').click()
      assert.equal(await page.evaluate(() => window.mock.sound), 'on')
      // Repeated pauses after a filled placement must stay ad-free.
      await page.keyboard.press('p')
      await resume.click()
      assert.deepEqual(await page.evaluate(() => window.mock.placements), ['pause', 'pause'])
    }
    assert.ok(await page.locator('#panel').isHidden())
    assert.equal(await page.locator('#game').evaluate((el) => el.inert), false)
    if (phone) await page.locator('#camera').tap()
    else await page.keyboard.press('c')
    assert.equal(await page.locator('#view').textContent(), '駕駛艙')
    assert.deepEqual(requests, blocked ? [sdk, sdk] : [sdk])
    assert.deepEqual(errors, [])
    console.log(
      'PASS H5',
      blocked
        ? 'mobile ad blocker'
        : phone
          ? 'mobile completion and next mission'
          : 'desktop pause, mute, lock, dismiss and no fill'
    )
  } finally {
    await context.close()
  }
}

try {
  await build({
    mode: 'production',
    base: './',
    logLevel: 'error',
    define: { 'import.meta.env.VITE_H5_GAMES_APPROVED': JSON.stringify('true') },
    plugins: [skipIntervals],
    build: { outDir, emptyOutDir: false },
  })
  const files = new Set(await readdir(outDir, { recursive: true }))
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    await check(browser, files, 'pause')
    await check(browser, files, 'blocked')
    await check(browser, files, 'next')
  } finally {
    await browser.close()
  }
} finally {
  await rm(outDir, { recursive: true, force: true })
}
