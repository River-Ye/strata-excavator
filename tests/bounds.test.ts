import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site } from '../src/sim'
const hold = (s: Site, k: string, n: number) => {
  for (let j = 0; j < n; j++) s.step(new Set(k.split(' ')))
}
test('大臂到達最高點時，不會自行翻斗', () => {
  const s = new Site(2)
  hold(s, 'manual KeyI', 60)
  const { k, b, s: stick } = s.m
  hold(s, 'manual KeyI', 120)
  assert.deepEqual([s.m.b, s.m.s, s.m.k], [b, stick, k])
})
test('手動切簡易後，關節不會突然跳動', () => {
  const s = new Site(2)
  hold(s, 'manual KeyI', 45)
  hold(s, 'manual KeyU', 100)
  hold(s, 'manual KeyJ', 135)
  const tip = s.tip
  hold(s, 'ArrowRight', 1)
  assert.ok(Math.abs(s.tip.x - tip.x) < 0.4)
})
test('卸土後仍能抬起機臂，避免被貨斗卡住', () => {
  const s = new Site(1)
  hold(s, 'Space', 192)
  hold(s, 'KeyQ', 52)
  hold(s, 'ArrowRight', 10)
  hold(s, 'KeyF', 58)
  hold(s, 'ArrowDown', 29)
  hold(s, '', 155)
  hold(s, 'ArrowUp', 60)
  assert.ok(s.tip.y > 2.9)
})
