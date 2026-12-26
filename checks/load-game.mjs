// Software WebGL can spend longer compiling the first scene than an entire
// interaction timeout. Wait for the usable HUD on the new document only.
export async function loadGame(page, url) {
  const navigation = { waitUntil: 'commit', timeout: 45000 }
  if (url) await page.goto(url, navigation)
  else await page.reload(navigation)
  await page.locator('body:not(:has(#startup)) #jobs').waitFor({ state: 'visible', timeout: 120000 })
}
