// Only the H5 Games Ad Placement API may show ads inside the game.
export const FIRST_BREAK = 45
export const BREAK_INTERVAL = 180
type Kind = 'pause' | 'next'
export type Placement = {
  type: Kind
  name: string
  beforeAd(): void
  afterAd(): void
  adBreakDone(): void
}
type Config = {
  sound: 'on' | 'off'
  preloadAdBreaks?: 'on'
  onReady?: () => void
}
declare global {
  interface Window {
    adsbygoogle?: { push: (command: Placement | Config) => unknown }
  }
}

export function canServe(approved: boolean, url: URL, topLevel: boolean) {
  return approved && topLevel && url.href === 'https://strata.riverye.com/'
}

export function nextMission(id: number, done: boolean[]) {
  if (!id || !done[id]) return
  for (let step = 1; step < done.length - 1; step++) {
    const next = ((id - 1 + step) % (done.length - 1)) + 1
    if (!done[next]) return next
  }
}

type Lock = (late: boolean) => () => void

export class GameAds {
  private initialized = false
  private failed = false
  private busy = false
  private remaining = FIRST_BREAK

  constructor(
    private adBreak: (ad: Placement) => void,
    private lock: Lock
  ) {}

  ready() {
    this.initialized = true
  }
  disable() {
    this.failed = true
  }
  play(seconds: number) {
    if (!this.busy && this.remaining > 0) this.remaining -= seconds
  }

  place(type: Kind, resume: () => void) {
    if (this.busy) return
    // Never queue a missed break for later, when the player may already be digging.
    if (!this.initialized || this.failed || this.remaining > 0) return resume()
    this.busy = true
    const unlock = this.lock(false)
    let lateUnlock: (() => void) | undefined
    let timedOut = false
    let finished = false
    let showing = false
    const finish = () => {
      if (finished) {
        lateUnlock?.()
        lateUnlock = undefined
        timedOut = false
        return
      }
      finished = true
      clearTimeout(watchdog)
      this.remaining = showing ? BREAK_INTERVAL : FIRST_BREAK
      this.busy = false
      unlock()
      resume()
    }
    const unavailable = () => {
      this.disable()
      if (!finished && !showing) {
        timedOut = true
        finish()
      }
    }
    // Only guard a missing SDK response. Never time out or cover a playing ad.
    const watchdog = setTimeout(unavailable, 1000)
    try {
      this.adBreak({
        type,
        name: type === 'pause' ? 'manual-pause' : 'mission-complete-next',
        beforeAd: () => {
          // A timeout cannot cancel a third-party placement. Protect the current
          // screen if an already requested ad starts late, without replaying navigation.
          if (timedOut && !lateUnlock) lateUnlock = this.lock(true)
          if (finished) return
          clearTimeout(watchdog)
          showing = true
        },
        afterAd: finish,
        adBreakDone: finish,
      })
    } catch {
      unavailable()
    }
  }
}

export function initGameAds(approved: boolean, sound: boolean, lock: Lock) {
  if (!canServe(approved, new URL(location.href), window.top === window)) return
  const send = (command: Placement | Config) => window.adsbygoogle!.push(command)
  const ads = new GameAds(send, lock)
  try {
    window.adsbygoogle = window.adsbygoogle || new Array<Placement | Config>()
    const script = document.createElement('script')
    script.async = true
    script.crossOrigin = 'anonymous'
    script.dataset.adFrequencyHint = BREAK_INTERVAL + 's'
    script.src =
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4799252410303973'
    script.onerror = () => ads.disable()
    document.head.append(script)
    send({ sound: sound ? 'on' : 'off', preloadAdBreaks: 'on', onReady: () => ads.ready() })
  } catch {
    return
  }
  return {
    ads,
    setSound(enabled: boolean) {
      if (enabled === sound) return
      sound = enabled
      try {
        send({ sound: sound ? 'on' : 'off' })
      } catch {
        ads.disable()
      }
    },
  }
}
