import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site, CAP, TRUCK, N, zone, grid, TX, TZ, DT, clamp } from '../src/sim'
const approx = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, a + ' expected ' + b)
const tick = (s: Site, n: number, keys = '') => {
  for (let i = 0; i < n; i++) s.step(new Set(keys.split(' ')))
}
const total = (s: Site) =>
  s.h.reduce((a, b) => a + b, 0) / 16 + s.m.load + s.m.truck + s.drops.reduce((a, b) => a + b.v, 0)
test('同一斗土不增不減，車外落土可回收', () => {
  const s = new Site(1),
    vol = total(s)
  tick(s, 270, 'Space')
  assert.ok(s.m.load > CAP * 0.5)
  approx(total(s), vol)
  s.discharge(0.25, TX, 4, TZ)
  s.discharge(0.25, 1, 5, 5)
  tick(s, 240)
  approx(s.m.truck, 0.25)
  approx(total(s), vol)
  assert.ok(s.at(1, 5) > 0)
  assert.equal(s.m.done, false)
})
test('關節限位、履帶與車體邊界', () => {
  const s = new Site(0)
  tick(s, 800, 'KeyI KeyJ KeyU KeyW')
  assert.ok(s.m.b <= 1.36 && s.m.k >= -3.65 && s.m.x <= 14.01)
  tick(s, 300, 'KeyD KeyS KeyE KeyO KeyK KeyL')
  assert.ok(s.m.yaw !== 0 && s.m.swing !== 0)
  assert.ok(s.m.k < 0)
})
test('滿載才通關，溢出回到地面', () => {
  const s = new Site(1)
  s.m.truck = TRUCK - 0.1
  s.m.load = 1
  const v = total(s)
  s.discharge(1, TX, 4, TZ)
  tick(s, 310)
  approx(s.m.truck, TRUCK)
  approx(total(s), v)
  assert.equal(s.m.done, true)
})
for (const id of [2, 3])
  test('深度與整平，單點深洞無法完工 ' + id, () => {
    const s = new Site(id)
    tick(s, 130)
    assert.ok(!s.m.done)
    const cells = s.cells
    s.h[cells[0]] = -2
    tick(s, 150)
    assert.ok(!s.m.done)
    s.h.fill(s.target)
    s.h[cells[0]] = s.target - 0.5
    tick(s, 150)
    assert.ok(!s.m.done)
    s.h.fill(s.target)
    tick(s, 150)
    assert.ok(s.m.done)
  })
