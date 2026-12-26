import * as T from 'three'

// Five irregular crowns, baked once into a small alpha-tested foliage atlas.
// The paired planes let the tree line hold up to orbiting around the site.
function foliage(rnd: () => number) {
  const atlas = document.createElement('canvas')
  const n = 256
  atlas.width = n * 5
  atlas.height = n
  const c = atlas.getContext('2d')!
  for (let k = 0; k < 5; k++) {
    c.save()
    c.translate(k * n, 0)
    c.beginPath()
    c.rect(0, 0, n, n)
    c.clip()
    const pine = k >= 3
    const lean = (rnd() - 0.5) * 25
    function branch(x: number, y: number, u: number, v: number, w: number) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(u, v)
      c.lineWidth = w
      c.strokeStyle = '#483a2b'
      c.stroke()
    }
    branch(128, 256, 128 + lean, 36, pine ? 9 : 11)
    const boughs = []
    for (let j = 0; j < 56; j++) {
      const t = rnd(),
        y = 35 + t * (pine ? 177 : 112)
      const w = pine ? 8 + t * 92 : Math.sin(t * Math.PI * 0.83 + 0.18) * 96
      const x = 128 + lean * (1 - t) + (2 * rnd() - 1) * w
      branch(128 + lean * (1 - (y + 40) / 256), y + 40, x, y, 2.8)
      boughs.push({ x, y, r: pine ? 11 + t * 10 : 18 + rnd() * 19 })
    }
    // Clustered dark and sunlit leaves, brightest on top and at the tips.
    for (const { x, y, r } of boughs) {
      const b = 80 + rnd() * 37 - y * 0.14
      for (let j = 0; j < 90; j++) {
        const a = rnd() * Math.PI * 2,
          d = Math.sqrt(rnd())
        const dx = Math.sin(a) * d,
          dy = Math.cos(a) * d
        const lit = (b + dx * 7 - dy * 23 + rnd() * 18) * (j < 26 ? 0.65 : 1)
        c.fillStyle =
          'rgb(' +
          Math.floor(lit * 0.69) +
          ',' +
          Math.floor(lit * 0.92) +
          ',' +
          Math.floor(lit * 0.42) +
          ')'
        const w = 1 + rnd() * 4.3
        c.fillRect(x + dx * r, y + dy * r * (pine ? 0.72 : 1), w * 1.44, w)
      }
    }
    c.restore()
  }
  const tex = new T.CanvasTexture(atlas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

type Plant = (x: number, z: number, h: number) => { x: number; y: number; z: number } | undefined
export function makeForest(scene: T.Scene, plant: Plant, rnd: () => number) {
  const p: number[] = [],
    uv: number[] = [],
    ix: number[] = [],
    rgb: number[] = []
  const col = new T.Color()
  function tree(px: number, pz: number, h: number, kind: number) {
    const root = plant(px, pz, h)
    if (!root) return
    const { x, z } = root
    const width = h * (kind < 3 ? 0.75 : 0.45)
    const phase = rnd() * Math.PI
    const floor = root.y
    col.setRGB(0.65 + rnd() * 0.45, 0.71 + rnd() * 0.33, 0.71 + rnd() * 0.56)
    for (let i = 0; i < 2; i++) {
      const a = phase + (i * Math.PI) / 2,
        dx = (Math.cos(a) * width) / 2,
        dz = (Math.sin(a) * width) / 2
      const base = p.length / 3
      p.push(
        x - dx,
        floor,
        z - dz,
        x + dx,
        floor,
        z + dz,
        x + dx,
        floor + h,
        z + dz,
        x - dx,
        floor + h,
        z - dz
      )
      const u = (kind + 0.01) / 5,
        v = (kind + 0.99) / 5
      uv.push(u, 0, v, 0, v, 1, u, 1)
      for (let j = 0; j < 4; j++) {
        const shade = j < 2 ? 0.5 : 1.26
        rgb.push(col.r * shade, col.g * shade, col.b * shade)
      }
      ix.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  for (let i = 0; i < 240; i++) {
    const a = rnd() * Math.PI * 2,
      r = 55 + rnd() * 57,
      h = 2.8 + rnd() * 4
    const kind = Math.floor(rnd() * 5)
    for (let j = 0; j < 13; j++) {
      const x = Math.cos(a) * r + 15 * (rnd() - 0.5),
        z = Math.sin(a) * r + 15 * (rnd() - 0.5)
      tree(x, z, h * (0.53 + 0.68 * rnd()), j % 3 === 0 ? Math.floor(rnd() * 5) : kind)
    }
  }
  // Isolated young trees and low brush along the exposed cut.
  for (let i = 0; i < 230; i++) {
    const a = rnd() * Math.PI * 2,
      r = 45 + rnd() * 11
    tree(Math.cos(a) * r, Math.sin(a) * r, 1.6 + rnd() ** 3 * 2.2, Math.floor(rnd() * 3))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      map: foliage(rnd),
      alphaTest: 0.4,
      side: T.DoubleSide,
    })
  )
  mesh.name = 'Tree line'
  scene.add(mesh)
}
