import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Site } from '../src/sim'
import { TouchInput, CameraGesture, stick } from '../src/touch'

test('Stick dead zone, diagonals and clamped travel', () => {
  assert.deepEqual(stick(0.06, -0.08), { x: 0, y: 0, keys: [] })
  assert.deepEqual(stick(0.13, -3).keys, ['up'])
  assert.deepEqual(stick(-2, 0), { x: -1, y: 0, keys: ['left'] })
  assert.deepEqual(stick(0.7, 0.8).keys, ['right', 'down'])
  const full = stick(-42, 48)
  assert.ok(Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-6)
  assert.deepEqual(stick(Number.NaN, 0).keys, [])
})

test('Multiple fingers and keyboard coexist, each release clears only its own keys', () => {
  const input = new TouchInput(),
    keyboard = new Set(['KeyW', 'KeyQ'])
  assert.ok(input.begin(10, 'travelStick'))
  assert.ok(input.begin(11, 'armStick'))
  assert.ok(input.begin(12, 'touchCurl'))
  assert.ok(!input.begin(13, 'travelStick'))
  assert.ok(!input.begin(11, 'touchDump'))
  input.move(10, -0.75, -0.75)
  input.move(11, 0.9, 0)
  assert.deepEqual(input.keys(keyboard, false), new Set(['KeyW', 'KeyQ', 'KeyA', 'ArrowRight', 'KeyR']))
  assert.deepEqual(input.keys(keyboard, true), new Set(['KeyW', 'KeyQ', 'KeyA', 'KeyL', 'KeyU']))
  assert.equal(input.end(10), 'travelStick')
  assert.equal(input.end(10), undefined)
  assert.deepEqual(input.keys(keyboard, false), new Set(['KeyQ', 'ArrowRight', 'KeyR', 'KeyW']))
  assert.deepEqual(keyboard, new Set(['KeyW', 'KeyQ']))
  input.move(11, 0, 0)
  assert.deepEqual(input.keys(keyboard, false), new Set(['KeyW', 'KeyQ', 'KeyR']))
  input.precision = true
  assert.ok(input.keys(keyboard, false).has('ShiftLeft'))
  input.clear()
  assert.deepEqual(input.keys(new Set(), true), new Set())
  assert.ok(!input.move(10, -1, -1))
})

test('Touch controls both sets of arm joints in the actual simulation', () => {
  const input = new TouchInput(),
    keyboard = new Set<string>()
  input.begin(1, 'armStick')
  input.begin(2, 'touchDump')
  input.move(1, -0.8, -0.8)
  assert.deepEqual(input.keys(keyboard, false), new Set(['ArrowLeft', 'ArrowUp', 'KeyF']))
  assert.deepEqual(input.keys(keyboard, true), new Set(['KeyJ', 'KeyI', 'KeyO']))
  input.move(1, 0, 0.9)
  assert.ok(input.keys(keyboard, true).has('KeyK'))
  const s = new Site(0),
    before = s.m.b
  keyboard.add('manual')
  for (let i = 0; i < 8; i++) s.step(input.keys(keyboard, true))
  assert.ok(s.m.b < before)
})

test('A touch-only assisted scoop and swing loads the dump truck, release stops motion', () => {
  const input = new TouchInput(),
    s = new Site(1),
    keyboard = new Set<string>()
  const run = (n: number) => {
    for (let i = 0; i < n; i++) s.step(input.keys(keyboard, false))
  }
  input.begin(1, 'touchAssist')
  assert.ok(!input.keys(keyboard, true).has('Space'))
  run(150)
  assert.ok(s.m.load > 1)
  input.end(1)
  run(3)
  input.begin(2, 'touchLeft')
  run(53)
  input.end(2)
  const aimed = s.m.swing
  input.begin(3, 'touchAssist')
  run(170)
  assert.ok(Math.abs(s.m.swing - aimed) < 1e-9)
  assert.ok(s.m.truck > 1)
  input.end(3)
  input.begin(4, 'touchRight')
  run(32)
  assert.ok(s.m.swing < aimed)
})

test('Pinch uses distance ratios, never jumps or continues after pointer cancellation', () => {
  const camera = new CameraGesture()
  camera.begin(5, 10, 20)
  assert.deepEqual(camera.move(5, 17, 25), { dx: 7, dy: 5, zoom: 0 })
  camera.begin(9, 117, 25)
  assert.ok(!camera.begin(12, 10, 40))
  const pinch = camera.move(9, 217, 25)!
  assert.deepEqual([pinch.dx, pinch.dy], [0, 0])
  assert.ok(Math.abs(Math.exp(pinch.zoom * 0.0011) - 0.5) < 1e-6)
  assert.ok(Number.isFinite(camera.move(9, 17, 25)!.zoom))
  camera.end(5)
  assert.deepEqual(camera.move(9, 12, 35), { dx: -5, dy: 10, zoom: 0 })
  camera.clear()
  assert.equal(camera.move(9, 2, 10), undefined)
})
