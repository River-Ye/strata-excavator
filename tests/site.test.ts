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

test('遊戲首頁與攻略互連，搜尋引擎可從網站地圖找到攻略', () => {
  const guide = readFileSync('public/guide.html', 'utf8')
  const sitemap = readFileSync('public/sitemap.xml', 'utf8')
  assert.match(html, /href="\.\/guide\.html"/)
  assert.ok(guide.includes(`rel="canonical" href="${site}guide.html"`))
  assert.ok(sitemap.includes('<loc>' + site + 'guide.html</loc>'))
  assert.match(guide, /href="\.\/"/)
  for (const topic of ['砂石車裝載', '開挖地基', '土地整平']) assert.ok(guide.includes(topic))
  const article = guide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(article)
  assert.equal(JSON.parse(article[1]).url, site + 'guide.html')
  assert.doesNotMatch(guide, /noindex/i)
})

test('遊戲與隱私頁不內嵌一般展示廣告，攻略專屬版位使用已授權的發布商', () => {
  const guide = readFileSync('public/guide.html', 'utf8')
  const privacy = readFileSync('public/privacy.html', 'utf8')
  const seller = readFileSync('public/ads.txt', 'utf8').trim()
  assert.equal(seller, 'google.com, pub-4799252410303973, DIRECT, f08c47fec0942fa0')
  for (const page of [html, privacy])
    assert.doesNotMatch(page, /adsbygoogle|guide\.js|googlesyndication/)
  assert.match(guide, /href="\.\/privacy\.html"/)
  assert.match(privacy, /policies\.google\.com\/technologies\/partner-sites/)
  assert.equal(guide.match(/data-ad-slot=/g)?.length, 1)
  assert.ok(guide.includes('data-ad-client="ca-' + seller.split(', ')[1] + '"'))
  assert.ok(guide.includes('data-ad-slot="3191495186"'))
})
