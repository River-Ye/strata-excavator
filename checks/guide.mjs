import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { chromium } from 'playwright'

const production = 'https://strata.riverye.com'
const publisher = 'ca-pub-4799252410303973'
const script = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + publisher
const files = new Set(readdirSync('dist', { recursive: true }))
const browser = await chromium.launch()

async function check({
  origin = production,
  file = 'guide.html',
  mobile = false,
  blocked = false,
  embedded = false,
}) {
  const guide = file === 'guide.html'
  const ads = guide && origin === production && !embedded
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: 'block',
    viewport: mobile ? { width: 360, height: 780 } : { width: 1280, height: 800 },
    isMobile: mobile,
    hasTouch: mobile,
  })
  const requests = []
  const errors = []
  // Never send impressions. Serve the compiled pages from disk and stub or block the entire ad SDK.
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.slice(1)
    if (url.origin === origin && files.has(path)) return route.fulfill({ path: 'dist/' + path })
    requests.push(url.href)
    if (url.href === script && !blocked)
      return route.fulfill({ contentType: 'application/javascript', body: '/* offline stub */' })
    return route.abort('blockedbyclient')
  })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(5000)
    tab.on('pageerror', (error) => errors.push(error.message))
    const url = origin + '/' + file
    if (embedded) await tab.setContent(`<iframe width="700" src="${url}"></iframe>`)
    else await tab.goto(url)
    const page = embedded ? tab.frame({ url }) : tab.mainFrame()
    assert.ok(page)
    if (guide) assert.equal(await page.locator('#display').isVisible(), ads && !blocked)
    if (ads && !blocked) {
      const unit = page.locator('ins.adsbygoogle')
      assert.equal(await unit.getAttribute('data-ad-client'), publisher)
      assert.equal(await unit.getAttribute('data-ad-slot'), '3191495186')
      await unit.evaluate((el) => el.scrollIntoView())
      await page.waitForFunction(() => window.adsbygoogle?.length)
    }
    if (!blocked) assert.equal(await page.evaluate(() => window.adsbygoogle?.length ?? 0), ads ? 1 : 0)
    assert.deepEqual(requests, ads ? [script] : [])
    await page.locator('h1').waitFor()
    await page.locator('a[href="./"]').first().waitFor()
    if (guide) {
      await page.locator('a[href="./privacy.html"]').first().waitFor()
      const body = await page.locator('body').innerText()
      for (const mission of ['砂石車裝載', '開挖地基', '土地整平'])
        assert.ok(body.includes(mission), mission)
    }
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow'
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      page.url(),
      mobile ? 'phone' : 'desktop',
      blocked ? 'ad blocked' : embedded ? 'embedded' : ''
    )
  } finally {
    await context.close()
  }
}

try {
  await check({})
  await check({ mobile: true })
  await check({ mobile: true, blocked: true })
  await check({ embedded: true })
  await check({ origin: 'http://127.0.0.1:8080' })
  await check({ origin: 'https://preview.example.invalid' })
  await check({ file: 'privacy.html', mobile: true })
} finally {
  await browser.close()
}
