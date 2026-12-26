// Angles are world inclinations in the arm's vertical plane. X forward, Y up.
export const DT = 1 / 60,
  N = 193,
  CAP = 1.2,
  TRUCK = 4.8,
  TX = 4.25,
  TZ = -5.1
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const grid = (x: number, z: number) => Math.round((z + 24) * 4) * N + Math.round((x + 24) * 4)
const X = (i: number) => ((i % N) - 96) * 0.25,
  Z = (i: number) => (Math.floor(i / N) - 96) * 0.25
export const zone = (x: number, z: number) => Math.abs(x - 5.25) <= 1.001 && Math.abs(z) <= 1.251
export const clearOfTruck = (x: number, z: number) =>
  x < TX - 4.7 || x > TX + 7.1 || Math.abs(z - TZ) > 3.72
const bed = (x: number, z: number) => Math.abs(x - TX) < 2.3 && Math.abs(z - TZ) < 1.225
const { sin, cos, atan2, acos, hypot, abs, min, max } = Math
const TOOTH_REACH = 1.25,
  SPILL_WIDTH = 0.49,
  SPILL_START = -2.1,
  DUMP_ANGLE = -0.91
const assistedReach = (r: number) => clamp(r, 4.8, 6.85)
const approach = (a: number, b: number, step: number) => a + clamp(b - a, -step, step)
export const wrap = (a: number) => atan2(sin(a), cos(a))
export type Drop = { x: number; y: number; z: number; v: number; vy: number }
export function machine() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    swing: 0,
    b: 0.88,
    s: -0.83,
    k: -1.95,
    left: 0,
    right: 0,
    load: 0,
    truck: 0,
    done: false,
    moved: 0,
  }
}
export type Machine = ReturnType<typeof machine>
export class Site {
  h = new Float32Array(N * N)
  m = machine()
  drops: Drop[] = []
  cells: number[] = []
  target: number
  tolerance: number
  progress = 0
  stable = 0
  tick = 0
  version = 1
  speed = 0
  blocked = false
  volume = 0
  assist = ''
  armDX = 0
  armDY = 0
  fast = false
  work = 0
  revision = 0
  private autoStep = 0
  private wasSpace = false
  private phase = 0
  private index = 0
  private wobble = 0
  private disturbed = new Set<number>()
  // Settling visits cells in insertion order. The tick also controls spill direction.
  get simulation() {
    return { tick: this.tick, stable: this.stable, disturbed: [...this.disturbed] }
  }
  set simulation(state: { tick: number; stable: number; disturbed: number[] }) {
    this.tick = state.tick
    this.stable = state.stable
    this.disturbed = new Set(state.disturbed)
  }
  constructor(public id: number) {
    this.target = id === 2 ? -0.7 : 0
    this.tolerance = id === 2 ? 0.15 : 0.1
    for (let i = 0; i < N * N; i++) {
      const x = X(i),
        z = Z(i)
      const pile = (a: number, b: number, r: number, h: number) =>
        h * max(0, 1 - ((x - a) ** 2 + (z - b) ** 2) / (r * r)) ** 1.55
      const ripple =
        0.038 * sin(x * 7.2 + z * 4.1) + 0.04 * sin(x * 5.1 - z * 3) + 0.08 * sin(z * 1.9 + x * 3.4)
      let y =
        pile(-7, -7, 4.5, 2.65) +
        pile(-10, -4, 3.5, 1.55) +
        pile(11, 6, 4.8, 2.2) +
        pile(14, 4, 3, 1.55) +
        pile(2, 9, 4.8, 2.9) +
        pile(8, -13, 5, 2)
      if (id < 2) y += pile(5.85, 0, 3.35, 1.52) + pile(7, 1.6, 2.8, 0.84)
      if (id === 3) y += pile(5.75, 0.9, 1.75, 0.65) - pile(4.65, -0.85, 1.35, 0.42)
      this.h[i] = y + ripple * min(1, abs(y) * 3)
      if (zone(x, z)) this.cells.push(i)
    }
    this.evaluate()
  }
  get angle() {
    return this.m.swing + this.m.yaw
  }
  get baseY() {
    const { x, z } = this.m
    return (this.at(x + 0.8, z) + this.at(x - 0.8, z) + this.at(x, z + 0.8) + this.at(x, z - 0.8)) * 0.25
  }
  at(x: number, z: number) {
    return this.h[grid(clamp(x, -24, 24), clamp(z, -24, 24))]
  }
  point(r: number, y: number) {
    return { x: this.m.x + r * cos(this.angle), y, z: this.m.z - r * sin(this.angle) }
  }
  get pin() {
    const { b, s } = this.m
    return { r: 0.45 + 4.5 * cos(b) + 3 * cos(s), y: 1.5 + 4.5 * sin(b) + 3 * sin(s) + this.baseY }
  }
  get tip() {
    const p = this.pin,
      k = this.m.k
    return this.point(p.r + TOOTH_REACH * cos(k), p.y + TOOTH_REACH * sin(k))
  }
  // The pin can be over the truck while the teeth spill outside it. Check the
  // four corners swept by the soil as the bucket tips, including lateral spread.
  aimedAtTruck(manual: boolean) {
    const { r, y } = this.pin
    if (manual && y - TOOTH_REACH < 2.65) return false
    const reach = manual ? r : assistedReach(r)
    const dx = SPILL_WIDTH * sin(this.angle),
      dz = SPILL_WIDTH * cos(this.angle)
    for (const k of [SPILL_START, manual ? -0.25 : DUMP_ANGLE]) {
      const { x, z } = this.point(reach + TOOTH_REACH * cos(k), y)
      if (!bed(x - dx, z - dz) || !bed(x + dx, z + dz)) return false
    }
    return true
  }
  // Closed-form two-link inverse kinematics, clamped before acos.
  private solve(r: number, y: number) {
    const a = r - 0.45,
      b = y - this.baseY - 1.5
    const elbow = acos(clamp((a * a + b * b - 29.25) / 27, -0.985, 0.96))
    const boom = atan2(b, a) + atan2(3 * sin(elbow), 4.5 + 3 * cos(elbow))
    return [clamp(boom, -0.38, 1.35), clamp(boom - elbow, -2.58, 0.36)]
  }
  drag(dx: number, dy: number) {
    this.armDX = clamp(this.armDX + dx, -4.7, 4.7)
    this.armDY = clamp(this.armDY + dy, -4.7, 4.7)
  }
  clear() {
    this.armDX = this.armDY = 0
    this.autoStep = 0
    this.wasSpace = false
    this.assist = ''
  }
  // Space assists one physical scoop or dump. The operator must aim and swing.
  private guide() {
    const m = this.m,
      p = this.pin
    if (!this.wasSpace) {
      this.autoStep = m.load > 0.005 ? 4 : 1
      this.index = assistedReach(p.r)
      this.phase = this.at(this.tip.x, this.tip.z)
      this.wobble = this.id >= 2 ? this.target : -2.85
    }
    const n = this.autoStep
    if (!n) return
    let h = this.phase,
      r = this.index,
      k = -1.94
    if (n === 1) {
      h = max(this.wobble + 0.72, this.phase + 0.43)
      this.assist = '降臂入土'
    }
    if (n === 2) {
      h = max(this.wobble + 0.28, this.phase + 0.06)
      r -= 0.95
      k = -3.14
      this.assist = '收斗取土'
    }
    if (n === 3) {
      h = max(4.15, this.baseY + 3.3)
      r = 6.25
      k = -3.32
      this.assist = '抬臂運土'
    }
    if (n === 4 || n === 5) {
      r = this.index
      h = max(p.y, 3.94, this.baseY + 2.1)
      k = n === 4 ? min(m.k, -2.94) : DUMP_ANGLE
      this.assist = n === 4 ? '抬臂準備' : '翻斗卸土'
    }
    if (n === 6) {
      h = p.y
      r = p.r
      k = -1.95
      this.assist = '收回鏟斗'
    }
    const [b, s] = this.solve(r, h)
    m.b = approach(m.b, b, 0.019)
    m.s = approach(m.s, s, 0.031)
    m.k = approach(m.k, k, 0.043)
    if (abs(m.b - b) + abs(m.s - s) + abs(m.k - k) < 0.006 && (n !== 5 || m.load < 0.0001)) {
      this.autoStep = n === 3 || n === 6 ? 0 : n + 1
      if (!this.autoStep) this.assist = ''
    }
  }
  private wake(i: number) {
    this.disturbed.add(i)
    this.version++
  }
  private settle() {
    const q = this.disturbed
    this.disturbed = new Set()
    for (const i of q) {
      if (i < N + 1 || i >= N * (N - 1) || i % N < 1 || i % N > N - 2) continue
      for (const j of [i + 1, i - 1, i + N, i - N]) {
        const d = this.h[i] - this.h[j]
        if (abs(d) < 0.295) continue
        const flow = (d - Math.sign(d) * 0.285) * 0.235
        this.h[i] -= flow
        this.h[j] += flow
        this.wake(i)
        this.wake(j)
      }
    }
  }
  private spread(x: number, z: number, v: number) {
    const center = grid(clamp(x, -22, 22), clamp(z, -22, 22))
    let sum = 0
    const candidates: number[] = [],
      amounts: number[] = []
    const precision = this.id >= 2 && zone(x, z)
    for (let a = -3; a <= 3; a++)
      for (let b = -3; b <= 3; b++) {
        const i = center + a * N + b,
          d = a * a + b * b
        if (d > 9) continue
        const w = (10 - d) * (precision ? clamp((this.target - this.h[i]) * 16, 0.06, 5) : 1)
        candidates.push(i)
        amounts.push(w)
        sum += w
      }
    candidates.forEach((i, j) => {
      this.h[i] += (v * 16 * amounts[j]) / sum
      this.wake(i)
    })
  }
  discharge(amount: number, x: number, y: number, z: number) {
    const v = min(amount, this.m.load)
    if (v <= 0) return
    this.m.load -= v
    this.drops.push({ x, y, z, v, vy: 0 })
  }
  private fall() {
    this.drops = this.drops.filter((d) => {
      d.vy -= 9.81 * DT
      d.y += d.vy * DT
      if (bed(d.x, d.z) && d.y <= 2.65 && d.y >= 1.2) {
        const add = min(d.v, TRUCK - this.m.truck)
        this.m.truck += add
        d.v -= add
        if (d.v < 1e-9) return false
        d.z = TZ + 1.65
      }
      if (d.y > this.at(d.x, d.z)) return true
      this.spread(d.x, d.z, d.v)
      return false
    })
  }
  private cut(t: { x: number; y: number; z: number }, amount: number) {
    const m = this.m
    if (m.load >= CAP - 1e-7 || amount < 1e-7 || m.k > -1.42 || m.k < -3.5 || bed(t.x, t.z)) return
    const c = cos(this.angle),
      s = sin(this.angle),
      center = grid(t.x, t.z)
    const idx: number[] = [],
      cut: number[] = []
    let v = 0
    for (let u = -4; u <= 4; u++)
      for (let w = -4; w <= 4; w++) {
        const i = center + u * N + w,
          dx = X(i) - t.x,
          dz = Z(i) - t.z
        if (abs(dx * s + dz * c) > 0.7 || abs(dx * c - dz * s) > 0.39) continue
        if (hypot(X(i) - m.x, Z(i) - m.z) < 2.2 || bed(X(i), Z(i))) continue
        let y = max(t.y, -3.3)
        if (this.id >= 2 && zone(X(i), Z(i)) && (this.fast || this.autoStep > 0)) y = max(y, this.target)
        const depth = min(this.h[i] - y, amount * (0.45 + 0.55 * cos(m.k + 2.45)))
        if (depth > 0) {
          idx.push(i)
          cut.push(depth)
          v += depth / 16
        }
      }
    if (v <= 0) return
    const factor = min(1, (CAP - m.load) / v)
    idx.forEach((i, j) => {
      this.h[i] -= cut[j] * factor
      this.wake(i)
    })
    m.load = min(CAP, m.load + v * factor)
    m.moved += v * factor
  }
  private penetration() {
    const t = this.tip,
      p = this.pin,
      m = this.m
    let depth = max(0, min(1.87 - hypot(t.x - m.x, t.z - m.z), this.baseY + 2.9 - t.y))
    for (let j = 0; j <= 5; j++) {
      const v = this.point(p.r + j * 0.25 * cos(m.k), p.y + j * 0.25 * sin(m.k))
      const a = v.x - TX,
        b = abs(v.z - TZ)
      if (a > 2.3 && a < 5.2 && b < 1.75) depth = max(depth, 3.63 - v.y)
      if (abs(a) < 2.86 && b < 1.84)
        depth = max(depth, (abs(a) > 1.85 || b > 0.6 ? 2.84 : 1.48 + this.m.truck / TRUCK) - v.y)
    }
    return depth
  }
  step(keys: Set<string>) {
    this.tick++
    const m = this.m,
      old = { ...m },
      prev = this.tip,
      oldDepth = this.penetration()
    const key = (s: string) => Number(keys.has(s)),
      pair = (a: string, b: string) => key(a) - key(b)
    this.fast = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const f = this.fast ? 0.28 : 1
    const turn = pair('KeyA', 'KeyD') * 0.72 * f * DT,
      walk = pair('KeyW', 'KeyS') * 1.9 * f * DT
    m.yaw = wrap(m.yaw + turn)
    m.swing = wrap(m.swing + pair('KeyQ', 'KeyE') * 1.02 * f * DT)
    const nx = clamp(m.x + walk * cos(m.yaw), -14, 14),
      nz = clamp(m.z - walk * sin(m.yaw), -14, 14)
    if (clearOfTruck(nx, nz) && abs(this.at(nx, nz) - this.baseY) < 1.1) {
      m.x = nx
      m.z = nz
    }
    const space = keys.has('Space') && !keys.has('manual')
    if (space) this.guide()
    else {
      this.assist = ''
      this.autoStep = 0
      const p = this.pin
      if (keys.has('manual')) {
        const db = pair('KeyI', 'KeyK') * 0.63 * f * DT,
          ds = pair('KeyJ', 'KeyL') * 1.08 * f * DT
        m.b = clamp(m.b + db, -0.38, 1.35)
        m.s = clamp(m.s + (m.b - old.b) - ds, max(-2.58, m.b - 2.78), min(0.36, m.b - 0.24))
        m.k += m.s - old.s + pair('KeyO', 'KeyU') * 1.45 * f * DT
      } else {
        const dx = clamp(this.armDX, -0.074, 0.074),
          dy = clamp(this.armDY, -0.074, 0.074)
        this.armDX -= dx
        this.armDY -= dy
        const dh = dx + pair('ArrowRight', 'ArrowLeft') * 0.055 * f,
          dv = dy + pair('ArrowUp', 'ArrowDown') * 0.055 * f
        if (dh || dv) {
          const [b, stick] = this.solve(
            clamp(p.r + dh, 2.85, 7.78),
            clamp(p.y + dv, this.baseY - 2, this.baseY + 6.9)
          )
          m.b = approach(m.b, b, 0.035)
          m.s = approach(m.s, stick, 0.053)
        }
        m.k += pair('KeyF', 'KeyR') * 1.68 * DT * f
      }
    }
    this.wasSpace = space
    m.b = clamp(m.b, -0.38, 1.35)
    m.s = clamp(m.s, max(-2.58, m.b - 2.78), min(0.36, m.b - 0.24))
    m.k = clamp(m.k, -3.62, -0.25)
    this.blocked = false
    const depth = this.penetration()
    if (depth > 0 && depth >= oldDepth) {
      Object.assign(m, old)
      this.blocked = true
      this.armDX = this.armDY = 0
    }
    this.speed = hypot(m.x - old.x, m.z - old.z) * 60 * Math.sign(walk)
    m.left += this.speed * DT - turn * 1.26
    m.right += this.speed * DT + turn * 1.26
    const t = this.tip
    const move = hypot(t.x - prev.x, t.y - prev.y, t.z - prev.z)
    this.work = move + abs(turn) + abs(walk)
    if (move > 0.00001) this.cut(t, min(0.14, move * 2.15))
    if (m.load > 0.000001 && m.k > SPILL_START && this.autoStep !== 1 && this.autoStep !== 2) {
      const tilt = clamp((m.k - SPILL_START) / 1.03, 0, 1)
      const spill = tilt * (2.75 * tilt + 0.3 + this.work * 2) * DT
      const side = SPILL_WIDTH * sin(this.tick * 2.4)
      this.discharge(spill, t.x + side * sin(this.angle), t.y, t.z + side * cos(this.angle))
      if (m.load < 1e-6) m.load = 0
    }
    if (this.drops.length) this.fall()
    if (this.tick % 3 === 0 && this.disturbed.size) this.settle()
    this.evaluate()
    if (
      this.work ||
      space ||
      this.drops.length ||
      old.truck !== m.truck ||
      old.done !== m.done ||
      this.disturbed.size
    )
      this.revision++
  }
  evaluate() {
    if (!this.id) return
    if (this.id === 1) this.progress = this.m.truck / TRUCK
    else {
      const errs = this.cells.map((i) => abs(this.h[i] - this.target))
      const ratio = errs.filter((e) => e <= this.tolerance).length / errs.length
      this.progress = ratio >= 0.95 && max(...errs) <= this.tolerance * 2 ? 1 : min(0.99, ratio)
    }
    if (this.progress >= 0.999999 && !this.drops.length) this.stable++
    else this.stable = 0
    if (this.stable >= 120) this.m.done = true
  }
}
