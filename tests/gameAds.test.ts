import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GameAds, canServe, initGameAds, nextMission, type Placement } from '../src/gameAds'

test('只有已獲核准的正式站首頁頂層頁面能載入遊戲廣告', () => {
  const origin = 'https://strata.riverye.com'
  assert.equal(canServe(true, new URL(origin), true), true)
  assert.equal(canServe(false, new URL(origin), true), false)
  assert.equal(canServe(true, new URL(origin), false), false)
  for (const address of [
    origin + '/guide.html',
    origin + '/?source=game',
    origin + '/#panel',
    origin + '/index.html',
    origin + '.example.com',
    'http://strata.riverye.com',
    'http://localhost:8080',
  ]) {
    assert.equal(canServe(true, new URL(address), true), false)
  }
})

test('完工後的下一個任務略過自由工地和已完成任務，全部完成後不再提示轉場', () => {
  assert.equal(nextMission(1, [false, true, false, false]), 2)
  assert.equal(nextMission(1, [false, true, true, false]), 3)
  assert.equal(nextMission(3, [false, false, true, true]), 1)
  assert.equal(nextMission(2, [false, true, true, true]), undefined)
  assert.equal(nextMission(0, [false, false, false, false]), undefined)
  assert.equal(nextMission(2, [false, false, false, false]), undefined)
})

function exercise() {
  const changes: string[] = []
  const requests: Placement[] = []
  const ads = new GameAds(
    (o) => requests.push(o),
    () => {
      changes.push('lock')
      return () => {}
    }
  )
  const pause = () => ads.place('pause', () => changes.push('pause'))
  const next = () => ads.place('next', () => changes.push('next'))
  return { ads, changes, requests, pause, next }
}

test('未就緒、首次未滿 45 秒不補播，暫停與完工共用 180 秒實玩間隔', () => {
  const { ads, changes, requests, pause, next } = exercise()
  ads.play(44)
  pause()
  ads.ready()
  pause()
  assert.deepEqual(changes, ['pause', 'pause'])
  ads.play(1)
  pause()
  const first = requests[0]
  assert.equal(first.type, 'pause')
  first.beforeAd()
  ads.play(600)
  next()
  assert.deepEqual(changes, ['pause', 'pause', 'lock'])
  first.afterAd()
  first.adBreakDone()
  assert.deepEqual(changes, ['pause', 'pause', 'lock', 'pause'])
  ads.play(179)
  next()
  assert.equal(requests.length, 1)
  ads.play(1)
  next()
  const second = requests[1]
  assert.equal(second.type, 'next')
  first.adBreakDone()
  assert.equal(changes.at(-1), 'lock')
  second.beforeAd()
  second.adBreakDone()
  assert.equal(changes.at(-1), 'next')
  assert.equal(requests.length, 2)
})

test('沒有廣告時立即返回，故障逾時及重複回呼不會再次切換工地', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { ads, changes, requests, pause, next } = exercise()
  ads.ready()
  ads.play(45)
  pause()
  requests[0].adBreakDone()
  assert.deepEqual(changes, ['lock', 'pause'])
  pause()
  assert.equal(requests.length, 1)
  ads.play(45)
  next()
  t.mock.timers.tick(1500)
  requests[1].adBreakDone()
  assert.deepEqual(changes, ['lock', 'pause', 'pause', 'lock', 'next'])
  ads.play(600)
  pause()
  assert.equal(requests.length, 2)
  assert.equal(changes.at(-1), 'pause')
})

test('廣告播放中不會因等待 SDK 的計時器而提前恢復遊戲', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { ads, changes, requests, next } = exercise()
  ads.ready()
  ads.play(50)
  next()
  requests[0].beforeAd()
  t.mock.timers.tick(60000)
  assert.deepEqual(changes, ['lock'])
  requests[0].afterAd()
  assert.deepEqual(changes, ['lock', 'next'])
})

test('第三方程式拋錯時仍完成轉場且不重試', () => {
  const changes: string[] = []
  const ads = new GameAds(
    () => {
      throw Error('unavailable')
    },
    () => {
      changes.push('lock')
      return () => {}
    }
  )
  ads.ready()
  for (let i = 0; i < 2; i++) {
    ads.play(240)
    ads.place('pause', () => changes.push('pause'))
  }
  assert.deepEqual(changes, ['lock', 'pause', 'pause'])
})

test('逾時後若 SDK 仍顯示廣告，保護當前畫面且不再切換任務', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const events: string[] = []
  const commands: Placement[] = []
  const ads = new GameAds(
    (o) => commands.push(o),
    (late) => {
      events.push(late ? 'late-lock' : 'lock')
      return () => events.push('release')
    }
  )
  ads.ready()
  ads.play(45)
  ads.place('next', () => events.push('next'))
  t.mock.timers.tick(1500)
  commands[0].beforeAd()
  commands[0].afterAd()
  commands[0].adBreakDone()
  assert.deepEqual(events, ['lock', 'release', 'next', 'late-lock', 'release'])
})

test('SDK 僅使用已授權的發布商，初始靜音、封鎖、音效切換與故障不會插入展示廣告', (t) => {
  const win = { top: null as unknown, adsbygoogle: [] as Array<{ sound: string; onReady?: () => void }> }
  win.top = win
  const scripts: HTMLScriptElement[] = []
  const doc = {
    createElement: (tag: string) => {
      assert.equal(tag, 'script')
      return { dataset: {} }
    },
    head: { append: (s: HTMLScriptElement) => scripts.push(s) },
  }
  for (const [k, v] of Object.entries({
    document: doc,
    window: win,
    location: new URL('https://strata.riverye.com/'),
  })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { value: v, configurable: true })
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, k, saved)
      else Reflect.deleteProperty(globalThis, k)
    })
  }
  const lock = () => {
    throw Error('unexpected lock')
  }
  assert.equal(initGameAds(false, false, lock), undefined)
  assert.equal(scripts.length, 0)
  const h5 = initGameAds(true, false, lock)!
  assert.equal(scripts.length, 1)
  assert.equal(
    scripts[0].src,
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4799252410303973'
  )
  assert.equal(scripts[0].crossOrigin, 'anonymous')
  assert.equal(scripts[0].dataset.adFrequencyHint, '180s')
  win.adsbygoogle[0].onReady!()
  h5.setSound(false)
  h5.setSound(true)
  assert.deepEqual(
    win.adsbygoogle.map((o) => o.sound),
    ['off', 'on']
  )
  scripts[0].onerror!('blocked')
  let resumed = false
  h5.ads.play(300)
  h5.ads.place('pause', () => {
    resumed = true
  })
  assert.ok(resumed)
  win.adsbygoogle.push = () => {
    throw Error('blocked')
  }
  h5.setSound(false)
  assert.equal(initGameAds(true, true, lock), undefined)
})
