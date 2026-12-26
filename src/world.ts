import * as T from 'three'
import { makeForest } from './worldForest'
import { siteEquipment } from './worldSite'

// One sequence per subsystem so changing the tree count never moves the rocks.
export function randomSequence(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

function hash(x: number, z: number) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = T.MathUtils.smoothstep(x - i, 0, 1),
    v = T.MathUtils.smoothstep(z - j, 0, 1)
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(i, j), hash(i + 1, j), u),
    T.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u),
    v
  )
}

// The first metres outside the dig area stay flush with the editable grid.
// Beyond the haul road, cut banks give way to foothills and a distant ridge.
function height(x: number, z: number) {
  const d = Math.hypot(x, z)
  if (d < 38) return 0
  const ramp = T.MathUtils.smoothstep
  const cuts = ramp(d + noise(x * 0.13, z * 0.13) * 4, 40, 49) * (0.6 + noise(x * 0.06, z * 0.06) * 1.8)
  const hills = ramp(d, 49, 85) * (noise(x * 0.038, z * 0.038) * 4 + noise(x * 0.1, z * 0.1) * 1.1)
  const range = ramp(d, 74, 156) * (noise(x * 0.017, z * 0.017) * 17 + noise(x * 0.045, z * 0.045) * 3)
  return cuts + hills + range + ramp(d, 40, 46) * noise(x * 0.39, z * 0.39) * 0.7
}

function terrain(scene: T.Scene, ground: T.Material) {
  const p: number[] = [],
    uv: number[] = [],
    ix: number[] = [],
    colors: number[] = []
  const side = 96,
    stride = side * 4
  const white = new T.Color(1, 1, 1)
  const olive = new T.Color(0.082, 0.3, 0.114)
  const mountain = new T.Color(0.065, 0.31, 0.62)
  const color = new T.Color()
  // Homothetic square rings near the site; circular rings in the distance.
  const rings = [25, 29, 33]
  for (let d = 34; d < 190; d += d < 56 ? 0.65 : d < 95 ? 1.65 : 3.5) rings.push(d)
  for (let row = 0; row < rings.length; row++) {
    const r = rings[row]
    for (let i = 0; i < stride; i++) {
      const s = ((i % side) / side) * 2 - 1,
        q = Math.floor(i / side)
      const u = [1, -s, -1, s][q],
        v = [s, 1, -s, -1][q]
      const f = r * T.MathUtils.lerp(1, 1 / Math.hypot(u, v), T.MathUtils.smoothstep(r, 24, 49))
      const x = f * u,
        z = f * v,
        d = Math.hypot(x, z)
      p.push(x, height(x, z), z)
      uv.push(x / 4, z / 4)
      const brush = noise(x * 0.21, z * 0.21)
      const band = T.MathUtils.smoothstep(d + brush * 9, 44, 56)
      color
        .copy(white)
        .lerp(olive, band)
        .lerp(mountain, T.MathUtils.smoothstep(d, 60, 103))
      color.multiplyScalar(1 + T.MathUtils.smoothstep(d, 38, 51) * (0.85 * brush - 0.53))
      colors.push(color.r, color.g, color.b)
      if (!row) continue
      const a = row * stride + i,
        b = row * stride + ((i + 1) % stride)
      ix.push(a - stride, b - stride, a, a, b - stride, b)
    }
  }
  // Match the 25 cm edge spacing and tiny surface ripples of the editable grid.
  const seam = p.length / 3
  for (let i = 0; i < stride * 2; i++) {
    const s = (i % (side * 2)) * 0.25 - 24,
      q = Math.floor(i / (side * 2))
    const x = [24, -s, -24, s][q],
      z = [s, 24, -s, -24][q]
    const y =
      Math.sin(x * 3.52 + z * 2.71) * Math.sin(x * 1.1 - z * 3.2) * 0.015 +
      Math.sin(x * 7.27 + z * 4.83) * 0.009
    const v = 1 + 0.07 * Math.sin(z * 1.75 + x * 0.5) * Math.sin(x * 1.04) + y * 3
    p.push(x, y, z)
    uv.push(x / 4, z / 4)
    colors.push(v, v, v)
    if (i % 2) continue
    const a = i / 2,
      b = (a + 1) % stride,
      k = seam + i,
      n = seam + ((i + 2) % (stride * 2))
    ix.push(k, k + 1, a, k + 1, b, a, k + 1, n, b)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  const mat = ground.clone()
  mat.vertexColors = true
  const apron = new T.Mesh(g, mat)
  apron.name = 'Cut banks and foothills'
  apron.receiveShadow = true
  scene.add(apron)
  // Place roots on actual mesh vertices. At a distance the coarse triangles
  // differ from the continuous height function, particularly along a ridge.
  const occupied = new Set<number>()
  const tint = g.getAttribute('color')
  return (x: number, z: number, h: number) => {
    const r = Math.hypot(x, z),
      sideDistance = Math.max(Math.abs(x), Math.abs(z))
    const u = x / sideDistance,
      v = z / sideDistance
    const t =
      Math.abs(u) === 1
        ? u > 0
          ? (1 + v) / 2
          : 2 + (1 - v) / 2
        : v > 0
          ? 1 + (1 - u) / 2
          : 3 + (1 + u) / 2
    let row = 0
    while (row < rings.length - 1) {
      const d = rings[row]
      const projected = d * T.MathUtils.lerp(r / sideDistance, 1, T.MathUtils.smoothstep(d, 24, 49))
      if (projected >= r) break
      row++
    }
    const col = Math.round(t * side) % stride
    const i = row * stride + col
    if (occupied.has(i)) return
    occupied.add(i)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const n = (row + j) * stride + ((col + k + stride) % stride)
        const shade = j || k ? 0.9 : 0.28
        for (let c = 0; c < 3; c++)
          tint.array[3 * n + c] = Math.max(colors[3 * n + c] * 0.21, tint.array[3 * n + c] * shade)
      }
    return { x: p[3 * i], y: p[3 * i + 1] - 0.1 * h, z: p[3 * i + 2] }
  }
}

export function makeWorld(scene: T.Scene, ground: T.Material): void {
  scene.background = new T.Color(0xc6daea)
  scene.fog = new T.FogExp2(0xd1dfee, 0.0081)
  new T.TextureLoader().load('./world/sky.webp', (sky) => {
    sky.colorSpace = T.SRGBColorSpace
    sky.mapping = T.EquirectangularReflectionMapping
    scene.background = sky
    scene.backgroundRotation.y = -0.115
    scene.backgroundIntensity = 1.18
  })
  const plant = terrain(scene, ground)
  makeForest(scene, plant, randomSequence(56123))
  siteEquipment(scene, ground, randomSequence(40038))
}
