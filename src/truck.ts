import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Finish = 'paint' | 'metal' | 'glass' | 'rubber' | 'lens'

/** Stationary three-axle tipper. The origin is under the centre of the load. */
export function makeTruck(): { root: THREE.Group; setFill: (fraction: number) => void } {
  const root = new THREE.Group()
  root.name = 'Tipper'
  const batches: Record<Finish, THREE.BufferGeometry[]> = {
    paint: [],
    metal: [],
    glass: [],
    rubber: [],
    lens: [],
  }
  // Individual panels share materials, but retain local paint, dirt and glazing colours.
  function add(g: THREE.BufferGeometry, pos: Point, hex: number, kind: Finish = 'paint') {
    const geom = g.index ? g.toNonIndexed() : g
    geom.deleteAttribute('uv')
    geom.translate(...pos)
    const p = geom.getAttribute('position')
    const c = new THREE.Color(hex)
    const rgb = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      let value = 0.8 + Math.min(1, p.getY(i) / 1.25) * 0.2
      if (kind === 'glass') value = 0.38 + 1.45 * THREE.MathUtils.smoothstep(p.getY(i), 2.05, 3.3)
      rgb[3 * i] = c.r * value
      rgb[3 * i + 1] = c.g * value
      rgb[3 * i + 2] = c.b * value
    }
    geom.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    batches[kind].push(geom)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    kind: Finish = 'paint',
    r = 0,
    rot = 0
  ) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d)
    if (rot) g.rotateZ(rot)
    add(g, [x, y, z], c, kind)
  }
  function rod(
    start: Point,
    end: Point,
    radius: number,
    c: number,
    kind: Finish = 'metal',
    sides = 10
  ) {
    const a = new THREE.Vector3(...start),
      b = new THREE.Vector3(...end)
    const axis = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(radius, radius, axis.length(), sides)
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
    )
    add(g, a.lerp(b, 0.5).toArray(), c, kind)
  }
  const black = 0x191d20,
    rubber = 0x29292a,
    frame = 0x34383b,
    steel = 0x92989a,
    chrome = 0xd5dbdf
  const white = 0xefece3,
    slate = 0x4c5355,
    edge = 0x676d6d,
    red = 0xe33624,
    amber = 0xff8b19
  const sides = [-1, 1]
  const circle = 2 * Math.PI

  // Ladder frame, axles and leaf springs
  for (const s of sides) {
    box(1.07, 0.92, 0.47 * s, 6.9, 0.29, 0.16, frame, 'metal')
    for (const x of [-1.4, 0, 3.53]) {
      box(x, 0.75, 0.61 * s, 1.13, 0.13, 0.12, black, 'metal')
      box(x, 0.68, 0.61 * s, 0.84, 0.07, 0.125, frame, 'metal')
    }
    box(-2.14, 0.69, 0.98 * s, 0.065, 0.97, 0.52, black, 'rubber')
    box(2.86, 0.62, 1.01 * s, 0.06, 0.79, 0.37, black, 'rubber')
  }
  for (const x of [-1.4, 0, 3.53]) {
    rod([x, 0.57, -1.05], [x, 0.57, 1.05], 0.117, black)
    rod([x, 0.57, -0.21], [x, 0.57, 0.21], 0.22, frame)
    for (const s of sides) {
      const wheel = (z: number, len: number, r: number, c: number, f: Finish) =>
        rod([x, 0.57, s * (z - len * 0.5)], [x, 0.57, s * (z + len * 0.5)], r, c, f, 32)
      if (x < 2) wheel(0.746, 0.29, 0.55, rubber, 'rubber')
      wheel(1.08, 0.33, 0.547, rubber, 'rubber')
      wheel(1.237, 0.052, 0.49, 0x333131, 'rubber')
      for (const radius of [0.338, 0.465])
        add(new THREE.TorusGeometry(radius, 0.012, 5, 32), [x, 0.57, s * 1.264], rubber, 'rubber')
      for (let i = 0; i < 36; i++) {
        const a = (i * circle) / 36
        const tread = new THREE.BoxGeometry(0.081, 0.042, 0.311).rotateY(0.13 * s).rotateZ(a)
        add(tread, [x - 0.549 * Math.sin(a), 0.57 + 0.549 * Math.cos(a), 1.08 * s], 0x3d3934, 'rubber')
      }
      wheel(1.255, 0.043, 0.31, steel, 'metal')
      wheel(1.277, 0.027, 0.275, 0x495052, 'metal')
      wheel(1.294, 0.022, 0.232, steel, 'metal')
      wheel(1.312, 0.075, 0.117, frame, 'metal')
      wheel(1.35, 0.027, 0.086, 0x646668, 'metal')
      for (let i = 0; i < 10; i++) {
        const a = (i * circle) / 10,
          dx = Math.cos(a),
          dy = Math.sin(a)
        const disk = (dist: number, r: number, z: number, color: number) => {
          const cx = x + dx * dist,
            cy = 0.57 + dy * dist
          rod([cx, cy, z * s], [cx, cy, (z + 0.018) * s], r, color, 'metal', 8)
        }
        disk(0.195, 0.029, 1.291, black)
        disk(0.139, 0.017, 1.303, chrome)
      }
    }
  }
  // Bed. Its lip and inside faces match the gameplay collision planes exactly.
  box(0, 1.285, 0, 4.78, 0.13, 2.63, 0x554f46, 'metal')
  for (const s of sides) {
    box(0, 2, s * 1.266, 4.76, 1.3, 0.082, slate, 'metal')
    for (const y of [1.365, 2.595]) box(0, y, 1.307 * s, 4.84, 0.11, 0.158, edge, 'metal', 0.012)
    box(0, 1.556, 1.308 * s, 4.76, 0.062, 0.063, edge, 'metal')
    for (let i = 0; i <= 6; i++) {
      const x = -2.3 + (i * 4.6) / 6
      box(x, 2, 1.347 * s, 0.116, 1.13, 0.082, edge, 'metal')
      box(x, 1.542, 1.37 * s, 0.143, 0.26, 0.079, edge, 'metal', 0, -0.07)
      for (const y of [1.51, 2.48]) rod([x, y, 1.38 * s], [x, y, 1.405 * s], 0.024, steel, 'metal', 6)
    }
    for (let i = 0; i < 16; i++)
      box(-2.19 + i * 0.292, 1.366, s * 1.39, 0.282, 0.063, 0.009, i % 2 ? white : red, 'lens')
    for (const x of [-2.16, -0.74, 0.74, 2.16]) {
      box(x, 1.263, s * 1.31, 0.138, 0.077, 0.09, black)
      box(x, 1.265, s * 1.368, 0.104, 0.043, 0.028, amber, 'lens')
    }
    // Chassis lock, mudguards, side tank and steps
    rod([-2.24, 1.21, s * 0.67], [-2.24, 1.21, s * 1.285], 0.093, frame)
    box(-0.7, 1.178, s * 0.99, 2.69, 0.064, 0.72, frame)
    box(1.458, 0.777, 0.88 * s, 1.42, 0.713, 0.613, s === 1 ? steel : 0x464b4c, 'metal', 0.095)
    for (const x of [0.992, 1.923]) box(x, 0.78, s * 0.88, 0.076, 0.734, 0.632, frame, 'metal', 0.049)
    for (const y of [0.498, 0.722]) box(1.678, y, 1.251 * s, 1.91, 0.102, 0.05, steel, 'metal')
    for (const x of [0.817, 2.47]) box(x, 0.77, 1.218 * s, 0.074, 0.67, 0.038, frame)
    box(2.55, 1.185, s * 0.67, 0.203, 0.57, 0.13, frame, 'metal')
    rod([2.56, 0.99, s * 0.674], [2.29, 1.985, s * 0.674], 0.084, edge)
    rod([2.3, 1.944, s * 0.674], [2.19, 2.481, s * 0.674], 0.054, chrome)
  }
  for (const s of sides) {
    box(2.34 * s, 2, 0, 0.08, 1.3, 2.45, slate, 'metal')
    for (const y of [1.41, 2.589]) box(2.377 * s, y, 0, 0.133, 0.122, 2.585, edge, 'metal')
    for (const z of [-1.17, -0.59, 0, 0.59, 1.17]) box(2.397 * s, 2, z, 0.077, 1.1, 0.09, edge, 'metal')
  }
  box(-2.373, 0.557, 0, 0.16, 0.159, 2.56, steel, 'metal', 0.016)
  for (const s of sides) {
    box(-2.29, 0.823, s * 0.632, 0.111, 0.596, 0.091, frame, 'metal')
    box(-2.369, 1.063, s * 0.947, 0.166, 0.248, 0.648, black, 'rubber', 0.032)
    for (let i = 0; i < 3; i++)
      box(
        -2.461,
        1.065,
        s * (0.758 + i * 0.192),
        0.038,
        0.175,
        0.167,
        [chrome, red, amber][i],
        'lens',
        0.013
      )
    box(-2.458, 0.56, 0.938 * s, 0.018, 0.089, 0.591, red, 'lens')
    rod([-2.439, 2.53, s * 0.727], [-2.439, 2.53, s * 1.263], 0.074, frame)
    for (let i = 0; i < 3; i++)
      box(-2.455, 1.418, s * (0.12 + i * 0.383), 0.031, 0.066, 0.358, i % 2 ? white : red, 'lens')
  }
  // The cabin sits over the steering axle. Rounded corners break up the silhouette.
  box(3.736, 1.557, 0, 1.95, 0.779, 2.41, white, 'paint', 0.081)
  box(3.65, 2.522, 0, 1.761, 1.282, 2.39, white, 'paint', 0.083)
  box(3.637, 3.186, 0, 1.848, 0.223, 2.436, white, 'paint', 0.094)
  box(3.534, 3.31, 0, 1.35, 0.108, 2.018, 0xd7d9d2, 'paint', 0.046)
  box(4.451, 0.926, 0, 0.551, 0.979, 2.406, white, 'paint', 0.067)
  box(4.698, 0.587, 0, 0.238, 0.397, 2.467, white, 'paint', 0.044)
  box(4.7, 0.376, 0, 0.191, 0.113, 2.293, frame, 'rubber')
  box(4.715, 1.427, 0, 0.122, 0.895, 1.858, black, 'rubber', 0.057)
  for (let i = 0; i < 7; i++)
    box(4.791, 1.065 + i * 0.112, 0, 0.038, 0.044, 1.747, i === 6 ? chrome : slate, 'metal')
  box(4.812, 0.644, 0, 0.069, 0.331, 1.35, black, 'rubber', 0.013)
  for (let i = 0; i < 3; i++) box(4.852, 0.54 + i * 0.098, 0, 0.025, 0.024, 1.301, edge, 'metal')
  const rake = 0.121
  box(4.619, 2.54, 0, 0.172, 1.205, 2.319, black, 'rubber', 0.05, rake)
  box(4.699, 2.544, 0, 0.026, 1.072, 2.177, 0x475e68, 'glass', 0.011, rake)
  box(4.733, 1.942, 0, 0.134, 0.123, 2.356, white, 'paint', 0.031)
  box(4.593, 3.157, 0, 0.241, 0.104, 2.43, frame, 'paint', 0.035)
  for (const z of [-1.05, -0.44, 0, 0.44, 1.05])
    box(4.598, 3.224, z, 0.075, 0.046, 0.127, amber, 'lens', 0.017)
  for (const s of sides) {
    const side = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: number,
      f: Finish = 'paint',
      r = 0,
      a = 0
    ) => box(x, y, s * z, w, h, d, c, f, r, a)
    // Windscreen wipers, A-pillars, tinted side glass and vent window
    const z0 = s * 0.52
    rod([4.826, 2.003, z0 - 0.23], [4.801, 2.173, z0 + 0.158], 0.014, black)
    rod([4.807, 2.12, z0 - 0.421], [4.794, 2.218, z0 + 0.375], 0.018, black)
    side(4.572, 2.54, 1.146, 0.207, 1.233, 0.136, white, 'paint', 0.041, rake)
    side(3.81, 2.572, 1.195, 1.449, 1.058, 0.049, black, 'rubber', 0.024)
    side(3.794, 2.57, 1.223, 1.333, 0.943, 0.017, 0x49616b, 'glass')
    side(4.198, 2.57, 1.239, 0.053, 0.983, 0.016, frame, 'rubber', 0, 0.112)
    side(3.113, 1.81, 1.223, 0.213, 0.064, 0.045, frame, 'rubber', 0.018)
    side(2.973, 2.278, 1.201, 0.014, 1.66, 0.022, 0x686c6a)
    side(3.757, 1.406, 1.211, 1.333, 0.052, 0.017, 0xbec4c3)
    side(4.422, 1.628, 1.222, 0.161, 0.071, 0.037, amber, 'lens', 0.016)
    // Double mirror assembly
    for (const y of [2.252, 3.018]) rod([4.397, y, s * 1.208], [4.567, y, s * 1.509], 0.025, black)
    rod([4.567, 2.241, 1.509 * s], [4.567, 3.036, 1.509 * s], 0.023, black)
    for (const [y, h] of [
      [2.368, 0.17],
      [2.694, 0.41],
    ]) {
      side(4.576, y, 1.492, 0.142, h, 0.25, black, 'rubber', 0.047)
      side(4.499, y, 1.492, 0.013, h - 0.036, 0.201, 0x96b2bc, 'glass')
    }
    // Steering wheel arches and door footholds
    add(
      new THREE.TorusGeometry(0.656, 0.071, 7, 24, Math.PI),
      [3.531, 0.57, s * 1.182],
      frame,
      'rubber'
    )
    side(2.863, 0.997, 1.025, 0.24, 0.554, 0.367, white)
    side(4.276, 0.913, 1.041, 0.291, 0.766, 0.35, frame, 'rubber')
    for (const y of [0.516, 0.806, 1.095]) side(4.283, y, 1.104, 0.351, 0.047, 0.311, steel, 'metal')
    side(4.815, 0.728, 0.969, 0.066, 0.311, 0.493, frame, 'rubber', 0.023)
    side(4.853, 0.74, 0.907, 0.039, 0.181, 0.304, 0xd5e0dc, 'lens', 0.018)
    side(4.851, 0.74, 1.136, 0.037, 0.18, 0.096, amber, 'lens')
    side(4.853, 0.467, 0.976, 0.036, 0.078, 0.251, chrome, 'lens')
  }
  // Exhaust heat shield and intake behind the cab
  rod([2.62, 0.96, -0.955], [2.62, 3.379, -0.955], 0.075, frame)
  rod([2.62, 1.315, -0.955], [2.62, 2.906, -0.955], 0.106, steel)
  for (const y of [1.497, 2.144, 2.785]) rod([2.62, y, -0.955], [2.62, y + 0.051, -0.955], 0.118, frame)
  rod([2.62, 3.379, -0.955], [2.53, 3.481, -0.955], 0.075, black)
  box(2.627, 2.252, 0.912, 0.236, 1.914, 0.364, frame, 'rubber', 0.054)
  for (let i = 0; i < 6; i++) box(2.626, 2.827 + i * 0.06, 1.094, 0.194, 0.031, 0.029, black)
  const finishes: Record<Finish, [number, number]> = {
    paint: [0.44, 0.12],
    metal: [0.52, 0.44],
    glass: [0.16, 0.26],
    rubber: [0.95, 0],
    lens: [0.28, 0.09],
  }
  for (const key of Object.keys(batches) as Finish[]) {
    const [roughness, metalness] = finishes[key]
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness })
    const mesh = new THREE.Mesh(mergeGeometries(batches[key]), material)
    mesh.name = 'Tipper / ' + key
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }

  // Static grit and a changing crown. Alter the vertex buffer only when the load changes.
  const soil = new THREE.PlaneGeometry(4.606, 2.456, 44, 24).rotateX(-Math.PI / 2)
  const top = soil.getAttribute('position')
  const tint = new Float32Array(top.count * 3),
    crown = new Float32Array(top.count)
  let seed = 3871
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  for (let i = 0; i < top.count; i++) {
    const x = top.getX(i),
      z = top.getZ(i)
    const hill = (1 - (x / 2.303) ** 2) * (1 - (z / 1.228) ** 2)
    crown[i] = 0.417 * hill + 0.064 * Math.sin(x * 5 + z * 3) * hill + (rand() - 0.5) * 0.084
    new THREE.Color(0x865738).multiplyScalar(0.64 + rand() * 0.51).toArray(tint, i * 3)
  }
  soil.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  const load = new THREE.Mesh(
    soil,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  )
  load.name = 'Tipper / load'
  load.castShadow = load.receiveShadow = true
  root.add(load)
  let filled = -1
  function setFill(fraction: number) {
    const f = Number.isFinite(fraction) ? THREE.MathUtils.clamp(fraction, 0, 1) : 0
    if (f === filled) return
    filled = f
    load.visible = f > 0
    if (!load.visible) return
    for (let i = 0; i < top.count; i++) top.setY(i, 1.354 + 1.231 * f + Math.min(1, f * 5) * crown[i])
    top.needsUpdate = true
    soil.computeBoundingSphere()
  }
  setFill(0)
  return { root, setFill }
}
