import { clamp, DT, wrap, type Site } from './sim'

const unit = (value: number) => (value < 1e-8 ? 0 : clamp(value, 0, 1))
const airborne = (s: Site) => s.drops.reduce((sum, drop) => sum + drop.v, 0)

// Observe a group of fixed simulation steps, regardless of display refresh rate.
// No keyboard inference: the same movement can come from the mouse or the assist.
export function snapshot(s: Site) {
  return { ...s.m, tick: s.tick, air: airborne(s) }
}

export function motion(old: ReturnType<typeof snapshot>, s: Site) {
  const m = s.m
  const dt = Math.max(1, s.tick - old.tick) * DT
  const track = Math.hypot(m.x - old.x, m.z - old.z) / 1.9 + Math.abs(wrap(m.yaw - old.yaw)) / 0.92
  const arm = Math.abs(m.b - old.b) + Math.abs(m.s - old.s) * 0.7 + Math.abs(m.k - old.k) * 0.5
  const cut = m.moved - old.moved
  const release = Math.max(0, old.load + cut - m.load)
  const truck = m.truck - old.truck
  const land = old.air + release - airborne(s) - truck
  const flow = (amount: number) => (amount < 1e-9 ? 0 : Math.sqrt(unit(amount / (dt * 2.3))))
  return {
    track: unit(track / dt),
    swing: unit(Math.abs(wrap(m.swing - old.swing)) / dt),
    arm: unit(arm / dt),
    cut: flow(cut),
    release: flow(release),
    land: flow(land),
    truck: flow(truck),
  }
}

const key = 'strata.sound.v1'
export function readLevel(raw: string | null): { level: number; muted: boolean } {
  try {
    const p = JSON.parse(raw ?? 'null')
    if (Number.isInteger(p?.level) && p.level >= 1 && p.level <= 100 && typeof p.muted === 'boolean')
      return { level: p.level, muted: p.muted }
  } catch {
    /* Ignore damaged audio preferences without touching the saved site. */
  }
  return { level: 65, muted: false }
}

type Cue = ReturnType<typeof motion>
const names = ['engine', 'track', 'pump', 'dig', 'spill', 'impact'] as const
type Clip = (typeof names)[number]

function createMix(ctx: AudioContext, report: (message: string) => void) {
  const master = ctx.createGain()
  master.gain.value = 0
  const perspective = ctx.createBiquadFilter()
  perspective.type = 'lowpass'
  perspective.Q.value = -3
  perspective.frequency.value = 15000
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -7
  limiter.knee.value = 7
  limiter.ratio.value = 8
  limiter.attack.value = 0.003
  limiter.release.value = 0.13
  perspective.connect(limiter).connect(master).connect(ctx.destination)
  const front = ctx.createStereoPanner()
  const body = ctx.createStereoPanner()
  front.connect(perspective)
  body.connect(perspective)

  // One continuously running loop per material. Smooth gain and playback rate
  // avoid clicks and let the diesel rev down after a sudden stop.
  const targets = new WeakMap<AudioParam, number>()
  function glide(param: AudioParam, value: number, time: number) {
    if (targets.get(param) === value) return
    param.setTargetAtTime(value, ctx.currentTime, time)
    targets.set(param, value)
  }
  function loop(bus: AudioNode) {
    const player = ctx.createBufferSource()
    const fader = ctx.createGain()
    fader.gain.value = 0
    player.loop = true
    player.connect(fader).connect(bus)
    return {
      start(buffer: AudioBuffer) {
        player.buffer = buffer
        player.start()
      },
      mix(level: number, pitch: number, smooth = 0.04) {
        glide(fader.gain, level, level > fader.gain.value ? 0.018 : smooth)
        glide(player.playbackRate, pitch, smooth)
      },
    }
  }
  const voices = {
    engine: loop(body),
    track: loop(body),
    pump: loop(front),
    dig: loop(front),
    spill: loop(front),
  }
  let impact: AudioBuffer | undefined
  async function load(name: Clip) {
    const response = await fetch('./audio/' + name + '.wav')
    if (!response.ok) throw Error(name)
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    if (name === 'impact') impact = buffer
    else voices[name].start(buffer)
  }
  void Promise.all(names.map(load)).catch(() => report('部分音效無法載入，請檢查遊戲檔案後重新整理'))

  const hits = new Set<AudioBufferSourceNode>()
  let lastHit = -Infinity
  function bedHit(power: number) {
    if (!impact || power < 0.09) return
    const now = ctx.currentTime
    // A continuous stream deposits many small parcels but has one attack.
    if (now - lastHit > 0.36) {
      const hit = ctx.createBufferSource()
      const gain = ctx.createGain()
      hit.buffer = impact
      hit.playbackRate.value = 0.9 + 0.08 * Math.random()
      gain.gain.value = 0.39 + 0.32 * power
      hit.connect(gain).connect(front)
      hits.add(hit)
      hit.onended = () => {
        hits.delete(hit)
        hit.disconnect()
        gain.disconnect()
      }
      hit.start()
    }
    lastHit = now
  }

  function mix(c: Cue, view: number, side: number, load: number) {
    const power = unit(c.track * 0.9 + c.arm * (0.58 + 0.16 * load) + c.swing * 0.42 + c.cut * 0.53)
    const pump = unit(c.arm + c.swing * 0.75)
    const pan = clamp(side * (view === 1 ? 0.25 : 0.53), -1, 1)
    glide(front.pan, pan, 0.055)
    glide(body.pan, -pan * 0.52, 0.055)
    glide(perspective.frequency, view === 1 ? 2050 : view === 2 ? 6700 : 15000, 0.09)
    voices.engine.mix(0.42 + 0.29 * power, 0.92 + 0.46 * power, 0.19)
    voices.track.mix(0.77 * Math.sqrt(c.track), 0.48 + c.track * 0.55, 0.058)
    voices.pump.mix(0.33 * Math.sqrt(pump), 0.65 + 0.25 * c.arm + 0.08 * c.swing + 0.06 * load, 0.069)
    voices.dig.mix(c.cut * 1.14, 0.82 + 0.16 * c.cut, 0.085)
    voices.spill.mix(unit(c.release * 0.68 + c.land * 0.66 + c.truck * 0.61), 0.93 - 0.2 * c.land, 0.082)
    bedHit(c.truck)
  }

  return {
    ctx,
    mix,
    silence() {
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setValueAtTime(0, ctx.currentTime)
      targets.set(master.gain, 0)
    },
    volume(level: number, view: number) {
      if (!level) {
        // Clear the active stroke under the master fade, even when simulation stops.
        voices.engine.mix(0.42, 0.92, 0.04)
        voices.track.mix(0, 0.48, 0.015)
        voices.pump.mix(0, 0.65, 0.015)
        voices.dig.mix(0, 0.82, 0.015)
        voices.spill.mix(0, 0.93, 0.015)
        for (const hit of hits) hit.stop(ctx.currentTime + 0.08)
        hits.clear()
      }
      const distance = view === 2 ? 0.63 : view === 1 ? 0.87 : 1
      glide(master.gain, (level / 100) * distance, level ? 0.037 : 0.012)
    },
  }
}

export function createSound(report: (message: string) => void) {
  let settings: ReturnType<typeof readLevel>
  try {
    settings = readLevel(localStorage.getItem(key))
  } catch {
    settings = readLevel(null)
  }
  let mix: ReturnType<typeof createMix> | undefined
  let view = 0
  let active = !document.hidden
  let failed = false
  const level = () => (settings.muted ? 0 : settings.level)
  function apply() {
    mix?.volume(active ? level() : 0, view)
  }
  function activate() {
    if (failed || !level()) return
    try {
      if (!mix) {
        mix = createMix(new AudioContext({ latencyHint: 'interactive' }), report)
        apply()
      }
      if (mix.ctx.state !== 'running')
        void mix.ctx.resume().catch(() => report('請點一下遊戲畫面以啟用音效'))
    } catch {
      failed = true
      report('瀏覽器無法啟動音效，仍可繼續遊玩')
    }
  }
  function setLevel(value: number) {
    if (value > 0) settings.level = clamp(Math.round(value), 1, 100)
    settings.muted = value === 0
    try {
      localStorage.setItem(key, JSON.stringify(settings))
    } catch {
      /* Session-only volume when local storage is unavailable. */
    }
    activate()
    apply()
  }
  return {
    level,
    activate,
    setLevel,
    toggle() {
      setLevel(level() ? 0 : settings.level)
    },
    silence() {
      active = false
      apply()
      mix?.silence()
    },
    active(on: boolean) {
      active = on
      apply()
    },
    get listening() {
      return !!mix && active && level() > 0
    },
    update(cue: Cue, camera: number, side: number, load: number) {
      view = camera
      apply()
      mix?.mix(cue, view, side, load)
    },
  }
}
