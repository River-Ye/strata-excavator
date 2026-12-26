import { Site, N, CAP, TRUCK, machine, clearOfTruck, type Drop } from './sim'
export const presets = [
  { scale: 65, shadow: 0, reflection: 0, particles: 0 },
  { scale: 85, shadow: 1, reflection: 1, particles: 1 },
  { scale: 100, shadow: 2, reflection: 1, particles: 2 },
  { scale: 140, shadow: 3, reflection: 2, particles: 3 },
]
export const defaults = () => ({ quality: 2, ...presets[2], manual: false, view: 0, hints: true })
export type Settings = ReturnType<typeof defaults>
export const MAX_BYTES = 4500000
export function encode(sites: Site[], active: number, settings: Settings) {
  return JSON.stringify({
    version: 1,
    game: 'STRATA',
    saved: Date.now(),
    active,
    settings,
    sites: sites.map(({ h, m, drops, simulation }) => ({ h: Array.from(h), m, drops, simulation })),
  })
}
function requireValid(condition: boolean) {
  if (!condition) throw Error('存檔內容不完整或版本不符')
}
function num(x: unknown, min: number, max: number, integer = false): number {
  requireValid(
    typeof x === 'number' &&
      Number.isFinite(x) &&
      x >= min &&
      x <= max &&
      (!integer || Number.isInteger(x))
  )
  return x as number
}
function bool(x: unknown) {
  requireValid(typeof x === 'boolean')
  return x as boolean
}
export function decode(text: string) {
  requireValid(text.length <= MAX_BYTES)
  const a = JSON.parse(text)
  requireValid(a?.game === 'STRATA' && a.version === 1 && Array.isArray(a.sites) && a.sites.length === 4)
  const p = a.settings,
    active = num(a.active, 0, 3, true)
  const settings: Settings = {
    quality: num(p.quality, 0, 3, true),
    scale: num(p.scale, 50, 160, true),
    shadow: num(p.shadow, 0, 3, true),
    reflection: num(p.reflection, 0, 2, true),
    particles: num(p.particles, 0, 3, true),
    manual: bool(p.manual),
    view: num(p.view, 0, 2, true),
    hints: bool(p.hints),
  }
  const sites = [0, 1, 2, 3].map((id) => {
    const raw = a.sites[id],
      s = new Site(id),
      m = raw.m
    requireValid(
      Array.isArray(raw.h) &&
        raw.h.length === N * N &&
        Array.isArray(raw.drops) &&
        raw.drops.length <= 360
    )
    const limits: Record<string, [number, number]> = {
      x: [-14, 14],
      z: [-14, 14],
      yaw: [-3.15, 3.15],
      swing: [-3.15, 3.15],
      b: [-0.38, 1.35],
      s: [-2.58, 0.36],
      k: [-3.62, -0.25],
      load: [0, CAP],
      truck: [0, TRUCK],
      moved: [0, 1e9],
      left: [-1e10, 1e10],
      right: [-1e10, 1e10],
    }
    for (const key of Object.keys(machine()))
      if (key !== 'done') s.m[key as keyof Omit<typeof s.m, 'done'>] = num(m[key], ...limits[key])
    requireValid(clearOfTruck(s.m.x, s.m.z))
    s.m.done = bool(m.done)
    for (let i = 0; i < s.h.length; i++) s.h[i] = num(raw.h[i], -6, 40)
    s.drops = raw.drops.map((d: Drop) => ({
      x: num(d.x, -25, 25),
      z: num(d.z, -25, 25),
      y: num(d.y, -12, 60),
      v: num(d.v, 0, CAP),
      vy: num(d.vy, -55, 0),
    }))
    requireValid(s.drops.reduce((a, b) => a + b.v, 0) <= CAP * 2)
    s.evaluate()
    // Original v1 saves carried terrain but no pending simulation work.
    if (raw.simulation !== undefined) {
      const state = raw.simulation
      requireValid(Array.isArray(state?.disturbed) && state.disturbed.length <= N * N)
      const disturbed = state.disturbed.map((i: unknown) => num(i, 0, N * N - 1, true))
      requireValid(new Set(disturbed).size === disturbed.length)
      s.simulation = {
        tick: num(state.tick, 0, 1e12, true),
        stable: num(state.stable, 0, 1e12, true),
        disturbed,
      }
    }
    return s
  })
  return { active, settings, sites, saved: num(a.saved, 0, 8640000000000000, true) }
}
export const blank = () => ({
  sites: [0, 1, 2, 3].map((id) => new Site(id)),
  active: 0,
  settings: defaults(),
  saved: 0,
})
let store: Promise<IDBDatabase> | undefined
export async function database(save?: string): Promise<string | undefined> {
  store ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('Strata-Site', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('profile')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const db = await store
  return new Promise((resolve, reject) => {
    const tx = db.transaction('profile', save == null ? 'readonly' : 'readwrite')
    const storage = tx.objectStore('profile')
    const request = save == null ? storage.get('local') : storage.put(save, 'local')
    tx.oncomplete = () => resolve(save == null ? request.result : undefined)
    tx.onabort = () => reject(tx.error)
    // Submit before a reload can tear down the page waiting for the put event.
    if (save != null) tx.commit?.()
  })
}
