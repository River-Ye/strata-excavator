import * as T from 'three'

const concrete = 0xb8b4a7,
  steel = 0x69757b,
  dark = 0x333837,
  paint = 0xf7ad2d,
  safety = 0xf25916,
  white = 0xeeeade
type Piece = { matrix: T.Matrix4; color: number }
const up = new T.Vector3(0, 1, 0)

export function siteEquipment(scene: T.Scene, ground: T.Material, rnd: () => number) {
  const boxes: Piece[] = [],
    beams: Piece[] = [],
    rocks: Piece[] = [],
    piles: Piece[] = [],
    shadows: Piece[] = []
  const temp = new T.Object3D()
  function emit(list: Piece[], color: number) {
    temp.updateMatrix()
    list.push({ matrix: temp.matrix.clone(), color })
  }
  function piece(
    list: Piece[],
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0
  ) {
    temp.position.set(x, y, z)
    temp.rotation.set(0, yaw, 0)
    temp.scale.set(w, h, d)
    emit(list, color)
  }
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0
  ) {
    piece(boxes, color, x, y, z, w, h, d, yaw)
  }
  function rod(
    color: number,
    x: number,
    y: number,
    z: number,
    xx: number,
    yy: number,
    zz: number,
    r: number
  ) {
    const v = new T.Vector3(xx - x, yy - y, zz - z)
    temp.position.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2)
    temp.scale.set(r, v.length(), r)
    temp.quaternion.setFromUnitVectors(up, v.normalize())
    emit(beams, color)
  }
  function shade(x: number, z: number, w: number, d: number) {
    piece(shadows, 0x392619, x, 0.015, z, w, 1, d)
  }

  function cone(x: number, z: number) {
    box(0x272729, x, 0.037, z, 0.46, 0.074, 0.46, 0.39)
    box(safety, x, 0.086, z, 0.4, 0.037, 0.4, 0.39)
    const levels = [0.1, 0.29, 0.38, 0.51, 0.61, 0.73]
    for (let j = 0; j < 5; j++) {
      const lo = levels[j],
        hi = levels[j + 1],
        r = 0.192 - lo * 0.201
      piece(stripes[j], j % 2 ? white : safety, x, (lo + hi) * 0.5, z, r, hi - lo, r)
    }
    shade(x - 0.04, z - 0.03, 1, 0.82)
  }
  const stripes: Piece[][] = [[], [], [], [], []]
  for (const [x, z] of [
    [-11, -17],
    [-8, -17.7],
    [-5, -18.4],
    [10, -17.2],
    [12, -17.2],
    [14, -17.2],
    [18, 3],
    [18, 6],
    [18, 9],
    [4, 19],
    [8, 19],
    [-18, 10],
    [-18, 13],
  ])
    cone(x, z)

  // Temporary safety rails with galvanized posts and alternating markings.
  function barrier(x: number, z: number, n: number, yaw: number) {
    const c = Math.cos(yaw),
      s = -Math.sin(yaw)
    for (let i = 0; i <= n; i++) {
      const u = x + i * 2.3 * c,
        v = z + i * 2.3 * s
      box(dark, u, 0.08, v, 0.31, 0.16, 0.54, yaw)
      rod(steel, u, 0.1, v, u, 1.14, v, 0.045)
      box(paint, u, 1.17, v, 0.11, 0.08, 0.11, yaw)
      if (i === n) break
      for (const h of [0.41, 0.95]) {
        box(white, u + c * 1.15, h, v, 2.3, 0.155, 0.073, yaw)
        for (let j = 0; j < 3; j++) {
          const b = ((j + 0.5) * 2.3) / 3
          box(0xe8431a, u + c * b, h, v + s * b, 0.378, 0.159, 0.081, yaw)
        }
      }
      shade(u, v, 0.84, 0.87)
    }
  }
  barrier(-20, -19.7, 5, 0.02)
  barrier(1, -20.7, 5, -0.025)
  barrier(21, -15, 6, -Math.PI / 2)
  barrier(19, 18, 5, Math.PI)
  barrier(-21, 13, 8, Math.PI / 2)

  // Asphalt haul road, broken centreline, galvanized road barriers.
  box(0x676667, 0, -0.033, -30, 50, 0.08, 6.4)
  for (let i = -23; i <= 23; i += 4) box(0xf0e8c1, i, 0.011, -30, 2, 0.007, 0.1)
  for (const z of [-32.8, -27.2]) box(0xcfc8ba, 0, 0.011, z, 50, 0.007, 0.085)
  for (const z of [-33.6, 26.5]) {
    for (let x = -24; x < 25; x += 2.4) {
      box(steel, x, 0.39, z, 0.12, 0.78, 0.15)
      box(paint, x, 0.78, z + 0.08, 0.09, 0.1, 0.09)
    }
    for (const h of [0.49, 0.66]) box(0xa3adb1, 0, h, z, 49, 0.17, 0.08)
    box(0xc8cdcf, 0, 0.58, z, 49, 0.065, 0.115)
  }

  function cabin(x: number, z: number, color: number) {
    shade(x - 0.5, z - 0.2, 11, 5.6)
    box(color, x, 1.49, z, 6.45, 2.65, 2.74)
    box(0x4c585c, x, 2.87, z, 6.67, 0.15, 2.92)
    box(0x9aadb0, x, 2.96, z, 6.66, 0.07, 2.92)
    for (let i = -3.05; i <= 3.1; i += 0.21) {
      box(color, x + i, 1.49, z + 1.38, 0.06, 2.65, 0.046)
    }
    for (const s of [-1, 1]) {
      box(steel, x + s * 3.19, 1.49, z, 0.13, 2.87, 2.84)
      box(concrete, x + s * 2.68, 0.11, z, 0.45, 0.22, 2.42)
      box(steel, x + s * 1.81, 1.68, z + 1.42, 1.6, 1.16, 0.12)
      box(0x253f49, x + s * 1.81, 1.68, z + 1.5, 1.41, 0.98, 0.05)
      box(white, x + s * 1.81, 1.68, z + 1.53, 0.055, 0.98, 0.05)
    }
    box(0xbfc1b4, x, 1.25, z + 1.42, 1.09, 2.13, 0.1)
    box(dark, x + 0.35, 1.08, z + 1.49, 0.16, 0.066, 0.07)
    box(concrete, x, 0.11, z + 1.65, 1.42, 0.22, 0.59)
  }
  cabin(-7.8, -23.55, 0xd6d9d5)
  cabin(-14.6, -23.55, 0x466d7a)
  cabin(11, 29.6, 0xb4683d)

  // Stacked concrete drainage pipe, open at both ends.
  const pipes: Piece[] = []
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4 - j; i++) {
      const x = 17.2 + (i + j / 2) * 1.17,
        y = 0.56 + j * 1.006
      temp.position.set(x, y, -20)
      temp.rotation.set(Math.PI / 2, 0, 0)
      temp.scale.set(0.58, 3.2, 0.58)
      emit(pipes, concrete)
      if (!j) shade(x, -20, 2.4, 5.5)
    }

  function towerCrane(x: number, z: number) {
    const firstBox = boxes.length,
      firstBeam = beams.length
    const y = 10.4
    box(0x878581, x, 0.74, z, 3.6, 1.48, 3.6)
    const a = 0.7
    for (const s of [-a, a]) {
      for (const t of [-a, a]) rod(paint, x + s, 1, z + t, x + s, y, z + t, 0.092)
      for (let i = 0; i < 7; i++) {
        const dy = 1.14 + i * 1.3,
          r = i % 2 ? a : -a
        rod(paint, x + s, dy, z + r, x + s, dy + 1.3, z - r, 0.051)
        rod(paint, x + r, dy, z + s, x - r, dy + 1.3, z + s, 0.051)
        rod(paint, x + s, dy, z + a, x + s, dy, z - a, 0.05)
        rod(paint, x + a, dy, z + s, x - a, dy, z + s, 0.05)
      }
      rod(paint, x + s, y, z, x, y + 4.2, z, 0.09)
      rod(paint, x - 21, y, z + s, x + 8, y, z + s, 0.078)
      rod(steel, x - 19, y + 0.15, z + s, x, y + 4.2, z, 0.031)
      rod(steel, x + 7.8, y + 0.2, z + s, x, y + 4.2, z, 0.031)
      for (let i = -21; i < 8; i++) {
        const u = x + i
        rod(paint, u, y, z + s, u + 0.5, y + 1, z, 0.041)
        rod(paint, u + 1, y, z + s, u + 0.5, y + 1, z, 0.041)
      }
    }
    rod(paint, x - 20.5, y + 1, z, x + 7.5, y + 1, z, 0.08)
    box(steel, x, y - 0.25, z, 2.3, 0.35, 2.35)
    box(white, x - 1.28, y - 0.85, z + 0.83, 1.45, 1.59, 1.3)
    box(0x2c4c5b, x - 1.28, y - 0.7, z + 1.5, 1.34, 1.13, 0.15)
    box(0x2c4c5b, x - 2, y - 0.7, z + 0.83, 0.15, 1.13, 1.21)
    for (let i = 0; i < 4; i++) box(0x818078, x + 7.6 - i * 0.55, y - 0.81, z, 0.48, 1.9, 1.92)
    box(dark, x - 12, y - 0.16, z, 1.18, 0.35, 1.6)
    for (const s of [-0.25, 0.25]) rod(dark, x - 12 + s, y, z, x - 12 + s, y - 5, z, 0.027)
    box(paint, x - 12, y - 5, z, 0.65, 0.67, 0.5)
    rod(dark, x - 12, y - 5, z, x - 12, y - 5.72, z, 0.064)
    rod(dark, x - 12, y - 5.72, z, x - 11.76, y - 5.56, z, 0.06)
    // Turn the jib towards the centre of the site without reflecting the normals.
    const mirror = new T.Matrix4().makeScale(-1, 1, 1)
    const scale = 0.78
    const acrossMast = new T.Matrix4()
      .makeScale(-scale, scale, scale)
      .setPosition((1 + scale) * x, 0, (1 - scale) * z)
    for (const part of [...boxes.slice(firstBox), ...beams.slice(firstBeam)]) {
      part.matrix.premultiply(acrossMast).multiply(mirror)
    }
  }
  towerCrane(-32, -25)

  // Material stockpiles and smaller debris outside the driveable rectangle.
  for (const [x, z, w, h] of [
    [-22, -11, 5, 2.85],
    [24, -11, 5.3, 2.4],
    [28, 8, 5.5, 3.4],
    [4, 22, 4.5, 2.18],
    [-17, 24, 6, 3.2],
    [1, -24, 3.05, 1.38],
    [-26, 5, 6, 3.7],
  ]) {
    for (let i = 0; i < 5; i++) {
      const f = i === 0 ? 1 : 0.43 + rnd() * 0.47
      piece(
        piles,
        i % 2 ? 0xb5a292 : 0xecd9b8,
        x + (rnd() - 0.5) * (1 - f) * w * 1.8,
        -0.04,
        z + (rnd() - 0.5) * (1 - f) * w,
        w * f,
        h * f,
        w * 0.76 * f,
        rnd() * 0.4
      )
    }
    shade(x, z, w * 2.6, w * 2.1)
  }
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2
    const r = (16.3 + 9 * rnd()) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    const w = 0.045 + 0.42 * rnd() ** 6
    temp.position.set(x, w * 0.09, z)
    temp.rotation.set(rnd() * 0.45, rnd() * 6, rnd() * 0.5)
    temp.scale.set(w, w * (0.4 + rnd() * 0.45), w * 0.8)
    emit(rocks, [0x766555, 0x998979, 0xa78e75, 0x64564a][i % 4])
    if (w > 0.14) shade(x, z, w * 3.6, w * 3.1)
  }

  function draw(name: string, list: Piece[], shape: T.BufferGeometry, mat: T.Material, casts = false) {
    const mesh = new T.InstancedMesh(shape, mat, list.length)
    const color = new T.Color()
    list.forEach((part, i) => {
      mesh.setMatrixAt(i, part.matrix)
      mesh.setColorAt(i, color.setHex(part.color))
    })
    mesh.name = name
    mesh.receiveShadow = true
    mesh.castShadow = casts
    scene.add(mesh)
  }
  const solid = new T.MeshStandardMaterial({ roughness: 0.86 })
  draw('Site cabins and barriers', boxes, new T.BoxGeometry(), solid, true)
  draw('Crane lattice and posts', beams, new T.CylinderGeometry(1, 1, 1, 7), solid, true)
  draw('Gravel', rocks, new T.DodecahedronGeometry(1, 0), solid)
  const profile = [
    new T.Vector2(0.83, -0.5),
    new T.Vector2(0.83, 0.5),
    new T.Vector2(1, 0.5),
    new T.Vector2(1, -0.5),
    new T.Vector2(0.83, -0.5),
  ]
  draw(
    'Drainage pipes',
    pipes,
    new T.LatheGeometry(profile, 24),
    new T.MeshStandardMaterial({ side: T.DoubleSide }),
    true
  )
  stripes.forEach((list, j) => {
    const levels = [0.1, 0.29, 0.38, 0.51, 0.61, 0.73]
    const ratio = (0.192 - levels[j + 1] * 0.201) / (0.192 - levels[j] * 0.201)
    draw('Traffic cones', list, new T.CylinderGeometry(ratio, 1, 1, 12), solid, true)
  })
  const heap = new T.ConeGeometry(1, 1, 36, 9).translate(0, 0.5, 0)
  const pos = heap.getAttribute('position')
  const uv = heap.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const f = 1.04 + 0.24 * y + Math.sin(x * 12 + z * 7) * 0.065
    const cap = y - 0.08 * Math.pow(y, 8)
    pos.setXYZ(
      i,
      x * f + 0.19 * y,
      cap + 0.06 * Math.sin(z * 14 + x * 6) * Math.sin(x * 14 - z * 5),
      z * f
    )
    uv.setXY(i, x * 1.6, z * 1.6)
  }
  heap.computeVertexNormals()
  const stockpileMaterial = ground.clone()
  stockpileMaterial.vertexColors = false
  draw('Stockpiles', piles, heap, stockpileMaterial, true)
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const a = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  a.addColorStop(0, '#ffffffbb')
  a.addColorStop(0.5, '#ffffff69')
  a.addColorStop(1, '#ffffff00')
  ctx.fillStyle = a
  ctx.fillRect(0, 0, 64, 64)
  draw(
    'Footing shade',
    shadows,
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    })
  )
}
