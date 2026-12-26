import test from 'node:test'
import assert from 'node:assert/strict'
import { Site, TX, TZ } from '../src/sim'
import { createSound, snapshot, motion, readLevel } from '../src/sound'

function move(site: Site, ...actions: string[]) {
  const old = snapshot(site)
  site.step(new Set(actions))
  return motion(old, site)
}

test('Silent parts follow effective travel and joint movement, including slow and manual', () => {
  const s = new Site(0)
  assert.deepEqual(move(s), { track: 0, swing: 0, arm: 0, cut: 0, release: 0, land: 0, truck: 0 })
  const slow = move(s, 'KeyW', 'ShiftLeft')
  assert.ok(slow.track > 0 && slow.track < move(s, 'KeyS').track)
  assert.ok(move(s, 'KeyA').track > 0)
  assert.ok(move(s, 'KeyE').swing > 0)
  assert.ok(move(s, 'manual', 'KeyI').arm > 0)
  s.drag(0, -0.1)
  assert.ok(move(s).arm > 0)
  assert.equal(move(s, 'KeyW', 'KeyS').track, 0)
  s.m.swing = Math.PI - 0.0005
  assert.ok(move(s, 'KeyQ', 'ShiftLeft').swing < 0.5)
})

test('A raised arm has no soil sound, digging is tied to captured volume', () => {
  const s = new Site(1)
  assert.equal(move(s, 'KeyR').cut, 0)
  let digging = 0
  for (let i = 0; i < 150; i++) {
    const old = s.m.moved
    const cue = move(s, 'Space')
    assert.equal(cue.cut > 0, s.m.moved > old)
    assert.equal(cue.release, 0)
    if (cue.cut > 0) digging++
  }
  assert.ok(digging > 0)
})

test('Falling soil sounds on release, metal impact only when the truck actually receives it', () => {
  for (const truck of [true, false]) {
    const s = new Site(1)
    s.m.load = 0.6
    s.m.k = -2.7
    const before = snapshot(s)
    s.discharge(0.6, TX, 4, truck ? TZ : 0)
    s.step(new Set())
    const falling = motion(before, s)
    assert.ok(falling.release > 0)
    assert.equal(falling.land, 0)
    assert.equal(falling.truck, 0)
    let hits = 0
    for (let i = 0; i < 75; i++) {
      const cue = move(s)
      if (cue.truck || cue.land) {
        assert.equal(cue.truck > 0, truck)
        assert.equal(cue.land > 0, !truck)
        hits++
      }
    }
    assert.equal(hits, 1)
  }
})

test('Audio preference keeps mute and the previous volume, rejecting malformed data', () => {
  assert.deepEqual(readLevel('{"level":31,"muted":true}'), { level: 31, muted: true })
  for (const v of [
    null,
    'not-json',
    '{}',
    'null',
    '{"level":1000,"muted":true}',
    '{"level":0,"muted":"no"}',
  ])
    assert.deepEqual(readLevel(v), { level: 65, muted: false })
})

test('音訊或本機儲存不可用時仍可遊玩，靜音切換保留音量且不重複報錯', (t) => {
  const warnings: string[] = []
  // A private browser can deny storage access before the first gesture.
  for (const name of ['document', 'localStorage', 'AudioContext']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { hidden: false } })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('denied')
    },
  })
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: undefined })
  const audio = createSound((message) => warnings.push(message))
  assert.equal(audio.level(), 65)
  audio.toggle()
  assert.equal(audio.level(), 0)
  audio.activate()
  assert.deepEqual(warnings, [])
  audio.setLevel(32)
  audio.active(false)
  audio.active(true)
  audio.toggle()
  audio.toggle()
  assert.equal(audio.level(), 32)
  assert.equal(audio.listening, false)
  assert.deepEqual(warnings, ['瀏覽器無法啟動音效，仍可繼續遊玩'])
})
