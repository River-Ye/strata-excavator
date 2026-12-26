// Use the same commands as the fixed-step simulation. No synthetic keyboard events.
const layouts = {
  travelStick: [['KeyA', 'KeyD', 'KeyW', 'KeyS']],
  armStick: [
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'],
    ['KeyJ', 'KeyL', 'KeyI', 'KeyK'],
  ],
  touchLeft: [['KeyQ']],
  touchRight: [['KeyE']],
  touchCurl: [['KeyR'], ['KeyU']],
  touchDump: [['KeyF'], ['KeyO']],
  touchAssist: [['Space'], []],
}
type Pad = keyof typeof layouts
const directions = ['left', 'right', 'up', 'down'] as const
type Direction = (typeof directions)[number]

export function stick(dx: number, dy: number) {
  const distance = Math.hypot(dx, dy)
  const keys: Direction[] = []
  if (!Number.isFinite(distance) || distance < 0.23) return { x: 0, y: 0, keys }
  // Eight sectors, with a small neutral zone to absorb thumb jitter.
  if (Math.abs(dx) > distance * 0.383) keys.push(dx > 0 ? 'right' : 'left')
  if (Math.abs(dy) > distance * 0.383) keys.push(dy > 0 ? 'down' : 'up')
  const scale = Math.max(1, distance)
  return { x: dx / scale, y: dy / scale, keys }
}

export class TouchInput {
  private contacts = new Map<number, { pad: Pad; axes: Direction[] }>()
  precision = false
  get active() {
    return this.contacts.size > 0
  }

  begin(id: number, pad: Pad) {
    if (this.contacts.has(id)) return false
    for (const current of this.contacts.values()) if (current.pad === pad) return false
    this.contacts.set(id, { pad, axes: [] })
    return true
  }
  move(id: number, dx: number, dy: number) {
    const held = this.contacts.get(id)
    if (!held || !held.pad.endsWith('Stick')) return
    const point = stick(dx, dy)
    held.axes = point.keys
    return point
  }
  end(id: number) {
    const contact = this.contacts.get(id)
    this.contacts.delete(id)
    return contact?.pad
  }
  clear() {
    this.contacts.clear()
    this.precision = false
  }
  keys(keyboard: Set<string>, manual: boolean) {
    if (!this.contacts.size && !this.precision) return keyboard
    const keys = new Set(keyboard)
    if (this.precision) keys.add('ShiftLeft')
    for (const { pad, axes } of this.contacts.values()) {
      const layout = layouts[pad]
      const commands = (manual && layout[1]) || layout[0]
      if (pad.endsWith('Stick')) {
        for (const axis of axes) keys.add(commands[directions.indexOf(axis)])
      } else if (commands[0]) keys.add(commands[0])
    }
    return keys
  }
}

// Count only contacts that began on the scene, never a thumb held on a control.
export class CameraGesture {
  private points = new Map<number, { x: number; y: number }>()
  get active() {
    return this.points.size > 0
  }
  begin(id: number, x: number, y: number) {
    if (this.points.size >= 2) return false
    this.points.set(id, { x, y })
    return true
  }
  move(id: number, x: number, y: number) {
    const last = this.points.get(id)
    if (!last) return
    this.points.set(id, { x, y })
    if (this.points.size === 1) return { dx: x - last.x, dy: y - last.y, zoom: 0 }
    for (const [other, point] of this.points) {
      if (other === id) continue
      const span = (a: number, b: number) => Math.max(24, Math.hypot(point.x - a, point.y - b))
      // Inverse of scene.zoom's exponential wheel scaling.
      return { dx: 0, dy: 0, zoom: Math.log(span(last.x, last.y) / span(x, y)) / 0.0011 }
    }
  }
  end(id: number) {
    this.points.delete(id)
  }
  clear() {
    this.points.clear()
  }
}

export function bindTouch(
  canvas: HTMLCanvasElement,
  actions: {
    reset(): void
    camera(dx: number, dy: number, zoom: number): void
    notify(message: string): void
  }
) {
  const get = (id: string) => document.getElementById(id)!
  const pad = new TouchInput()
  const camera = new CameraGesture()
  const controls = get('touchControls')
  const slow = get('touchSlow')
  const pads = Object.keys(layouts) as Pad[]
  const enable = () => document.body.classList.add('touch')
  if (
    matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints && matchMedia('(hover: none)').matches)
  )
    enable()
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') enable()
    },
    { capture: true }
  )

  const precision = (enabled: boolean) => {
    pad.precision = enabled
    slow.setAttribute('aria-pressed', String(enabled))
  }
  slow.onclick = () => {
    precision(!pad.precision)
    actions.notify(pad.precision ? '精修開啟・慢速操作' : '恢復正常速度')
  }
  get('touchReset').onclick = actions.reset
  controls.oncontextmenu = (e) => e.preventDefault()

  function release(button: HTMLElement) {
    button.classList.remove('active')
    button.style.removeProperty('--tx')
    button.style.removeProperty('--ty')
  }

  for (const id of pads) {
    const button = get(id)
    const joystick = id.endsWith('Stick')
    let x = 0,
      y = 0,
      radius = 0
    function move(e: PointerEvent) {
      if (!joystick) return
      const pos = pad.move(e.pointerId, (e.clientX - x) / radius, (e.clientY - y) / radius)
      if (!pos) return
      button.style.setProperty('--tx', pos.x * radius * 0.58 + 'px')
      button.style.setProperty('--ty', pos.y * radius * 0.58 + 'px')
    }
    button.onpointerdown = (e) => {
      if (e.button !== 0 || !pad.begin(e.pointerId, id)) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      button.classList.add('active')
      if (joystick) {
        const rect = button.getBoundingClientRect()
        radius = rect.width / 2
        x = rect.left + radius
        y = rect.top + radius
        move(e)
      }
    }
    button.onpointermove = move
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (e) => {
          if (pad.end(e.pointerId)) release(button)
        }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && camera.begin(e.pointerId, e.clientX, e.clientY)) {
      canvas.setPointerCapture(e.pointerId)
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    const move = camera.move(e.pointerId, e.clientX, e.clientY)
    if (move) actions.camera(move.dx, move.dy, move.zoom)
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, (e) => camera.end(e.pointerId))
  }
  return {
    get active() {
      return pad.active || camera.active
    },
    keys: (held: Set<string>, manual: boolean) => pad.keys(held, manual),
    clear() {
      pad.clear()
      camera.clear()
      precision(false)
      for (const id of pads) release(get(id))
    },
  }
}
