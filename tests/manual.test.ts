import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site, CAP, TRUCK } from '../src/sim'

test('擬真操控：分別操作關節挖滿一斗，抬升迴轉、卸入車斗，全程土量守恆', () => {
  const site = new Site(1)
  const terrain = () => site.h.reduce((sum, height) => sum + height, 0) * 0.25 ** 2
  const initial = terrain()

  function hold(frames: number, code?: 'KeyK' | 'KeyU' | 'KeyI' | 'KeyL' | 'KeyQ' | 'KeyO') {
    const keys = new Set(['manual'])
    if (code) keys.add(code)
    for (let i = 0; i < frames; i++) {
      site.step(keys)
      assert.equal(site.assist, '')
      assert.equal(site.blocked, false)
    }
    const falling = site.drops.reduce((sum, drop) => sum + drop.v, 0)
    const total = terrain() + site.m.load + site.m.truck + falling
    assert.ok(Math.abs(total - initial) < 0.0001, '土方體積改變 ' + (total - initial) + ' m³')
  }

  hold(34, 'KeyK') // 降大臂入土
  hold(44, 'KeyU') // 收斗
  assert.ok(Math.abs(site.m.load - CAP) < 0.0001)
  const cutHeight = site.tip.y
  hold(42, 'KeyI') // 抬大臂
  hold(25, 'KeyL') // 伸小臂，越過車斗側板
  assert.ok(site.tip.y > cutHeight && site.tip.y > 2.84)
  hold(55, 'KeyQ') // 向左迴轉約 54°
  assert.ok(Math.abs(site.m.load - CAP) < 0.0001)
  assert.equal(site.m.truck, 0)

  hold(65, 'KeyO') // 翻斗，部分土尚在空中
  assert.ok(site.drops.length > 0 && site.m.truck > 0 && site.m.truck < CAP)
  hold(90) // 鬆開按鍵，等待落土
  assert.equal(site.drops.length, 0)
  assert.equal(site.m.load, 0)
  assert.ok(Math.abs(site.m.truck - CAP) < 0.0001)
  assert.ok(Math.abs(site.progress - CAP / TRUCK) < 0.0001)
  assert.equal(site.m.done, false)
})
