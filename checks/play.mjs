import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const base = process.env.GAME || 'http://127.0.0.1:54521/strata/',
  out = process.env.OUT || 'qa'
await mkdir(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const errors = []
try {
  const c = await b.newContext({ viewport: { width: 1600, height: 960 }, acceptDownloads: true })
  await c.route('**/*', (r) => {
    const u = new URL(r.request().url())
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['blob:', 'data:'].includes(u.protocol)) {
      errors.push(u.href)
      return r.abort()
    }
    return r.continue()
  })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url() + r.status())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  p.setDefaultTimeout(8000)
  const click = (s) => p.locator(s).click(),
    press = (k) => p.keyboard.press(k),
    txt = (s) => p.textContent('#' + s)
  const action = (id) => click('[data-action="' + id + '"]')
  const shot = async (name) => {
    await p.waitForTimeout(300)
    await p.screenshot({ path: out + '/' + name + '.png' })
  }
  const hold = async (k, n) => {
    await p.keyboard.down(k)
    await p.waitForTimeout(n)
    await p.keyboard.up(k)
    await p.waitForTimeout(150)
  }
  const open = async () => {
    await p.goto(base, { waitUntil: 'networkidle' })
    await p.waitForSelector('#startup', { state: 'hidden' })
    await p.waitForTimeout(510)
  }
  await open()
  assert.equal(await txt('mode'), '自由模式')
  await shot('desktop')
  await press('Escape')
  await p.locator('#panel[open]').waitFor()
  await shot('paused')
  await press('Escape')
  await click('#help')
  assert.ok((await txt('panel')).includes('第一次挖土'))
  await action('close')
  const lift = await txt('lift')
  await p.mouse.move(560, 350)
  await p.mouse.down()
  await p.mouse.move(550, 264, { steps: 9 })
  await p.mouse.up()
  await p.waitForTimeout(350)
  assert.notEqual(await txt('lift'), lift)
  await p.mouse.down({ button: 'right' })
  await p.mouse.move(490, 310, { steps: 5 })
  await p.mouse.up({ button: 'right' })
  await p.mouse.wheel(0, 100)
  await press('v')
  await press('m')
  assert.equal(await txt('controlLabel'), '擬真操控')
  const x = await txt('lift')
  await hold('k', 350)
  assert.notEqual(x, await txt('lift'))
  await hold('i', 260)
  await hold('w', 430)
  await hold('s', 340)
  await press('m')
  console.log('PASS drag, orbit, zoom, pause, keyboard, travel, manual')
  await click('#jobs')
  await shot('missions')
  await action('site1')
  assert.equal(await txt('mode'), '砂石車裝載')
  await hold('Space', 2400)
  assert.ok(Number(await txt('amount')) > 1)
  const load = await txt('amount')
  for (const [v, n] of [
    ['駕駛艙', 'firstPerson'],
    ['高空俯視', 'overhead'],
    ['第三人稱', 'loaded'],
  ]) {
    await press('c')
    assert.equal(await txt('view'), v)
    await p.waitForTimeout(1050)
    await shot(n)
    assert.equal(await txt('amount'), load)
  }
  await press('m')
  await press('m')
  assert.equal(load, await txt('amount'))
  await hold('q', 890)
  for (let k = 0; k < 7; k++) {
    const n = parseInt(await txt('swing'))
    if (Math.abs(n - 52) <= 3) break
    await p.keyboard.down('Shift')
    await hold(n > 52 ? 'e' : 'q', Math.abs(n - 52) * 59)
    await p.keyboard.up('Shift')
  }
  console.log('swing', await txt('swing'))
  await shot('truck')
  await hold('Space', 2600)
  console.log('truck progress', await txt('target'))
  assert.ok(parseInt(await txt('progress')) > 0)
  const progress = await txt('target')
  await click('#options')
  for (let i of [0, 1, 3, 2]) {
    await action('quality' + i)
    await p.waitForTimeout(140)
  }
  await p.locator('[data-opt="shadow"]').selectOption('1')
  await p.locator('[data-opt="particles"]').selectOption('1')
  await shot('quality')
  await action('files')
  await action('save')
  await p.waitForTimeout(300)
  const evt = p.waitForEvent('download')
  await action('export')
  const f = out + '/travel.json'
  await (await evt).saveAs(f)
  const json = JSON.parse(await readFile(f, 'utf8'))
  assert.ok(json.sites[1].m.truck > 0)
  assert.equal(json.settings.shadow, 1)
  assert.equal(json.active, 1)
  await p.setInputFiles('#loadFile', {
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{not valid'),
  })
  await p.waitForFunction(() => document.querySelector('#dialogNote').textContent.includes('無法匯入'))
  await action('close')
  await p.waitForTimeout(350)
  await open()
  assert.equal(await txt('target'), progress)
  console.log('PASS saved, reloaded, malformed input safe')
  await click('#pause')
  await action('reset')
  await action('restart')
  assert.equal(await txt('progress'), '0%')
  await click('#options')
  await action('files')
  await p.setInputFiles('#loadFile', f)
  await action('files')
  await action('close')
  assert.equal(await txt('progress'), '0%')
  await click('#options')
  await action('files')
  await p.setInputFiles('#loadFile', f)
  await action('commit')
  await p.locator('#panel[open]').waitFor({ state: 'hidden' })
  assert.equal(await txt('target'), progress)
  for (let i of [2, 3, 0]) {
    await click('#jobs')
    await action('site' + i)
    await p.waitForTimeout(380)
    if (i) await shot('task' + i)
  }
  assert.equal(await txt('mode'), '自由模式')
  console.log('PASS quality, export/import, cancel, restart, mode switch', errors)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
