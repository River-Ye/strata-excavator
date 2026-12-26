import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = new URL(process.env.GAME || 'http://127.0.0.1:54521/strata/')
const out = process.env.OUT
if (out) await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--mute-audio'],
})
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  })
  const errors = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === base.origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue()
    errors.push('External request blocked')
    return route.abort()
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(new URL(r.url()).pathname + ' ' + r.status())
  })
  page.setDefaultTimeout(10000)
  const cdp = await context.newCDPSession(page)
  const tap = (selector) => page.locator(selector).tap()
  const text = (selector) => page.locator(selector).textContent()
  const shot = async (name) => {
    if (!out) return
    await page.locator('#notice').waitFor({ state: 'hidden' })
    await page.screenshot({ path: join(out, 'touch-' + name + '.png'), animations: 'disabled' })
  }
  const frames = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    )
  const center = async (selector) => {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box, selector + ' must be visible')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  // Chrome's input domain emits trusted pointer events with capture, multiple contacts
  // and system cancellation. No simulated mouse or keyboard input is used.
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id: id + 1 })),
    })
  const hold = async (selector, until, dy = 0, cancel = false) => {
    const point = await center(selector)
    await touch('touchStart', point)
    try {
      if (dy) await touch('touchMove', { ...point, y: point.y + dy })
      await page.waitForFunction(until)
    } finally {
      await touch(cancel ? 'touchCancel' : 'touchEnd')
    }
  }

  const layout = async (width, height, name) => {
    await page.setViewportSize({ width, height })
    await frames()
    const issues = await page.evaluate(() => {
      const controls = [
        '#jobs',
        '#control',
        '#camera',
        '#sound',
        '#options',
        '#pause',
        '#travelStick',
        '#armStick',
        '#touchAssist',
        '#touchLeft',
        '#touchRight',
        '#touchCurl',
        '#touchDump',
        '#touchSlow',
        '#touchReset',
      ]
      const errors = []
      const rects = []
      const panels = ['#mission', '#bucket', '#mapBox', '#taskTip', '#notice']
      for (const selector of [...controls, ...panels]) {
        const el = document.querySelector(selector)
        const r = el?.getBoundingClientRect()
        if (!r || !r.width || !r.height) {
          if (!panels.includes(selector)) errors.push(selector + ' missing')
          continue
        }
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
          errors.push(selector + ' outside viewport')
        if (
          !panels.includes(selector) &&
          !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
          errors.push(selector + ' unreachable')
        for (const [other, b] of rects) {
          const x = Math.min(r.right, b.right) - Math.max(r.left, b.left)
          const y = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top)
          if (x > 2 && y > 2) errors.push(selector + ' overlaps ' + other)
        }
        rects.push([selector, r])
      }
      if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('horizontal overflow')
      return errors
    })
    await shot(name)
    assert.deepEqual(issues, [], name + ' controls: ' + issues.join(', '))
  }

  await page.goto(base.href, { waitUntil: 'networkidle' })
  await page.locator('#startup').waitFor({ state: 'hidden' })
  assert.equal(await text('#mode'), '自由模式')
  assert.ok(await page.locator('#touchControls').isVisible(), 'Show touch controls on phones')
  await layout(390, 844, 'portrait')

  // Compare actual central scene pixels so a browser-level pinch or static overlay cannot pass.
  const scene = async () => {
    await frames()
    const png = await page.screenshot({ clip: { x: 70, y: 260, width: 250, height: 220 } })
    return page.evaluate(async (encoded) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + encoded
      await image.decode()
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0, 40, 32)
      return Array.from(ctx.getImageData(0, 0, 40, 32).data)
    }, png.toString('base64'))
  }
  const delta = (a, b) => a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length
  const initial = await scene()
  const pinch = (radius) => [
    { x: 195 - radius, y: 375 },
    { x: 195 + radius, y: 375 },
  ]
  await touch('touchStart', ...pinch(40))
  for (const radius of [52, 64, 76, 88]) await touch('touchMove', ...pinch(radius))
  await touch('touchEnd')
  const zoomed = await scene()
  assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  assert.ok(delta(initial, zoomed) > 5, 'Pinch zoom should change the 3D view')
  await shot('zoom')
  await tap('#touchReset')
  assert.ok(
    delta(initial, await scene()) < delta(initial, zoomed) / 2,
    'Camera reset should restore the view'
  )

  await touch('touchStart', { x: 145, y: 370 })
  await touch('touchMove', { x: 245, y: 370 })
  await touch('touchEnd')
  assert.ok(delta(initial, await scene()) > 5, 'One finger drag should orbit the camera')
  await tap('#touchReset')

  await hold('#travelStick', () => parseFloat(document.querySelector('#lift').textContent) < 0.15, -48)
  await tap('#options')
  await tap('[data-action="files"]')
  const dl = page.waitForEvent('download')
  await tap('[data-action="export"]')
  const file = await dl
  let data = ''
  const stream = await file.createReadStream()
  stream.setEncoding('utf8')
  for await (const chunk of stream) data += chunk
  assert.ok(JSON.parse(data).sites[0].m.x > 0.05, 'The travel stick should advance the tracks')
  await tap('#panel .close')

  await hold('#touchLeft', () => parseInt(document.querySelector('#swing').textContent) >= 10, 0, true)
  // Ignore the last pending HUD refresh, then observe several more refresh periods.
  await page.waitForTimeout(180)
  const stopped = await text('#swing')
  await page.waitForTimeout(350)
  assert.equal(await text('#swing'), stopped, 'touchcancel must stop rotation')
  await tap('#pause')
  await page.locator('#panel[open]').waitFor()
  assert.match(await text('#panel'), /暫停/)
  await tap('#panel .close')
  await tap('#control')
  assert.match(await text('#controlLabel'), /擬真/)
  assert.ok(await page.locator('#touchAssist').isHidden())
  // A second thumb can slew while the arm is rising, without starting a camera gesture.
  const arm = await center('#armStick')
  const slew = await center('#touchRight')
  await touch('touchStart', arm, slew)
  try {
    await touch('touchMove', { ...arm, y: arm.y - 48 }, slew)
    await page.waitForFunction(
      () =>
        parseFloat(document.querySelector('#lift').textContent) > 1.5 &&
        parseInt(document.querySelector('#swing').textContent) <= 0
    )
  } finally {
    await touch('touchEnd')
  }
  assert.equal(await page.locator('#touchControls .active').count(), 0)
  await shot('manual')
  await tap('#control')
  console.log('PASS portrait, pinch, reset, travel, cancellation, pause and manual arm')

  await tap('#jobs')
  await tap('[data-action="site1"]')
  assert.equal(await text('#mode'), '砂石車裝載')
  await layout(320, 568, 'compact')
  await layout(568, 320, 'compact-landscape')
  await layout(844, 390, 'landscape')
  await hold(
    '#touchAssist',
    () =>
      Number(document.querySelector('#amount').textContent) > 1.1 &&
      parseFloat(document.querySelector('#lift').textContent) > 3.45 &&
      !document.querySelector('#taskTip').textContent
  )
  await tap('#touchSlow')
  assert.equal(await page.getAttribute('#touchSlow', 'aria-pressed'), 'true')
  await hold('#touchLeft', () => parseInt(document.querySelector('#swing').textContent) >= 51)
  await tap('#touchSlow')
  await page.waitForFunction(() => document.querySelector('#taskTip').textContent.includes('已對準車斗'))
  await shot('aligned')
  await hold(
    '#touchAssist',
    () =>
      Number(document.querySelector('#amount').textContent) === 0 &&
      parseInt(document.querySelector('#progress').textContent) > 0
  )
  await page.waitForFunction(() => document.querySelector('#target').textContent.includes('1.20'))
  await shot('unloaded')
  console.log('PASS landscape truck load', await text('#target'))

  await layout(1024, 768, 'tablet')
  await tap('#camera')
  assert.equal(await text('#view'), '駕駛艙')
  await hold('#touchRight', () => parseInt(document.querySelector('#swing').textContent) < 32)
  await shot('tablet-cab')
  assert.deepEqual(errors, [])
  console.log('PASS tablet controls, camera and reverse swing')
} finally {
  await browser.close()
}
