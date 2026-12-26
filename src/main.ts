import './style.css'
import './touch.css'
import { bindTouch } from './touch'
import { initGameAds, nextMission } from './gameAds'
import { createScene } from './scene'
import { Site, DT, CAP } from './sim'
import { createSound, motion, snapshot as soundSnapshot } from './sound'
import { blank, database, encode, decode, MAX_BYTES, presets } from './save'
import {
  setup,
  $,
  notify,
  setSoundIcon,
  setLabels,
  syncGraphics,
  contents,
  hud,
  modes,
  views,
  type Page,
} from './ui'

setup()
const canvas = $<HTMLCanvasElement>('game'),
  panel = $<HTMLDialogElement>('panel')
const gameIntro = $('gameIntro')
const held = new Set<string>()
const state = blank()
const sound = createSound(notify)
setSoundIcon(sound.level())
let focused = !document.hidden
let inBreak = false
let advertising: ReturnType<typeof initGameAds>
const controlsDuringBreak = [canvas, document.querySelector('header')!, $('touchControls')]
function lockForBreak(late: boolean) {
  const wasOpen = panel.open
  // A native modal sits above Google's iframe, so remove it before requesting the break.
  inBreak = true
  clear()
  if (panel.open) panel.close()
  for (const node of controlsDuringBreak) node.inert = true
  sound.silence()
  void save()
  return () => {
    for (const node of controlsDuringBreak) node.inert = false
    inBreak = false
    prev = performance.now()
    if (late) {
      if (wasOpen) panel.showModal()
      else show('pause')
    }
  }
}
function atBreak(type: 'pause' | 'next', resume: () => void) {
  if (inBreak) return
  if (!advertising || !focused || document.hidden || document.fullscreenElement) return resume()
  advertising.ads.place(type, resume)
}
function pauseGame() {
  // Skip a break if another finger or control is still operating the machine.
  if (pointer !== null || touch.active || held.size > Number(held.has('manual'))) return show('pause')
  atBreak('pause', () => show('pause'))
}
function syncSound() {
  sound.active(focused && !document.hidden && !panel.open && !inBreak)
}
function toggleSound() {
  sound.toggle()
  advertising?.setSound(sound.level() > 0)
  setSoundIcon(sound.level())
  notify(sound.level() ? '音效音量　' + sound.level() + '%' : '已靜音', 1100)
}

let page: Page = 'pause',
  lastWrite = '尚無存檔',
  dirty = false,
  safe = true,
  pendingWrites = 0,
  restoring = false
let importing: ReturnType<typeof decode> | null = null
if (!canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })) {
  $('startupStatus').textContent =
    '無法啟動 3D 場景。請使用支援 WebGL 2 的 Chrome 或 Safari 並開啟硬體加速。'
  throw Error('WebGL 2 unavailable')
}
const game = createScene(canvas)
const site = () => state.sites[state.active]
const cfg = () => state.settings
let accumulator = 0,
  prev = performance.now(),
  lastDraw = 0,
  lastHud = 0,
  prevRev = -1
let pointer: number | null = null,
  button = 0,
  x = 0,
  y = 0
const touch = bindTouch(canvas, {
  camera(dx, dy, zoom) {
    if (zoom) game.zoom(zoom)
    else game.orbitDrag(dx, dy)
    lastDraw = -1
  },
  reset() {
    game.reset()
    lastDraw = -1
    notify('鏡頭已歸位', 900)
  },
  notify: (message) => notify(message, 1100),
})
let clean = false
function clear() {
  held.clear()
  touch.clear()
  pointer = null
  site().clear()
  accumulator = 0
}
function update() {
  setLabels(state.active, cfg())
  hud(site(), cfg())
  game.configure(cfg())
  lastDraw = -1
}
function modeChange() {
  clear()
  dirty = true
  setLabels(state.active, cfg())
  hud(site(), cfg())
  lastDraw = -1
}
function savedTime(now: number) {
  return '上次儲存　' + new Date(now).toLocaleString('zh-TW', { hour12: false })
}
function snapshot() {
  return encode(state.sites, state.active, cfg())
}
async function save(force = false) {
  if (!safe) {
    if (force) notify('無法寫入本機，請匯出備份')
    return
  }
  // Each switch must enqueue its own snapshot immediately, even if IndexedDB
  // hasn't acknowledged the last one. The shared store serializes these writes.
  if (restoring || (!dirty && !force)) return
  pendingWrites++
  dirty = false
  try {
    await database(snapshot())
    lastWrite = savedTime(Date.now())
    if (force) notify('已儲存')
  } catch {
    dirty = true
    lastWrite = '儲存失敗，請匯出備份'
    notify(lastWrite)
  } finally {
    pendingWrites--
    if ($('saved')) $('saved').textContent = lastWrite
  }
}
function show(p: Page) {
  clear()
  page = p
  document.body.classList.remove('clean')
  clean = false
  panel.innerHTML = contents(
    p,
    state.sites,
    state.active,
    lastWrite,
    importing ? new Date(importing.saved).toLocaleString('zh-TW') : ''
  )
  if (p === 'help') panel.append(gameIntro)
  const nextButton = panel.querySelector('[data-action="next"]')
  if (p === 'win' && advertising && nextButton) {
    const hint = document.createElement('p')
    hint.textContent = '前往下一個任務時可能會播放廣告。'
    nextButton.after(hint)
  }
  const feedback = document.createElement('div')
  feedback.id = 'dialogNote'
  feedback.setAttribute('role', 'status')
  panel.append(feedback)
  if (p === 'settings') {
    syncGraphics(cfg())
    $<HTMLInputElement>('volume').value = String(sound.level())
    $('volumeValue').textContent = sound.level() + '%'
  }
  if (!panel.open) panel.showModal()
  syncSound()
  panel.scrollTop = 0
}
function close() {
  clear()
  panel.close()
  syncSound()
  importing = null
  game.configure(cfg())
  modeChange()
  prev = performance.now()
  void save()
}
function camera() {
  cfg().view = (cfg().view + 1) % views.length
  // Looking around must not cancel a held key, an active scoop or slow mode.
  dirty = true
  lastDraw = -1
  $('view').textContent = views[cfg().view]
  notify(views[cfg().view], 1100)
}
function controls() {
  cfg().manual = !cfg().manual
  modeChange()
  if (document.body.classList.contains('touch')) {
    notify(cfg().manual ? '擬真・右桿上下大臂、左右小臂' : '簡易・右桿升降伸縮，長按挖卸')
    return
  }
  notify(cfg().manual ? '擬真操控　I K・J L・U O 分別控制關節' : '簡易操控　左鍵拖曳機臂，R／F 收放鏟斗')
}
function message(t: string) {
  if ($('dialogNote')) $('dialogNote').textContent = t
  else notify(t)
}
function exportFile() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([snapshot()], { type: 'application/json' }))
  a.download = 'STRATA-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function switchSite(id: number) {
  clear()
  state.active = id
  site().clear()
  game.reset()
  close()
  notify(modes[id])
}
async function action(a: string) {
  if (a === 'close') close()
  else if (a.startsWith('site')) switchSite(Number(a.at(-1)))
  else if (a === 'next' && page === 'win') {
    const next = nextMission(
      state.active,
      state.sites.map((s) => s.m.done)
    )
    if (next) atBreak('next', () => switchSite(next))
  } else if (a === 'full') {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      close()
    } catch {
      message('瀏覽器目前無法進入全螢幕')
    }
  } else if (a === 'restart') {
    state.sites[state.active] = new Site(state.active)
    game.reset()
    close()
    notify('已重設目前工地')
  } else if (a.startsWith('quality')) {
    const quality = Number(a.at(-1))
    Object.assign(cfg(), presets[quality], { quality })
    dirty = true
    update()
    syncGraphics(cfg())
  } else if (a === 'save') {
    await save(true)
    if ($('saved')) $('saved').textContent = lastWrite
    message(safe && !dirty ? '已儲存' : lastWrite)
  } else if (a === 'export') exportFile()
  else if (a === 'import') $('loadFile').click()
  else if (a === 'commit' && importing) {
    if (pendingWrites || restoring) {
      message('正在儲存，請稍候再試')
      return
    }
    const next = importing
    restoring = true
    try {
      await database(encode(next.sites, next.active, next.settings))
      Object.assign(state, next)
      dirty = false
      safe = true
      lastWrite = savedTime(Date.now())
      game.reset()
      close()
      notify('備份已還原')
    } catch {
      message('無法寫入備份，已保留原有進度。請確認可用空間。')
    } finally {
      restoring = false
    }
  } else if (['files', 'help', 'reset', 'settings', 'jobs', 'pause'].includes(a)) show(a as Page)
}
const input = $<HTMLInputElement>('loadFile')
input.onchange = async () => {
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    if (file.size > MAX_BYTES) throw Error()
    const next = decode(await file.text())
    if (panel.open && page === 'files') {
      importing = next
      show('restore')
    }
  } catch {
    message('無法匯入。檔案損壞、過大或版本不符，原進度未變更。')
  }
}
panel.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('button')?.dataset.action
  if (a) void action(a)
  else if (e.target === panel) {
    const rect = panel.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientY < rect.top ||
      e.clientX > rect.right ||
      e.clientY > rect.bottom
    )
      close()
  }
})
panel.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'volume') {
    sound.setLevel(el.valueAsNumber)
    advertising?.setSound(sound.level() > 0)
    $('volumeValue').textContent = sound.level() + '%'
    setSoundIcon(sound.level())
    return
  }
  if (el.id === 'resolution') $('scale').textContent = el.value + '%'
})
panel.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'volume') return
  if (el.id === 'hints') cfg().hints = el.checked
  if (el.id === 'resolution') cfg().scale = Number(el.value)
  const k = el.dataset.opt as 'shadow' | 'particles' | 'reflection' | undefined
  if (k) cfg()[k] = Number(el.value)
  dirty = true
  update()
  syncGraphics(cfg())
})
panel.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
$('sound').onclick = toggleSound
window.addEventListener(
  'pointerdown',
  (e) => {
    if (!inBreak && !$('sound').contains(e.target as Node)) sound.activate()
  },
  { capture: true }
)
// Touch browsers can require the end of a gesture before resuming Web Audio.
window.addEventListener(
  'pointerup',
  (e) => {
    if (!inBreak && e.pointerType === 'touch' && !$('sound').contains(e.target as Node)) sound.activate()
  },
  { capture: true }
)
$('camera').onclick = camera
$('control').onclick = controls
$('jobs').onclick = () => show('jobs')
$('options').onclick = () => show('settings')
$('pause').onclick = pauseGame
$('help').onclick = () => show('help')
const commands = new Set(
  'KeyA KeyD KeyW KeyS KeyQ KeyE KeyI KeyK KeyJ KeyL KeyU KeyO KeyR KeyF ArrowLeft ArrowRight ArrowUp ArrowDown Space ShiftLeft ShiftRight'.split(
    ' '
  )
)
window.addEventListener('keydown', (e) => {
  if (inBreak || e.altKey || e.ctrlKey || e.metaKey) return
  if (!e.repeat && e.code !== 'KeyB') sound.activate()
  if (panel.open) return
  if (commands.has(e.code)) {
    e.preventDefault()
    if (!e.repeat) held.add(e.code)
    return
  }
  if (e.repeat) return
  switch (e.code) {
    case 'KeyB':
      toggleSound()
      break
    case 'KeyC':
      camera()
      break
    case 'KeyM':
      controls()
      break
    case 'KeyV':
      game.reset()
      lastDraw = -1
      break
    case 'KeyH':
      show('help')
      break
    case 'Tab':
      e.preventDefault()
      touch.clear()
      clean = !clean
      document.body.classList.toggle('clean', clean)
      lastDraw = -1
      break
    case 'Escape':
    case 'KeyP':
      e.preventDefault()
      pauseGame()
      break
  }
})
window.addEventListener('keyup', (e) => held.delete(e.code))
function focusSound() {
  focused = true
  syncSound()
}
window.addEventListener('focus', focusSound)
window.addEventListener('pageshow', focusSound)
window.addEventListener('blur', () => {
  focused = false
  syncSound()
  clear()
  void save()
})
window.addEventListener('resize', () => {
  touch.clear()
  update()
})
window.addEventListener('pagehide', () => {
  clear()
  sound.active(false)
  void save()
})
document.addEventListener('visibilitychange', () => {
  syncSound()
  clear()
  if (document.hidden) void save()
  prev = performance.now()
})
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  if (inBreak || panel.open || e.pointerType === 'touch') return
  canvas.setPointerCapture(e.pointerId)
  pointer = e.pointerId
  button = e.button
  x = e.clientX
  y = e.clientY
}
canvas.onpointermove = (e) => {
  if (e.pointerId !== pointer) return
  const dx = e.clientX - x,
    dy = e.clientY - y
  x = e.clientX
  y = e.clientY
  if (button === 0 && !cfg().manual) {
    const gain = e.shiftKey ? 0.004 : 0.013
    site().drag(dx * gain, -dy * gain)
  } else game.orbitDrag(dx, dy)
  lastDraw = -1
}
canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
  if (pointer === e.pointerId) pointer = null
}
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    game.zoom(e.deltaY * (e.deltaMode === 1 ? 16 : 1))
    lastDraw = -1
  },
  { passive: false }
)
let lastDirty = 0
let lastOperation = -Infinity
function frame(now: number) {
  const elapsed = Math.min(0.15, (now - prev) / 1000)
  prev = now
  const s = site(),
    m = s.m
  const keys = touch.keys(held, cfg().manual)
  if (!inBreak && !panel.open && !document.hidden) {
    if (advertising && focused) {
      if (pointer !== null || touch.active || keys.size > Number(keys.has('manual'))) lastOperation = now
      if (now - lastOperation < 15000) advertising.ads.play(Math.max(0, elapsed))
    }
    accumulator += Math.max(0, elapsed)
    if (cfg().manual) keys.add('manual')
    else keys.delete('manual')
    const finished = m.done
    const before = sound.listening && accumulator >= DT ? soundSnapshot(s) : null
    while (accumulator >= DT) {
      s.step(keys)
      accumulator -= DT
    }
    if (before) {
      // Project the arm onto the camera's right axis for stereo placement.
      const right = game.camera.matrixWorld.elements
      const side = Math.cos(s.angle) * right[0] - Math.sin(s.angle) * right[2]
      sound.update(motion(before, s), cfg().view, side, m.load / CAP)
    }
    if (s.revision !== prevRev) {
      prevRev = s.revision
      dirty = true
      lastDirty = now
    }
    if (m.done && !finished) {
      show('win')
      void save()
    }
  }
  if (inBreak) {
    requestAnimationFrame(frame)
    return
  }
  const redraw =
    lastDraw < 0 || now - lastDirty < 1600 || now - lastDraw > 350 || keys.size > Number(cfg().manual)
  if (redraw) {
    game.render(s, clean ? { ...cfg(), hints: false } : cfg(), elapsed)
    lastDraw = now
  }
  if (!panel.open && (now - lastHud > 75 || lastHud === 0)) {
    hud(s, cfg())
    lastHud = now
  }
  requestAnimationFrame(frame)
}
async function init() {
  try {
    const read = await database()
    if (read) {
      const stored = decode(read)
      Object.assign(state, stored)
      lastWrite = savedTime(stored.saved)
    }
  } catch {
    safe = false
    lastWrite = '自動存檔不可用，請手動匯出備份'
    notify(lastWrite, 7000)
  }
  update()
  setInterval(() => {
    if (!panel.open) void save()
  }, 8000)
  prev = performance.now()
  requestAnimationFrame(frame)
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      // Keep the introductory text available in the in-game help panel.
      if (!panel.open) panel.append(gameIntro)
      $('startup').remove()
      advertising = initGameAds(
        import.meta.env.VITE_H5_GAMES_APPROVED === 'true',
        sound.level() > 0,
        lockForBreak
      )
    })
  )
}
init().catch(() => {
  $('startupStatus').textContent = '載入失敗，請重新啟動遊戲。'
})
