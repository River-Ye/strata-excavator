import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site, N, TX, TZ, TRUCK } from '../src/sim'
import { encode, decode, defaults } from '../src/save'
const world = [0, 1, 2, 3].map((i) => new Site(i))
world[1].m.load = 1.14
world[1].discharge(0.51, 2, 3, 5)
const save = encode(world, 1, defaults())
test('匯入後工地、鏟斗和正在掉落的泥土不變', () => {
  const a = decode(save)
  assert.equal(a.active, 1)
  assert.deepEqual(a.sites[1].h, world[1].h)
  assert.deepEqual(a.sites[1].drops, world[1].drops)
})
test('拒絕無法還原的檔案', () => {
  for (const s of ['', '{}', 'null', save.slice(0, -5), 'a'.repeat(5000000)])
    assert.throws(() => decode(s))
  for (const modify of [
    (j: any) => j.sites[2].h.pop(),
    (j: any) => (j.sites[0].m.load = 42),
    (j: any) => (j.settings.quality = -1),
    (j: any) => (j.sites[1].drops[0].v = -1),
    (j: any) => (j.active = 37),
    (j: any) => (j.version = 0),
  ]) {
    let j = JSON.parse(save)
    modify(j)
    assert.throws(() => decode(JSON.stringify(j)))
  }
})
test('匯入與行走使用相同的砂石車禁區，不接受困在車內或剛好壓線的位置', () => {
  const data = JSON.parse(save)
  const pose = data.sites[3].m
  pose.z = TZ
  for (const x of [TX, TX - 4.7, TX + 7.1]) {
    pose.x = x
    assert.throws(() => decode(JSON.stringify(data)))
  }
  pose.x = TX - 4.701
  const site = decode(JSON.stringify(data)).sites[3]
  site.step(new Set(['KeyW']))
  assert.equal(site.m.x, pose.x)
})
test('挖土中途存檔並放開操作後，邊坡與落土逐步演算結果相同', () => {
  const sites = [0, 1, 2, 3].map((i) => new Site(i)),
    before = sites[0]
  for (let i = 0; i < 20; i++) before.step(new Set(['Space']))
  const after = decode(encode(sites, 0, defaults())).sites[0]
  const idle = new Set<string>()
  const initial = before.h.slice()
  for (let i = 0; i < 100; i++) {
    before.step(idle)
    after.step(idle)
    if (i === 0 || i === 99) {
      assert.equal(
        after.h.findIndex((h, j) => h !== before.h[j]),
        -1
      )
      assert.deepEqual(after.drops, before.drops)
      assert.equal(after.tick, before.tick)
    }
  }
  assert.ok(before.h.some((h, i) => h !== initial[i]))
})
test('讀檔延續完工倒數，舊格式存檔仍可開啟', () => {
  const sites = [0, 1, 2, 3].map((i) => new Site(i)),
    site = sites[1]
  site.m.truck = TRUCK
  for (let i = 0; i < 119; i++) site.step(new Set())
  const text = encode(sites, 1, defaults())
  const after = decode(text).sites[1]
  assert.equal(after.m.done, false)
  after.step(new Set())
  assert.equal(after.m.done, true)
  const old = JSON.parse(text)
  for (const s of old.sites) delete s.simulation
  const restored = decode(JSON.stringify(old))
  assert.deepEqual(restored.sites[1].m, site.m)
  assert.deepEqual(restored.sites[1].h, site.h)
})
test('拒絕損壞的模擬時序及待崩落格點', () => {
  const data = JSON.parse(save)
  for (const simulation of [
    { tick: -1, stable: 0, disturbed: [] },
    { tick: 1, stable: 0.5, disturbed: [] },
    { tick: 0, stable: 0, disturbed: [-1] },
    { tick: 0, stable: 0, disturbed: [N * N] },
    { tick: 0, stable: 0, disturbed: [1, 1] },
    { tick: 0, stable: 0, disturbed: [1.1] },
  ]) {
    data.sites[0].simulation = simulation
    assert.throws(() => decode(JSON.stringify(data)))
  }
})
