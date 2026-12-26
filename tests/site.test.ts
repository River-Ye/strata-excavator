import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const site = 'https://strata.riverye.com/'
const html = readFileSync('index.html', 'utf8')

test('搜尋、分享與結構化資料使用同一個 HTTPS 網址', () => {
  assert.ok(html.includes(`rel="canonical" href="${site}"`))
  assert.ok(html.includes(`property="og:url" content="${site}"`))
  assert.match(html, /<meta\s+name="description"\s+content="[^"]*挖土機/)
  assert.match(html, /<h1[^>]*>[^<]*挖土機/)
  assert.ok(html.includes('viewport-fit=cover'))
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(match)
  const game = JSON.parse(match[1])
  assert.equal(game['@type'], 'VideoGame')
  assert.equal(game.url, site)
  assert.equal(new URL(game.image).origin, new URL(site).origin)
  assert.ok(existsSync('public' + new URL(game.image).pathname))
  assert.ok(html.includes(`property="og:image" content="${game.image}"`))
})

test('爬蟲可以讀取遊戲首頁與 Sitemap', () => {
  const robots = readFileSync('public/robots.txt', 'utf8')
  assert.ok(robots.includes('Sitemap: ' + site + 'sitemap.xml'))
  assert.doesNotMatch(robots, /^Disallow:\s*\//im)
  const map = readFileSync('public/sitemap.xml', 'utf8')
  assert.ok(map.includes('<loc>' + site + '</loc>'))
  assert.doesNotMatch(map, /localhost|github\.io/)
})
