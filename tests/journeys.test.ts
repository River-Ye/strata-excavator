import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site, TRUCK, DT } from '../src/sim'

// Drive exclusively through the same pressed-key sets as the simple controls.
// No teleporting, filling a bucket by hand or reshaping cells in a fixture.
function driver(mission: number) {
  const site = new Site(mission)
  assert.equal(site.m.done, false)

  function hold(frames: number, ...codes: string[]) {
    const keys = new Set(codes)
    for (let i = 0; i < frames; i++) site.step(keys)
  }

  function swing(angle: number) {
    const frames = Math.round((angle - site.m.swing) / (1.02 * DT))
    hold(Math.abs(frames), frames > 0 ? 'KeyQ' : 'KeyE')
    assert.ok(Math.abs(angle - site.m.swing) < 0.01, 'turntable did not reach the requested bearing')
  }

  function reach(radius: number) {
    const frames = Math.round((radius - site.pin.r) / 0.055)
    hold(Math.abs(frames), frames > 0 ? 'ArrowRight' : 'ArrowLeft')
  }

  function cycle() {
    hold(1, 'Space')
    for (let i = 0; i < 180 && site.assist; i++) hold(1, 'Space')
    assert.equal(site.assist, '', 'scoop or dump stalled')
    hold(1) // release before the next command
  }

  function excavate(angle: number, radius?: number) {
    swing(angle)
    if (radius !== undefined) reach(radius)
    cycle()
    assert.ok(site.m.load > 0.005, 'bucket returned empty')
  }

  function dump(angle: number, radius?: number) {
    swing(angle)
    if (radius !== undefined) reach(radius)
    cycle()
    hold(45)
    assert.ok(site.m.load < 0.0001)
    assert.equal(site.drops.length, 0, 'soil still in flight')
  }

  function finish() {
    hold(Math.round(2 / DT))
    assert.equal(site.progress, 1)
    assert.equal(site.m.done, true)
    if (mission === 1) return
    const errors = site.cells.map((i) => Math.abs(site.h[i] - site.target))
    assert.ok(errors.filter((d) => d <= site.tolerance).length >= 0.95 * errors.length)
    assert.ok(Math.max(...errors) <= 2 * site.tolerance)
  }

  return { site, hold, excavate, dump, finish }
}

test('裝車：交替採挖土堆不同位置，迴轉到車斗上方卸料', () => {
  const { site, excavate, dump, finish } = driver(1)
  for (const angle of [-0.14, 0, 0.14, -0.14, 0]) {
    if (site.m.truck >= TRUCK) break
    const before = site.m.truck
    excavate(angle)
    dump(0.91)
    assert.ok(site.m.truck > before)
  }
  assert.equal(site.m.truck, TRUCK)
  finish()
})

test('基坑：分三個角度挖至指定深度，餘土卸至區外', () => {
  const { excavate, dump, finish } = driver(2)
  for (const radius of [6.85, 6.85, 6.07]) {
    for (const angle of [-0.16, 0, 0.16]) {
      excavate(angle, radius)
      dump(-1.3)
    }
  }
  finish()
})

test('整平：取高處的土，倒車回填低窪區，回到起點修整表面', () => {
  const { hold, excavate, dump, finish } = driver(3)
  excavate(-0.16, 6.68)
  hold(19, 'KeyS') // about 60 cm back so the dump lands in the depression
  dump(0.16, 4.8)
  hold(19, 'KeyW')
  for (const angle of [-0.136, 0, 0.136]) {
    excavate(angle, 6.68)
    dump(-1.3)
  }
  finish()
})
