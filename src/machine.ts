import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Dimensions in metres. X runs forward along the chassis, Y is up.
// Only components that move relative to one another need separate draw calls.
type Vec = [number, number, number]
type XY = [number, number]
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const Y = 0xffb311,
  L = 0xffc32b,
  D = 0xc4750c,
  K = 0x1b2225,
  B = 0x101519,
  G = 0x333b3c
const S = 0x646a67,
  A = 0x9c9e96,
  H = 0xe2e6de,
  TT = 0x564b3d
const PI = Math.PI,
  Z: Vec = [0, 0, 0],
  axis = V(0, 1, 0)
const node = (p: T.Object3D, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
const align = (obj: T.Object3D, a: T.Vector3, b: T.Vector3) => {
  obj.position.lerpVectors(a, b, 0.5)
  obj.quaternion.setFromUnitVectors(axis, b.clone().sub(a).normalize())
}
class Parts {
  pieces: T.BufferGeometry[] = []
  add(src: T.BufferGeometry, color: number, xyz: Vec = Z, rot: Vec = Z) {
    const g = src.index ? src.toNonIndexed() : src
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
    g.translate(...xyz)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal')
    const uv = new Float32Array(p.count * 2),
      colors = new Float32Array(p.count * 3)
    const c = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      // Local planar UVs keep the paint wear attached through every articulation.
      uv[i * 2] = Math.abs(n.getX(i)) > 0.6 ? z : x
      uv[i * 2 + 1] = Math.abs(n.getY(i)) > 0.6 ? z : y
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    this.pieces.push(g)
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    rz = 0,
    rx = 0,
    ry = 0
  ) {
    this.add(
      r > 0 ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      [x, y, z],
      [rx, ry, rz]
    )
  }
  cyl(c: number, a: Vec, b: Vec, r: number, r2 = r, seg = 12) {
    const pa = V(...a),
      pb = V(...b)
    const g = new T.CylinderGeometry(r2, r, pa.distanceTo(pb), seg)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis, pb.clone().sub(pa).normalize()))
    this.add(g, c, pa.lerp(pb, 0.5).toArray())
  }
  pin(c: number, x: number, y: number, z: number, r: number, w: number, seg = 18) {
    this.cyl(c, [x, y, z - w / 2], [x, y, z + w / 2], r, r, seg)
  }
  joint(x: number, y: number, r: number, w: number, c = Y) {
    this.pin(c, x, y, 0, r, w, 24)
    this.pin(K, x, y, 0, r * 0.77, w + 0.019)
    this.pin(A, x, y, 0, r * 0.61, w + 0.035)
    this.pin(S, x, y, 0, r * 0.35, w + 0.056, 6)
  }
  tube(c: number, r: number, points: Vec[], seg = 12) {
    this.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => V(...p))), seg, r, 7, false),
      c
    )
  }
  plate(c: number, z: number, d: number, outline: XY[], bev = 0) {
    const path = new T.Shape(outline.map((p) => new T.Vector2(...p)))
    this.add(
      new T.ExtrudeGeometry(path, {
        depth: d - 2 * bev,
        bevelEnabled: bev > 0,
        bevelSegments: 1,
        bevelSize: bev,
        bevelThickness: bev,
        curveSegments: 3,
      }),
      c,
      [0, 0, z - d / 2 + bev]
    )
  }
  build() {
    const geom = mergeGeometries(this.pieces, false)
    for (const piece of this.pieces) piece.dispose()
    this.pieces = []
    return geom
  }
  finish(parent: T.Object3D, material: T.Material) {
    const mesh = new T.Mesh(this.build(), material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}
function paintSurface() {
  const size = 512,
    bytes = new Uint8Array(size * size * 4)
  let seed = 43305
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < bytes.length; i += 4) {
    const shade = 248 + rand() * 7 - (rand() > 0.984 ? rand() * 115 : 0)
    bytes[i] = shade
    bytes[i + 1] = shade
    bytes[i + 2] = shade
    bytes[i + 3] = 255
  }
  for (let j = 0; j < 225; j++) {
    const x = rand() * size,
      y = rand() * size,
      range = rand() * 19,
      slope = rand() * 1.4 - 0.7
    for (let k = 0; k < range; k++) {
      const i = (((x + k) & 511) + ((y + k * slope) & 511) * size) * 4
      bytes[i] = bytes[i + 1] = bytes[i + 2] = 46 + rand() * 171
    }
  }
  // Speckled field grime, including a few larger clusters of dried mud.
  for (let j = 0; j < 23; j++) {
    const x = rand() * size,
      y = rand() * size,
      s = 8 + rand() * 32
    for (let n = 0; n < 120; n++) {
      const a = rand() * 6.28,
        d = rand() * s,
        r = rand() * 2.9 * (1 - d / s)
      const u = x + d * Math.sin(a),
        v = y + d * Math.cos(a)
      for (let q = -3; q <= 3; q++)
        for (let k = -3; k <= 3; k++) {
          if (q * q + k * k > r * r) continue
          const i = (((u + q) & 511) + ((v + k) & 511) * size) * 4
          const m = 50 + rand() * 100
          bytes[i] = m
          bytes[i + 1] = m * 0.83
          bytes[i + 2] = m * 0.65
        }
    }
  }
  const map = new T.DataTexture(bytes, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshStandardMaterial({ vertexColors: true, map, metalness: 0.23, roughness: 0.49 })
}
function label(
  parent: T.Object3D,
  word: string,
  pos: Vec,
  w: number,
  h: number,
  rot: Vec,
  light = false
) {
  // Original fleet markings and decals.
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = light ? '#f4f2e6' : '#20272a'
  ctx.font = 'italic 1000 142px Arial Black, Helvetica Neue, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(384, 86)
  ctx.scale(724 / ctx.measureText(word).width, 1)
  ctx.fillText(word, 0, 0)
  ctx.strokeStyle = ctx.fillStyle
  ctx.lineWidth = 3
  ctx.strokeText(word, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, alphaTest: 0.42 }))
  m.rotation.set(...rot)
  m.position.set(...pos)
  parent.add(m)
}
function tracks(root: T.Group, mat: T.Material) {
  const bed = new Parts()
  bed.box(K, 0, 0.71, 0, 2.34, 0.39, 2.29, 0.09)
  bed.cyl(B, [0, 0.85, 0], [0, 1.065, 0], 1, 1, 48)
  bed.cyl(G, [0, 0.91, 0], [0, 0.986, 0], 1.026, 1.026, 48)
  for (let n = 0; n < 36; n++) {
    const angle = (PI * n) / 18,
      x = Math.sin(angle) * 0.964,
      z = Math.cos(angle) * 0.964
    bed.cyl(S, [x, 0.992, z], [x, 1.09, z], 0.034, 0.034, 6)
  }
  const pathR = 0.436,
    half = 1.65,
    length = 4 * half + 2 * PI * pathR,
    count = 48,
    pitch = length / count
  const shoe = new Parts()
  shoe.box(0x584f42, 0, 0, 0, pitch - 0.007, 0.064, 0.67)
  shoe.box(0x756554, 0.008, 0.042, 0, 0.048, 0.035, 0.666)
  for (const s of [-1, 1]) {
    shoe.box(TT, 0.065 * s, 0.038, 0, 0.021, 0.019, 0.67)
    shoe.box(G, 0, -0.065, 0.205 * s, pitch, 0.074, 0.062)
    shoe.pin(S, pitch * 0.5, -0.049, 0.21 * s, 0.043, 0.088, 8)
    shoe.pin(TT, pitch * 0.5, -0.049, 0.23 * s, 0.024, 0.065, 6)
  }
  const shoes = new T.InstancedMesh(shoe.build(), mat, 2 * count)
  shoes.castShadow = shoes.receiveShadow = true
  shoes.frustumCulled = false
  shoes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(shoes)
  const wheels: T.Group[] = []
  for (const side of [-1, 1]) {
    const z = side * 1.155
    bed.plate(
      0x363837,
      z,
      0.424,
      [
        [-1.63, 0.38],
        [-1.25, 0.25],
        [1.33, 0.25],
        [1.7, 0.47],
        [1.47, 0.65],
        [1.05, 0.77],
        [-1.05, 0.77],
        [-1.45, 0.63],
      ],
      0.036
    )
    bed.box(TT, 0, 0.35, z, 2.7, 0.11, 0.469, 0.01)
    bed.box(K, 0, 0.56, z + side * 0.208, 2.22, 0.21, 0.055, 0.017)
    for (let n = 0; n < 7; n++) {
      const x = -1.155 + n * 0.385
      bed.pin(K, x, 0.333, z, 0.145, 0.473)
      bed.pin(S, x, 0.333, z, 0.101, 0.49)
      bed.pin(TT, x, 0.333, z, 0.054, 0.52, 8)
    }
    for (const end of [-1, 1]) {
      const w = node(root, end * half, 0.5, z)
      const wheel = new Parts()
      wheel.pin(0x383732, 0, 0, 0, 0.344, 0.379, 32)
      wheel.pin(0x665a48, 0, 0, 0, 0.308, 0.415, 32)
      wheel.pin(0x342f28, 0, 0, 0, 0.268, 0.427, 28)
      wheel.pin(0x554d40, 0, 0, 0, 0.186, 0.46, 24)
      wheel.pin(0x312f29, 0, 0, 0, 0.124, 0.502)
      for (let n = 0; n < 16; n++) {
        const a = (PI * n) / 8,
          x = Math.cos(a),
          y = Math.sin(a)
        if (end < 0) wheel.box(TT, x * 0.354, y * 0.354, 0, 0.055, 0.073, 0.31, 0, a)
        if (n % 2 === 0) wheel.pin(A, x * 0.15, y * 0.15, side * 0.237, 0.017, 0.04, 6)
      }
      wheel.finish(w, mat)
      wheels.push(w)
      bed.pin(S, 1.02 * end, 0.689, z, 0.122, 0.35)
      bed.pin(G, 1.02 * end, 0.689, z, 0.079, 0.42)
      bed.box(G, end * 0.88, 0.55, z + side * 0.247, 0.32, 0.144, 0.03)
    }
  }
  bed.finish(root, mat)
  const tr = new T.Object3D()
  let lastL = NaN,
    lastR = NaN
  return (left: number, right: number) => {
    if (lastL === left && lastR === right) return
    lastL = left
    lastR = right
    for (let side = 0; side < 2; side++) {
      const travel = side === 0 ? left : right
      wheels[side * 2].rotation.z = wheels[side * 2 + 1].rotation.z = -travel / 0.348
      for (let i = 0; i < count; i++) {
        let s = T.MathUtils.euclideanModulo(i * pitch + travel, length)
        let x: number, y: number, a: number
        if (s < half * 2) {
          x = s - half
          y = 0.5 + pathR
          a = 0
        } else if ((s -= half * 2) < PI * pathR) {
          a = -s / pathR
          x = half - Math.sin(a) * pathR
          y = 0.5 + Math.cos(a) * pathR
        } else if ((s -= PI * pathR) < 2 * half) {
          a = -PI
          x = half - s
          y = 0.5 - pathR
        } else {
          a = -PI - (s - 2 * half) / pathR
          x = -half - Math.sin(a) * pathR
          y = 0.5 + Math.cos(a) * pathR
        }
        tr.position.set(x, y, side === 0 ? -1.155 : 1.155)
        tr.rotation.z = a
        tr.updateMatrix()
        shoes.setMatrixAt(i + side * count, tr.matrix)
      }
    }
    shoes.instanceMatrix.needsUpdate = true
  }
}
function upper(house: T.Group, mat: T.Material) {
  const b = new Parts()
  // Cab floor, turntable, rounded counterweight and deck covers.
  b.box(K, -0.42, 1.182, 0, 4.05, 0.234, 2.744, 0.088)
  b.box(Y, -0.245, 1.31, 0, 3.827, 0.128, 2.75, 0.055)
  b.box(G, -1.159, 1.78, 0, 2.203, 1.021, 2.661, 0.118)
  b.box(Y, -2.1, 1.754, 0, 1.17, 1.22, 2.796, 0.26)
  b.box(Y, -2.16, 1.785, 0, 0.998, 0.98, 2.79, 0.21)
  for (const side of [-1, 1]) {
    b.box(D, -2.061, 1.601, side * 1.397, 0.594, 0.012, 0.009)
    b.box(B, -2.121, 2.063, side * 1.397, 0.262, 0.107, 0.014)
    b.box(0xf0eada, -2.121, 2.063, side * 1.407, 0.223, 0.072, 0.008)
    for (let i = 0; i < 5; i++)
      b.box(K, -2.19 + i * 0.035, 2.063, side * 1.416, 0.016, 0.045, 0.007, 0, 0.33)
    for (const k of [-1, 1]) {
      b.pin(D, -2.061 + k * 0.29, 1.573, side * 1.397, 0.027, 0.011, 12)
      b.pin(K, -2.061 + k * 0.29, 1.573, side * 1.404, 0.017, 0.011, 6)
    }
  }
  // Recessed black identification stripe across counterweight.
  b.box(K, -2.401, 1.875, 0, 0.61, 0.489, 2.428, 0.142)
  b.box(Y, -1.046, 1.825, 0.902, 1.044, 0.991, 0.932, 0.076)
  b.box(G, -1.029, 1.837, 1.375, 1.035, 0.79, 0.037, 0.017)
  b.box(K, -1.029, 1.957, 1.396, 0.908, 0.411, 0.02, 0.008)
  for (let i = 0; i < 8; i++)
    b.box(0x555957, -1.02, 1.78 + i * 0.048, 1.412, 0.894, 0.014, 0.026, 0, 0, -0.29)
  for (const s of [-1, 1]) {
    b.box(K, -2.16, 1.271, s * 1.18, 0.591, 0.056, 0.155)
    b.box(B, -2.632, 1.623, s * 1.07, 0.124, 0.155, 0.29, 0.043)
    b.box(0xa51e12, -2.705, 1.623, s * 1.07, 0.031, 0.109, 0.154, 0.01)
    b.box(0xff7c13, -2.706, 1.623, s * 1.202, 0.028, 0.103, 0.071, 0.01)
    b.box(G, -2.052, 2.358, s * 0.87, 0.38, 0.019, 0.46)
    for (let i = 0; i < 7; i++) b.box(K, -2.202 + i * 0.048, 2.371, s * 0.87, 0.023, 0.011, 0.38)
  }
  // Opposite-side fuel tank and service access doors.
  b.box(Y, -0.31, 1.778, -0.902, 2.51, 0.923, 0.934, 0.078)
  b.box(G, 1.293, 1.607, -0.897, 0.594, 0.535, 0.93, 0.06)
  b.box(Y, 1.296, 1.851, -0.89, 0.615, 0.103, 0.938, 0.029)
  for (let i = 0; i < 3; i++) {
    const x = 0.519 - i * 0.828
    b.box(D, x, 1.78, -1.367, 0.792, 0.822, 0.023, 0.01)
    b.box(Y, x, 1.78, -1.381, 0.777, 0.796, 0.015)
    b.box(K, x + 0.22, 1.917, -1.393, 0.15, 0.067, 0.022)
    b.box(S, x + 0.22, 1.919, -1.411, 0.073, 0.028, 0.028)
  }
  for (let i = 0; i < 7; i++) b.box(B, -1.137, 1.536 + i * 0.067, -1.399, 0.594, 0.032, 0.021)
  b.box(G, -1.292, 2.391, -0.135, 1.216, 0.145, 1.22, 0.071)
  for (let i = 0; i < 12; i++) b.box(K, -1.731 + i * 0.072, 2.465, -0.14, 0.039, 0.008, 0.854)
  b.cyl(K, [-1.725, 2.343, -0.763], [-1.725, 2.77, -0.763], 0.108)
  b.cyl(G, [-1.725, 2.709, -0.763], [-1.725, 2.767, -0.763], 0.124)
  b.tube(K, 0.072, [
    [-1.725, 2.77, -0.763],
    [-1.725, 2.968, -0.763],
    [-1.785, 3.047, -0.763],
    [-1.934, 3.084, -0.763],
  ])
  b.cyl(B, [-1.934, 3.084, -0.763], [-1.948, 3.088, -0.763], 0.071)
  b.cyl(G, [-1.198, 2.377, 0.665], [-1.198, 2.698, 0.665], 0.129)
  b.cyl(K, [-1.198, 2.615, 0.665], [-1.198, 2.714, 0.665], 0.159)
  b.cyl(B, [0.361, 2.207, -0.946], [0.361, 2.29, -0.946], 0.1)
  // Guards and maintenance rails.
  for (const x of [-1.4, -0.63, 0.68]) {
    b.cyl(K, [x, 2.22, -1.222], [x, 2.902, -1.222], 0.025)
  }
  b.tube(
    K,
    0.026,
    [
      [-1.623, 2.31, -1.222],
      [-1.623, 2.824, -1.222],
      [-1.55, 2.909, -1.222],
      [-0.6, 2.909, -1.222],
      [0.62, 2.909, -1.222],
      [0.746, 2.817, -1.222],
      [0.756, 2.209, -1.222],
    ],
    24
  )
  b.cyl(G, [-1.623, 2.597, -1.222], [0.756, 2.597, -1.222], 0.019)
  for (const z of [-0.216, 0.216]) {
    b.plate(
      Y,
      z,
      0.106,
      [
        [-0.139, 1.32],
        [0.356, 1.683],
        [0.551, 1.692],
        [1.161, 1.324],
      ],
      0.024
    )
    b.pin(G, 0.45, 1.5, z, 0.128, 0.215)
    b.pin(A, 0.45, 1.5, z, 0.087, 0.255)
  }
  for (const z of [-0.382, 0.382]) {
    b.pin(Y, 1.126, 1.391, z, 0.118, 0.186)
    b.pin(G, 1.126, 1.391, z, 0.083, 0.216)
  }
  b.box(K, 1.508, 1.523, -0.915, 0.143, 0.174, 0.486, 0.02)
  b.box(0xfff2bc, 1.588, 1.525, -0.915, 0.023, 0.127, 0.418)
  b.finish(house, mat)
  label(house, 'STRATA', [-2.711, 1.89, 0], 1.56, 0.345, [0, -PI / 2, 0], true)
  label(house, 'EX-220', [-1.02, 1.571, 1.401], 0.84, 0.235, Z, true)
  label(house, 'EX-220', [0.083, 1.759, -1.408], 1.23, 0.257, [0, PI, 0])
}
function cabMonitor(house: T.Group) {
  const screen = document.createElement('canvas')
  screen.width = 256
  screen.height = 384
  const ctx = screen.getContext('2d')!
  const map = new T.CanvasTexture(screen)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const monitor = new T.Mesh(
    new T.PlaneGeometry(0.195, 0.293),
    new T.MeshBasicMaterial({ map, toneMapped: false })
  )
  monitor.rotation.y = -PI / 2 - 0.31
  monitor.position.set(1.26, 2.165, 1.2)
  house.add(monitor)
  let prev = ''
  return (boom: number, stick: number, curl: number, fill: number, cockpit: boolean) => {
    monitor.visible = cockpit
    if (!cockpit) return
    const reach = 0.45 + 4.5 * Math.cos(boom) + 3 * Math.cos(stick) + 1.25 * Math.cos(curl)
    const height = 1.5 + 4.5 * Math.sin(boom) + 3 * Math.sin(stick) + 1.25 * Math.sin(curl)
    const f = Math.round(fill * 100)
    const nums = [reach.toFixed(1), height.toFixed(1)]
    const key = [f, ...nums].join('-')
    if (prev === key) return
    prev = key
    ctx.fillStyle = '#112126'
    ctx.fillRect(0, 0, 256, 384)
    ctx.fillStyle = '#f1bd2b'
    ctx.fillRect(0, 0, 256, 47)
    ctx.font = 'italic 900 30px Arial'
    ctx.fillStyle = '#142330'
    ctx.fillText('STRATA', 10, 35)
    ctx.font = 'bold 20px monospace'
    ctx.fillText('EX-220', 162, 32)
    for (const [stroke, fraction] of [
      ['#3a5256', 1],
      ['#44dcb7', fill],
    ] as const) {
      ctx.beginPath()
      ctx.lineWidth = 17
      ctx.strokeStyle = stroke
      ctx.arc(128, 158, 82, PI * 0.809, PI * (0.809 + 1.382 * fraction))
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fafbf9'
    ctx.font = '700 46px Arial'
    ctx.fillText(f + '%', 128, 171)
    ctx.font = '600 20px Arial'
    ctx.fillStyle = '#b0ccc6'
    ctx.fillText('LOAD', 128, 201)
    for (let j = 0; j < 2; j++) {
      const x = 66 + j * 124
      ctx.fillStyle = '#243c42'
      ctx.fillRect(x - 57, 234, 114, 93)
      ctx.font = '600 21px Arial'
      ctx.fillStyle = '#a2bbb9'
      ctx.fillText(j ? 'HEIGHT' : 'REACH', x, 266)
      ctx.font = 'bold 32px Arial'
      ctx.fillStyle = '#f0f8ee'
      ctx.fillText(nums[j] + 'm', x, 307)
    }
    ctx.font = '600 20px Arial'
    ctx.fillStyle = '#5bd7bb'
    ctx.fillText('●   SYSTEM   READY', 128, 363)
    ctx.textAlign = 'left'
    map.needsUpdate = true
  }
}
function cabin(house: T.Group, mat: T.Material) {
  const b = new Parts(),
    glass = new Parts()
  const cab = node(house, 0.47, 2.63, 0.91)
  b.box(K, 0.588, 1.452, 0.915, 1.992, 0.184, 0.961, 0.044)
  b.box(B, -0.352, 2.271, 0.915, 0.12, 1.692, 0.984, 0.042)
  b.box(G, 0.48, 3.073, 0.911, 1.824, 0.137, 1.058, 0.048)
  b.box(K, 0.341, 3.156, 0.91, 1.157, 0.074, 0.823, 0.03)
  b.box(0x475252, 0.584, 3.196, 0.91, 0.608, 0.025, 0.608)
  for (const z of [0.431, 1.401]) {
    const out = z > 0.8
    b.plate(
      G,
      z,
      0.054,
      [
        [-0.386, 1.477],
        [1.535, 1.477],
        [1.538, 1.722],
        [-0.342, 1.986],
      ],
      0.016
    )
    b.plate(K, z, 0.082, [
      [-0.373, 1.619],
      [-0.37, 3.084],
      [-0.033, 3.084],
      [-0.169, 1.974],
    ])
    b.plate(B, z, 0.069, [
      [1.31, 3.089],
      [1.381, 3.089],
      [1.586, 1.711],
      [1.513, 1.694],
    ])
    b.plate(G, z, 0.036, [
      [0.914, 1.76],
      [0.789, 3.057],
      [0.836, 3.057],
      [0.968, 1.767],
    ])
    glass.plate(0x7db1bd, z, 0.011, [
      [-0.319, 1.843],
      [-0.23, 3.03],
      [1.343, 3.03],
      [1.547, 1.721],
    ])
    b.box(K, 0.337, 2.529, z, 0.987, 0.031, 0.037)
    b.box(K, 0.799, 1.756, z, 0.305, 0.046, 0.061, 0, -0.132)
    if (out) {
      b.box(K, -0.092, 2.156, 1.453, 0.125, 0.239, 0.047, 0.016)
      b.box(A, -0.085, 2.173, 1.481, 0.039, 0.122, 0.03)
      b.box(0x171e21, 0.493, 1.679, 1.448, 1.039, 0.268, 0.022, 0, -0.079)
      b.tube(H, 0.018, [
        [1.013, 1.633, 1.429],
        [1.006, 1.733, 1.54],
        [0.996, 2.098, 1.54],
        [0.98, 2.273, 1.521],
        [0.96, 2.299, 1.426],
      ])
      b.tube(K, 0.026, [
        [-0.51, 1.326, 1.32],
        [-0.494, 1.559, 1.52],
        [-0.482, 2.308, 1.52],
        [-0.478, 2.418, 1.49],
        [-0.4, 2.433, 1.346],
      ])
      b.box(G, 0.457, 1.223, 1.469, 1.139, 0.058, 0.225, 0.014)
      for (let i = 0; i < 15; i++) b.box(S, -0.053 + i * 0.071, 1.261, 1.476, 0.029, 0.013, 0.149)
    }
  }
  const tilt = 0.147
  glass.box(0x81b7c8, 1.45, 2.386, 0.91, 0.011, 1.329, 0.942, 0, tilt)
  b.box(K, 1.536, 1.77, 0.915, 0.068, 0.062, 1.014, 0, tilt)
  b.box(K, 1.553, 1.566, 0.915, 0.105, 0.383, 1.016, 0.032)
  b.cyl(B, [1.421, 2.953, 0.501], [1.561, 1.895, 0.506], 0.011)
  b.cyl(G, [1.444, 2.972, 0.517], [1.573, 2.12, 0.552], 0.009)
  b.cyl(G, [1.429, 2.961, 0.51], [1.369, 3.044, 0.49], 0.016)
  b.cyl(K, [1.502, 2.465, 0.507], [1.525, 2.467, 0.541], 0.017)
  b.box(K, 1.302, 3.093, 0.899, 0.249, 0.11, 1.096, 0.035)
  for (const z of [0.578, 1.23]) {
    b.box(G, 1.361, 3.153, z, 0.157, 0.132, 0.256, 0.028)
    b.box(0xe7f6fa, 1.447, 3.153, z, 0.02, 0.094, 0.219)
    for (let i = 0; i < 4; i++) b.box(A, 1.46, 3.153, z - 0.072 + i * 0.048, 0.009, 0.091, 0.007)
  }
  b.tube(B, 0.019, [
    [1.156, 3.052, 1.357],
    [1.213, 3.051, 1.68],
    [1.419, 2.966, 1.707],
    [1.424, 2.774, 1.707],
  ])
  b.box(K, 1.423, 2.766, 1.707, 0.075, 0.31, 0.181, 0.034, 0, 0, 0.358)
  b.box(0x77979a, 1.384, 2.766, 1.723, 0.012, 0.27, 0.143, 0, 0, 0, 0.358)
  b.cyl(B, [-0.212, 3.101, 1.202], [-0.212, 3.206, 1.202], 0.091)
  b.cyl(0xff7f00, [-0.212, 3.206, 1.202], [-0.212, 3.353, 1.202], 0.073, 0.062, 16)
  // Driver's seat, consoles, pedals and indicator cluster.
  b.box(G, 0.257, 1.699, 0.918, 0.491, 0.36, 0.493, 0.037)
  b.box(K, 0.259, 2.173, 0.918, 0.151, 0.743, 0.513, 0.059, 0.083)
  b.box(G, 0.223, 2.573, 0.918, 0.112, 0.221, 0.352, 0.044)
  b.box(0x40464a, 0.474, 1.93, 0.918, 0.556, 0.129, 0.497, 0.061)
  for (const z of [0.597, 1.241]) {
    b.box(K, 0.574, 1.939, z, 0.687, 0.293, 0.158, 0.034)
    b.box(G, 0.48, 2.133, z, 0.474, 0.116, 0.156, 0.042)
    b.box(G, 0.827, 2.036, z, 0.29, 0.103, 0.218, 0.031)
    for (let i = 0; i < 4; i++)
      b.cyl(
        K,
        [0.825, 2.079 + i * 0.026, z],
        [0.825, 2.107 + i * 0.026, z],
        0.093 - 0.011 * i,
        0.075 - 0.013 * i
      )
    b.cyl(B, [0.825, 2.16, z], [0.851, 2.337, z], 0.025)
    b.box(G, 0.85, 2.29, z, 0.099, 0.163, 0.084, 0.038, -0.126)
    b.cyl(0xc35322, [0.81, 2.311, z], [0.791, 2.311, z], 0.019)
    b.cyl(A, [1.271, 1.543, z * 0.4 + 0.546], [1.198, 1.99, z * 0.4 + 0.546], 0.015)
    b.cyl(B, [1.198, 1.941, z * 0.4 + 0.546], [1.167, 2.074, z * 0.4 + 0.546], 0.03)
  }
  b.box(K, 1.306, 2.165, 1.215, 0.079, 0.341, 0.228, 0.021, 0, 0, -0.31)
  b.cyl(G, [1.35, 2.12, 1.22], [1.49, 2.12, 1.391], 0.024)
  const display = cabMonitor(house)
  b.finish(house, mat)
  label(house, 'STRATA', [0.503, 1.681, 1.464], 0.863, 0.211, [0, 0, -0.079], true)
  const windows = glass.finish(
    house,
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      roughness: 0.16,
      metalness: 0.36,
      depthWrite: false,
    })
  )
  windows.castShadow = false
  return { cab, windows, display }
}
function makeArm(boom: T.Group, stick: T.Group, mat: T.Material) {
  const b = new Parts(),
    s = new Parts()
  const spine: XY[] = [
    [-0.124, -0.084],
    [-0.118, 0.114],
    [0.083, 0.235],
    [1.465, 1.194],
    [1.815, 1.264],
    [2.126, 1.199],
    [4.418, 0.174],
    [4.525, 0.119],
    [4.549, -0.116],
    [4.398, -0.139],
    [2.081, 0.532],
    [1.765, 0.565],
    [0.225, -0.126],
  ]
  b.plate(Y, 0, 0.424, spine, 0.024)
  b.joint(0, 0, 0.204, 0.466)
  b.joint(4.5, 0, 0.179, 0.428)
  // Duplicated reinforcement plates, welded seams and paired high pressure hoses.
  for (const sign of [-1, 1]) {
    b.plate(D, 0.219 * sign, 0.015, [
      [-0.055, 0.128],
      [1.46, 1.166],
      [1.81, 1.244],
      [2.126, 1.185],
      [4.41, 0.143],
      [4.421, 0.094],
      [2.115, 1.138],
      [1.801, 1.206],
      [1.501, 1.131],
      [0.041, 0.093],
    ])
    b.plate(L, 0.226 * sign, 0.02, [
      [0.081, 0.148],
      [1.062, 0.799],
      [1.475, 0.878],
      [1.554, 0.642],
      [1.227, 0.32],
      [0.069, -0.096],
    ])
    b.plate(L, 0.226 * sign, 0.02, [
      [3.891, 0.31],
      [4.422, 0.148],
      [4.424, -0.112],
      [3.814, 0.078],
    ])
    b.plate(
      Y,
      0.249 * sign,
      0.098,
      [
        [1.262, 0.491],
        [1.488, 0.507],
        [1.561, 0.73],
        [1.417, 0.896],
        [1.244, 0.88],
        [1.155, 0.66],
      ],
      0.016
    )
    b.pin(G, 1.341, 0.698, 0.288 * sign, 0.107, 0.081)
    b.pin(A, 1.341, 0.698, 0.396 * sign, 0.079, 0.281)
    b.pin(G, 1.341, 0.698, 0.53 * sign, 0.049, 0.044, 6)
    b.plate(
      Y,
      0.119 * sign,
      0.065,
      [
        [1.879, 1.17],
        [1.942, 1.363],
        [2.143, 1.364],
        [2.259, 1.109],
      ],
      0.016
    )
    b.pin(S, 2.049, 1.295, 0.165 * sign, 0.066, 0.053)
    for (let i = 0; i < 2; i++) {
      const z = sign * (0.229 + i * 0.063)
      b.tube(
        K,
        0.024,
        [
          [0.02, 0.269, z * 0.5],
          [0.628, 0.735, z * 0.6],
          [1.402, 1.249, z * 0.702],
          [1.777, 1.333, z],
          [2.021, 1.258, z],
          [3.889, 0.421, z * 0.707],
          [4.221, 0.285, z * 0.689],
        ],
        24
      )
      b.tube(
        G,
        0.014,
        [
          [1.607, 1.203, z],
          [2.048, 1.163, z],
          [3.832, 0.345, z],
          [4.321, 0.137, z],
        ],
        12
      )
    }
    for (let i = 0; i < 4; i++) {
      b.box(D, 2.133 + i * 0.577, 1.159 - i * 0.258, 0.246 * sign, 0.07, 0.121, 0.098, 0.006, -0.411)
    }
    b.cyl(S, [1.011, 0.978, 0.165 * sign], [1.136, 1.066, 0.165 * sign], 0.066, 0.066, 8)
  }
  b.finish(boom, mat)
  label(boom, 'STRATA', [2.908, 0.586, 0.216], 1.166, 0.308, [0, 0, -0.348])
  label(boom, 'STRATA', [2.908, 0.586, -0.216], 1.166, 0.308, [0, PI, 0.348])
  s.plate(
    Y,
    0,
    0.314,
    [
      [-0.601, 0.051],
      [-0.579, 0.226],
      [-0.229, 0.286],
      [0.874, 0.262],
      [2.902, 0.109],
      [3.034, 0.019],
      [2.99, -0.109],
      [0.784, -0.226],
      [-0.056, -0.21],
    ],
    0.024
  )
  s.joint(-0.452, 0.131, 0.143, 0.404)
  s.joint(0, 0, 0.186, 0.516)
  s.joint(3, 0, 0.118, 0.417)
  s.joint(2.553, 0.051, 0.114, 0.46)
  for (const sign of [-1, 1]) {
    s.plate(L, 0.166 * sign, 0.018, [
      [1.899, -0.128],
      [2.312, 0.129],
      [2.898, 0.107],
      [2.938, -0.103],
    ])
    s.plate(
      Y,
      0.112 * sign,
      0.054,
      [
        [0.13, 0.252],
        [0.204, 0.427],
        [0.336, 0.442],
        [0.467, 0.233],
      ],
      0.018
    )
    s.pin(S, 0.269, 0.376, 0.158 * sign, 0.074, 0.11)
    s.tube(B, 0.019, [
      [-0.368, 0.252, 0.222 * sign],
      [0.009, 0.323, 0.247 * sign],
      [0.58, 0.251, 0.21 * sign],
      [1.936, 0.158, 0.182 * sign],
      [2.26, 0.077, 0.184 * sign],
    ])
    s.cyl(S, [1.56, 0.189, 0.191 * sign], [1.827, 0.171, 0.191 * sign], 0.03)
    s.box(K, 1.026, -0.009, 0.159 * sign, 0.334, 0.218, 0.014, 0, -0.03)
    for (let n = 0; n < 3; n++)
      s.box(L, 0.915 + 0.101 * n, -0.004, 0.17 * sign, 0.057, 0.157, 0.015, 0, 0.44)
  }
  s.finish(stick, mat)
}
function bucketShell(bucket: T.Group, mat: T.Material) {
  // The cavity opens towards -Y in bucket space. At -pi the lip faces the machine.
  const p = new Parts()
  const profile: XY[] = [
    [-0.091, -0.016],
    [-0.173, 0.107],
    [-0.175, 0.434],
    [-0.114, 0.594],
    [0.046, 0.728],
    [0.274, 0.774],
    [0.457, 0.744],
    [1.031, 0.217],
    [1.092, 0.047],
    [0.964, 0.004],
  ]
  const curve: XY[] = [
    [-0.083, 0.047],
    [-0.142, 0.167],
    [-0.145, 0.398],
    [-0.115, 0.511],
    [-0.027, 0.617],
    [0.085, 0.694],
    [0.226, 0.731],
    [0.374, 0.726],
    [0.459, 0.689],
    [1.021, 0.151],
    [1.078, 0.058],
  ]
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i - 1],
      [x2, y2] = curve[i]
    p.box(
      i === 9 ? 0x695445 : 0x534638,
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      0,
      Math.hypot(x2 - x1, y2 - y1) + 0.02,
      0.077,
      1.332,
      0,
      Math.atan2(y2 - y1, x2 - x1)
    )
  }
  for (const sign of [-1, 1]) {
    p.plate(0x4a4034, 0.659 * sign, 0.071, profile, 0.011)
    p.plate(
      S,
      0.694 * sign,
      0.024,
      [
        [0.162, 0.061],
        [0.216, 0.153],
        [1.005, 0.19],
        [1.09, 0.041],
      ],
      0.008
    )
    p.plate(
      TT,
      0.71 * sign,
      0.036,
      [
        [0.745, 0.112],
        [0.928, 0.218],
        [1.16, 0.053],
        [1.066, -0.044],
      ],
      0.01
    )
    for (let i = 0; i < 4; i++) p.pin(0x75695c, 0.298 + i * 0.193, 0.101, 0.72 * sign, 0.028, 0.055, 6)
    p.plate(
      0x52483f,
      0.224 * sign,
      0.09,
      [
        [-0.067, -0.088],
        [0.124, -0.095],
        [0.168, 0.418],
        [0.112, 0.501],
        [-0.104, 0.475],
        [-0.179, 0.127],
      ],
      0.021
    )
    p.pin(S, 0.021, 0.416, 0.197 * sign, 0.097, 0.21)
    p.pin(A, 0.021, 0.416, 0.298 * sign, 0.062, 0.047, 8)
    p.pin(A, 0, 0, 0.292 * sign, 0.061, 0.076, 8)
  }
  p.box(0x827466, 1.022, 0.101, 0, 0.162, 0.119, 1.393, 0.019, -0.439)
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.303
    p.plate(
      0x504337,
      z,
      0.159,
      [
        [0.802, 0.207],
        [1.073, 0.01],
        [1.173, 0.012],
        [1.119, 0.14],
        [0.875, 0.267],
      ],
      0.01
    )
    p.plate(
      0x8a8174,
      z,
      0.123,
      [
        [1.074, -0.021],
        [1.244, -0.028],
        [1.241, 0.017],
        [1.101, 0.097],
      ],
      0.009
    )
    p.box(0x6d6052, 0.702, 0.532, z, 0.652, 0.049, 0.116, 0, -0.768)
  }
  p.finish(bucket, mat)
  const soil = new Parts()
  soil.add(new T.SphereGeometry(0.5, 16, 12), 0x83502b)
  const mound = soil.finish(bucket, mat)
  const lumps = new Parts()
  for (let n = 0; n < 31; n++) {
    const x = Math.sin(n * 135.17),
      z = Math.cos(n * 3.6413)
    const r = 0.047 + 0.031 * Math.sin(n * 7),
      g = new T.DodecahedronGeometry(r)
    lumps.add(g, [0x74462b, 0x88562c, 0x5f3e24][n % 3]!, [
      x * 0.378,
      -0.47 * Math.sqrt(Math.max(0, 1 - x * x * 0.57 - z * z * 0.54)),
      z * 0.357,
    ])
  }
  lumps.finish(mound, mat)
  return (fill: number) => {
    mound.visible = fill > 0.001
    mound.scale.set(0.48 + fill * 0.618, 0.35 + fill * 0.441, 0.64 + fill * 0.758)
    mound.position.set(0.359 + fill * 0.039, 0.447 - fill * 0.227, 0)
  }
}
function ram(parent: T.Group, mat: T.Material, span: number, radius: number) {
  const barrel = new Parts(),
    rod = new Parts()
  const hard = new T.MeshStandardMaterial({ metalness: 0.52, roughness: 0.198, color: 0xc4c9cf })
  barrel.cyl(Y, [0, -span / 2, 0], [0, span / 2, 0], radius, radius, 20)
  for (const s of [-1, 1]) {
    barrel.cyl(G, [0, span * 0.427 * s, 0], [0, span * 0.496 * s, 0], radius * 1.07, radius * 1.07, 18)
    barrel.cyl(D, [0, span * 0.402 * s, 0], [0, span * 0.429 * s, 0], radius * 1.13, radius * 1.13, 18)
  }
  barrel.cyl(S, [radius, span * -0.441, 0], [radius, span * 0.427, 0], 0.014)
  barrel.pin(Y, 0, -span * 0.5, 0, radius * 1.22, radius * 1.88)
  barrel.pin(K, 0, -span * 0.5, 0, radius * 0.7, radius * 2.2)
  barrel.pin(A, 0, -span * 0.5, 0, radius * 0.47, radius * 2.35, 8)
  const can = barrel.finish(parent, mat)
  rod.cyl(H, [0, -0.5, 0], [0, 0.5, 0], radius * 0.63, radius * 0.63, 20)
  const piston = rod.finish(parent, hard)
  const mid = new T.Vector3(),
    delta = new T.Vector3()
  return (base: T.Vector3, tip: T.Vector3) => {
    const len = tip.distanceTo(base)
    delta.subVectors(tip, base).normalize()
    const ext = Math.min(span, len - 0.08)
    mid.copy(base).addScaledVector(delta, ext)
    can.position.lerpVectors(base, mid, 0.5)
    can.rotation.z = Math.atan2(delta.y, delta.x) - PI / 2
    can.scale.y = ext / span
    piston.position.lerpVectors(mid, tip, 0.5)
    piston.rotation.z = can.rotation.z
    piston.scale.y = len - ext
  }
}
function beam(parent: T.Group, mat: T.Material, twin: boolean) {
  const parts = new Parts()
  for (const sign of twin ? [-1, 1] : [0]) {
    const z = sign * 0.24
    parts.box(Y, 0, 0, z, 0.118, 1, sign === 0 ? 0.231 : 0.054, 0.021)
    if (sign === 0) parts.box(G, 0, 0, z, 0.123, 0.76, 0.149)
  }
  const mesh = parts.finish(parent, mat)
  return (a: T.Vector3, b: T.Vector3) => {
    align(mesh, a, b)
    mesh.scale.y = a.distanceTo(b)
  }
}
// Two flexible lines bend around each pivot. Reuse the same rings and index
// buffer; only recompute their positions when the relative joint angle changes.
function hosePair(parent: T.Group, points: XY[], joint: XY, width: number) {
  const sides = 7,
    rings = 16
  const meshData = new T.BufferGeometry()
  const coords = new T.BufferAttribute(new Float32Array((rings + 1) * sides * 2 * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(coords.count * 3), 3)
  const indices: number[] = []
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < sides; j++) {
        const a = (k * (rings + 1) + i) * sides,
          b = a + j,
          c = a + ((j + 1) % sides)
        indices.push(b, c, b + sides, b + sides, c, c + sides)
      }
  meshData.setAttribute('position', coords).setAttribute('normal', normals)
  meshData.setIndex(indices)
  const rubber = new T.Mesh(meshData, new T.MeshStandardMaterial({ color: 0x17181a, roughness: 0.66 }))
  rubber.frustumCulled = false
  parent.add(rubber)
  const [p0, p1, p2, p3] = points.map((p) => new T.Vector2(...p))
  const origin = new T.Vector2(...joint)
  const line = new T.CubicBezierCurve(p0, p1, p2.clone(), p3.clone())
  const center = new T.Vector2(),
    tangent = new T.Vector2()
  const ring = Array.from({ length: sides }, (_, j) => [
    Math.cos((j * 2 * PI) / sides),
    Math.sin((j * 2 * PI) / sides),
  ])
  let prev = NaN
  return (angle: number) => {
    if (angle === prev) return
    prev = angle
    line.v2.copy(p2).add(origin).rotateAround(origin, angle)
    line.v3.copy(p3).add(origin).rotateAround(origin, angle)
    for (let i = 0; i <= rings; i++) {
      line.getPoint(i / rings, center)
      line.getTangent(i / rings, tangent)
      for (let j = 0; j < sides; j++) {
        const [c, s] = ring[j]
        const x = -tangent.y * c,
          y = tangent.x * c
        for (let k = 0; k < 2; k++) {
          const n = (i + k * (rings + 1)) * sides + j
          coords.setXYZ(n, center.x + 0.025 * x, center.y + 0.025 * y, (2 * k - 1) * width + 0.025 * s)
          normals.setXYZ(n, x, y, s)
        }
      }
    }
    coords.needsUpdate = normals.needsUpdate = true
  }
}
export function makeMachine() {
  const root = new T.Group(),
    house = node(root),
    mat = paintSurface()
  const drive = tracks(root, mat)
  upper(house, mat)
  const { cab, windows, display } = cabin(house, mat)
  const boom = node(house, 0.45, 1.5),
    stick = node(boom, 4.5),
    bucket = node(stick, 3)
  makeArm(boom, stick, mat)
  const feed = hosePair(
    house,
    [
      [-0.416, 1.361],
      [-0.538, 2.343],
      [0.025, 0.524],
      [0.64, 0.742],
    ],
    [0.45, 1.5],
    0.138
  )
  const returnLine = hosePair(
    boom,
    [
      [4.06, 0.343],
      [4.739, 0.077],
      [-0.755, 0.742],
      [0.022, 0.306],
    ],
    [4.5, 0],
    0.208
  )
  const setFill = bucketShell(bucket, mat)
  const boomRod1 = ram(house, mat, 1.098, 0.092),
    boomRod2 = ram(house, mat, 1.098, 0.092)
  const stickRod = ram(boom, mat, 1.666, 0.097),
    bucketRod = ram(stick, mat, 1.361, 0.092)
  const rock = beam(stick, mat, true),
    link = beam(stick, mat, false)
  const pivot = new Parts()
  pivot.joint(0, 0, 0.095, 0.559)
  const pivotMesh = pivot.finish(stick, mat)
  const rot = (x: number, y: number, z: number, a: number) =>
    V(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z)
  function pose(
    boomA: number,
    stickA: number,
    bucketA: number,
    left: number,
    right: number,
    cockpit: boolean,
    fill: number
  ) {
    const sa = stickA - boomA,
      ba = bucketA - stickA
    boom.rotation.z = boomA
    stick.rotation.z = sa
    bucket.rotation.z = ba
    feed(boomA)
    returnLine(sa)
    windows.visible = !cockpit
    display(boomA, stickA, bucketA, fill, cockpit)
    drive(left, right)
    setFill(T.MathUtils.clamp(fill, 0, 1))
    const pin = rot(1.341, 0.698, 0.382, boomA).add(boom.position)
    boomRod1(V(1.126, 1.391, 0.382), pin)
    pin.z = -0.382
    boomRod2(V(1.126, 1.391, -0.382), pin)
    stickRod(V(2.049, 1.295, 0), rot(-0.452, 0.131, 0, sa).add(stick.position))
    // Intersection of two equal-length links determines the live bucket rocker.
    const a = V(2.553, 0.051, 0),
      b = rot(0.021, 0.416, 0, ba).add(bucket.position)
    const d = b.distanceTo(a),
      h = Math.sqrt(Math.max(0.0001, 0.485 ** 2 - (d * d) / 4))
    const c = pivotMesh.position
      .lerpVectors(a, b, 0.5)
      .addScaledVector(V(a.y - b.y, b.x - a.x, 0).normalize(), h)
    rock(a, c)
    link(b, c)
    bucketRod(V(0.269, 0.376, 0), c)
  }
  pose(0.35, -1.3, -2.1, 0, 0, false, 0)
  return { root, house, cab, pose }
}
