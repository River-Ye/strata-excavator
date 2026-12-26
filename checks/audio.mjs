import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.GAME || 'http://127.0.0.1:54521/strata/'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url() + ' ' + r.status())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(base).origin || ['blob:', 'data:'].includes(url.protocol))
      return route.continue()
    errors.push('External request: ' + url.href)
    return route.abort()
  })

  // Meter the final mix before a silent output. No access to the game's internals is needed.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    const meters = new Map()
    AudioNode.prototype.connect = function (target, ...ports) {
      if (!(target instanceof AudioDestinationNode)) return connect.call(this, target, ...ports)
      if (!meters.has(target)) {
        const meter = target.context.createAnalyser()
        meter.fftSize = 4096
        const mute = target.context.createGain()
        mute.gain.value = 0
        meter.connect(mute)
        connect.call(mute, target)
        meters.set(target, meter)
      }
      connect.call(this, meters.get(target), ...ports)
      return target
    }
    const samples = new Float32Array(4096)
    window.readRms = () => {
      let energy = 0
      for (const meter of meters.values()) {
        if (meter.context.state !== 'running') continue
        meter.getFloatTimeDomainData(samples)
        for (const v of samples) energy += v * v
      }
      return Math.sqrt(energy / samples.length)
    }
  })

  const click = (selector) => page.locator(selector).click()
  const press = (key) => page.keyboard.press(key)
  const open = async () => {
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.locator('#startup').waitFor({ state: 'hidden' })
  }
  const measure = async (name, ms = 550) => {
    const levels = await page.evaluate(async (ms) => {
      const readings = []
      const start = performance.now()
      do {
        readings.push(window.readRms())
        await new Promise((resolve) => setTimeout(resolve, 45))
      } while (performance.now() - start < ms)
      return readings
    }, ms)
    const mean = levels.reduce((sum, v) => sum + v, 0) / levels.length
    const max = Math.max(...levels)
    console.log(name, 'mean RMS', mean.toFixed(6), 'max RMS', max.toFixed(6))
    return { mean, max }
  }
  const silent = async (name) => {
    await page.waitForTimeout(650) // Allow the fade and the analyser window to clear.
    assert.ok((await measure(name)).max < 0.0001, name + ' should be silent')
  }
  const audible = async (name) => {
    await page.waitForFunction(() => window.readRms() > 0.001)
    await page.waitForTimeout(500)
    const level = await measure(name)
    assert.ok(level.mean > 0.001, name + ' should be audible')
    return level.mean
  }

  await open()
  await silent('before interaction')
  await page.keyboard.down('w')
  const travel = await audible('travel')
  await page.keyboard.up('w')
  await page.waitForTimeout(1000)
  const idle = await audible('idle')
  assert.ok(travel > idle * 1.1, 'Travel should increase the engine and track mix')

  await click('#jobs')
  await click('[data-action="site1"]')
  await page.keyboard.down('Space')
  const dig = await measure('digging', 2400)
  await page.keyboard.up('Space')
  assert.ok(Number(await page.textContent('#amount')) > 0, 'The bucket should contain soil')
  assert.ok(dig.max > idle * 1.1, 'Digging should add to the idle mix')
  await press('Escape')
  await silent('pause')
  await press('Escape')
  await audible('resume')

  await press('b')
  await silent('keyboard mute')
  await press('b')
  await audible('keyboard restore')
  await click('#sound')
  await silent('mute')
  await open()
  await page.keyboard.down('w')
  await silent('saved mute')
  await page.keyboard.up('w')
  await page.waitForTimeout(1000)
  await click('#sound')
  const normal = await audible('unmute')
  await click('#options')
  const volume = page.locator('#volume')
  const low = Math.max(1, Math.floor(Number(await volume.inputValue()) / 3))
  await volume.fill(String(low))
  await press('Escape')
  const reduced = await audible('lower volume')
  assert.ok(reduced < normal * 0.7, 'The slider should reduce the actual mix level')
  await open()
  await click('#options')
  assert.equal(await volume.inputValue(), String(low))
  await press('Escape')
  assert.ok((await audible('saved volume')) < normal * 0.7)
  await click('#options')
  await volume.fill('0')
  await press('Escape')
  await silent('slider at zero')
  await click('#sound')
  assert.ok((await audible('restore nonzero level')) < normal * 0.7)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await silent('focus lost')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await audible('focus regained')
  assert.deepEqual(errors, [])
  console.log('PASS audio startup, travel, digging, pause, mute, volume and reload')
} finally {
  await browser.close()
}
