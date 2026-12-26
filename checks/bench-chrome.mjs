import { chromium } from 'playwright'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1210 } })
  console.log(b.version())
  p.on('pageerror', (e) => console.log(e.message))
  await p.goto('http://127.0.0.1:54521/', { waitUntil: 'networkidle' })
  await p.waitForFunction(
    () =>
      document.body.dataset.done === 'yes' || document.querySelector('h2').textContent.includes('中斷'),
    null,
    { timeout: 295000 }
  )
  console.log(await p.textContent('h2'))
} finally {
  await b.close()
}
