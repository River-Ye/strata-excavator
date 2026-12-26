import * as T from 'three'
import { makeMachine } from './machine'
import { makeTruck } from './truck'
import { makeWorld } from './world'
import { clamp, Site, N, TX, TZ, TRUCK, CAP, zone } from './sim'
import type { Settings } from './save'
const { sin, cos, min, max, PI, abs, round } = Math
const V = T.Vector3
function load(name: string, srgb = false) {
  const t = new T.TextureLoader().load('./soil/' + name + '.jpg')
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 8
  if (srgb) t.colorSpace = T.SRGBColorSpace
  return t
}
const soil = new T.MeshStandardMaterial({
  map: load('sand-diff', true),
  normalMap: load('sand-nor_gl'),
  normalScale: new T.Vector2(0.68, 0.68),
  color: 0xf3e2cb,
  roughness: 0.96,
  vertexColors: true,
})
// Disturbed earth exposes a dark layer. Contact shading follows the tracks,
// including on low settings with real-time shadows turned off.
const contact = new T.Vector4()
const mud = load('diff', true),
  mudN = load('nor_gl')
soil.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, {
    contact: { value: contact },
    mud: { value: mud },
    mudNormal: { value: mudN },
  })
  shader.vertexShader =
    'varying vec3 localGround;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nlocalGround=position;'
    )
  shader.fragmentShader =
    'uniform vec4 contact;uniform sampler2D mud,mudNormal;varying vec3 localGround;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
   vec2 gnd=localGround.xz;
   float moisture=clamp(.13+.11*sin(gnd.x*.97+gnd.y*.8)*cos(gnd.y*.62)+abs(localGround.y)*.51,.0,.92);
   vec2 earthUV=vMapUv*.74;
   vec3 sandy=texture2D(map,vMapUv).rgb;
   vec3 wet=texture2D(mud,earthUV).rgb;
   diffuseColor.rgb *= mix(sandy,wet,moisture);
   vec2 dp=gnd-contact.xy;
   vec2 track=abs(mat2(contact.z,contact.w,-contact.w,contact.z)*dp);
   float darkBase=(1.-smoothstep(1.65,2.45,track.x))*(1.-smoothstep(1.2,1.85,track.y));
   vec2 tdist=abs(gnd-vec2(5.36,-5.1));
   float darkTruck=(1.-smoothstep(3.,4.2,tdist.x))*(1.-smoothstep(.7,1.7,tdist.y));
   diffuseColor.rgb*=1.-.77*max(darkBase,darkTruck);
  `
      )
      .replace(
        '#include <normal_fragment_maps>',
        T.ShaderChunk.normal_fragment_maps.replace(
          'texture2D( normalMap, vNormalMapUv ).xyz',
          'mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(mudNormal,earthUV).xyz,moisture*.8)'
        )
      )
}
function groundMesh() {
  const g = new T.PlaneGeometry(48, 48, N - 1, N - 1).rotateX(-PI / 2),
    pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) g.attributes.uv.setXY(i, pos.getX(i) / 4, pos.getZ(i) / 4)
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  g.setAttribute('color', colors)
  const mesh = new T.Mesh(g, soil)
  mesh.receiveShadow = mesh.castShadow = true
  mesh.frustumCulled = false
  function update(s: Site) {
    for (let i = 0; i < pos.count; i++) {
      const y = s.h[i],
        x = pos.getX(i),
        z = pos.getZ(i)
      const rough =
        sin(x * 3.52 + z * 2.71) * sin(x * 1.1 - z * 3.2) * 0.015 + sin(x * 7.27 + z * 4.83) * 0.009
      pos.setY(i, y + rough)
      const d = clamp(y * 0.18, -0.28, 0.08),
        v = 1 + d + 0.07 * sin(z * 1.75 + x * 0.5) * sin(x * 1.04) + rough * 3
      colors.setXYZ(i, v, v - abs(d) * 0.41, v - abs(d) * 0.68)
      if (s.id >= 2 && zone(x, z)) {
        const err = y - s.target
        if (abs(err) < s.tolerance) colors.setXYZ(i, 0.51, 1.56, 1.1)
        else if (err < 0) colors.setXYZ(i, 0.44, 1.1, 2.75)
        else colors.setXYZ(i, 1.85, 0.92, 0.45)
      }
    }
    pos.needsUpdate = colors.needsUpdate = true
    g.computeVertexNormals()
  }
  return { mesh, update }
}
function trackTrail() {
  const trail = new T.InstancedMesh(
    new T.BoxGeometry(0.087, 0.009, 0.62),
    new T.MeshBasicMaterial({ color: 0x311e10, transparent: true, opacity: 0.33, depthWrite: false }),
    520
  )
  const o = new T.Object3D()
  let index = 0,
    stamp = -100,
    ver = -1
  trail.frustumCulled = false
  trail.count = 0
  function press(s: Site, x: number, z: number, yaw: number) {
    for (const k of [-1.1, 1.1]) {
      const a = x + sin(yaw) * k,
        b = z + cos(yaw) * k
      o.position.set(a, s.at(a, b) + 0.026, b)
      o.rotation.y = yaw
      o.updateMatrix()
      trail.setMatrixAt(index++ % 520, o.matrix)
    }
    trail.count = min(index, 520)
    trail.instanceMatrix.needsUpdate = true
  }
  function update(s: Site, init: boolean) {
    const { x, z, yaw, left, right } = s.m,
      q = (left + right) * 0.5
    if (init) {
      index = 0
      for (let t = -9; t < 2; t += 0.21) press(s, x + t * cos(yaw), z - t * sin(yaw), yaw)
      stamp = q
    }
    if (ver !== s.version) {
      const matrix = new T.Matrix4()
      for (let i = 0; i < trail.count; i++) {
        trail.getMatrixAt(i, matrix)
        const t = matrix.elements
        if (abs(t[13] - 0.026 - s.at(t[12], t[14])) > 0.03)
          trail.setMatrixAt(i, matrix.makeScale(0, 0, 0))
      }
      trail.instanceMatrix.needsUpdate = true
      ver = s.version
    }
    if (abs(q - stamp) > 0.19) {
      const d = q > stamp ? -1.8 : 1.8
      press(s, x + d * cos(yaw), z - d * sin(yaw), yaw)
      stamp = q
    }
  }
  return { trail, update }
}
function dusty(scene: T.Scene) {
  const grains = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0x784728, flatShading: true, roughness: 1 }),
    640
  )
  const o = new T.Object3D()
  grains.frustumCulled = false
  grains.count = 0
  scene.add(grains)
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(247,204,149,.62)')
  g.addColorStop(1, 'rgba(220,178,135,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const mat = new T.SpriteMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  })
  const dust = Array.from({ length: 24 }, () => {
    const p = new T.Sprite(mat.clone())
    p.visible = false
    scene.add(p)
    return p
  })
  let cursor = 0,
    volume = 0,
    tick = -1
  return (s: Site, lvl: number, dt: number) => {
    let n = 0
    for (const d of s.drops) {
      for (let j = 0; j < 2 + lvl * 3 && n < 640; j++) {
        const seed = d.x * 12 + j * 7.12 + d.z * 3.41,
          scale = min(0.13, Math.cbrt(d.v) * 0.38) * (0.77 + 0.22 * sin(seed * 42))
        o.position.set(d.x + sin(seed) * 0.14, d.y + sin(seed * 7) * 0.23, d.z + cos(seed) * 0.17)
        o.scale.set(scale * 1.34, scale * 0.81, scale)
        o.rotation.set(seed, d.y * 1.7, seed * 1.8)
        o.updateMatrix()
        grains.setMatrixAt(n++, o.matrix)
      }
    }
    grains.count = n
    grains.instanceMatrix.needsUpdate = true
    const digging = s.m.moved > volume
    if (lvl && s.tick !== tick && (digging || s.drops.length || abs(s.speed) > 1)) {
      const p = dust[cursor++ % dust.length],
        t = s.drops[0] || s.tip
      if (digging || s.drops.length) p.position.set(t.x, s.at(t.x, t.z) + 0.23, t.z)
      else
        p.position.set(
          s.m.x - 1.9 * cos(s.m.yaw),
          s.baseY + 0.15,
          s.m.z + 1.9 * sin(s.m.yaw) + 0.9 * sin(s.tick)
        )
      if (s.drops.length && abs(t.x - TX) < 2.35 && abs(t.z - TZ) < 1.25) p.position.y = 2.8
      p.scale.setScalar(0.61)
      p.visible = true
      p.material.opacity = (digging ? 0.38 : 0.16) * lvl * 0.47
    }
    for (const p of dust)
      if (p.visible) {
        p.position.x += dt * 0.52
        p.position.y += dt * 0.48
        p.scale.addScalar(dt * 1.44)
        p.material.opacity *= Math.exp(-dt * 3.7)
        if (p.material.opacity < 0.02) p.visible = false
      }
    tick = s.tick
    volume = s.m.moved
  }
}
function workArea() {
  const group = new T.Group()
  for (const [x, z] of [
    [4, 1.5],
    [4, -1.5],
    [6.5, 1.5],
    [6.5, -1.5],
  ]) {
    const post = new T.Mesh(
      new T.CylinderGeometry(0.026, 0.032, 1.75, 8),
      new T.MeshStandardMaterial({ color: 0xffae00 })
    )
    post.position.set(x, 0.04, z)
    const flag = new T.Mesh(
      new T.BoxGeometry(0.29, 0.18, 0.03),
      new T.MeshBasicMaterial({ color: 0xffbe12 })
    )
    flag.position.set(x + 0.14, 0.8, z)
    group.add(flag, post)
  }
  return group
}
export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.035, 400)
  const truck = makeTruck(),
    machine = makeMachine(),
    terrain = groundMesh(),
    trail = trackTrail(),
    area = workArea(),
    dust = dusty(scene)
  truck.root.position.set(TX, 0, TZ)
  scene.add(terrain.mesh, truck.root, machine.root, trail.trail, area)
  const hemi = new T.HemisphereLight(0xe6f3ff, 0xffd2a4, 1.15)
  const sun = new T.DirectionalLight(0xffedd4, 3.35)
  sun.position.set(8, 14, 7)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 55 })
  sun.shadow.normalBias = 0.021
  sun.shadow.bias = -0.00021
  scene.add(hemi, sun, sun.target)
  makeWorld(scene, soil)
  const ring = new T.Mesh(
    new T.RingGeometry(0.215, 0.244, 48),
    new T.MeshBasicMaterial({
      color: 0xffcf44,
      transparent: true,
      opacity: 0.95,
      side: T.DoubleSide,
      depthTest: false,
    })
  )
  ring.rotation.x = -PI / 2
  ring.renderOrder = 5
  scene.add(ring)
  const dot = new T.Mesh(new T.CircleGeometry(0.045, 12), ring.material)
  dot.rotation.x = -PI / 2
  dot.renderOrder = 5
  scene.add(dot)
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints([new V(), new V(0, 1, 0)]),
    new T.LineDashedMaterial({
      dashSize: 0.12,
      gapSize: 0.11,
      color: 0xffda66,
      transparent: true,
      opacity: 0.68,
    })
  )
  line.computeLineDistances()
  line.renderOrder = 4
  scene.add(line)
  let lastV = -1,
    lastSite: Site | undefined,
    view = -1,
    env = -1
  const orbit = { yaw: 0, pitch: 0, zoom: 1 }
  let touch = false
  function reset() {
    orbit.yaw = 0
    orbit.pitch = 0
    orbit.zoom = 1
  }
  function configure(cfg: Settings) {
    const w = window.innerWidth,
      h = window.innerHeight
    touch = document.body.classList.contains('touch')
    camera.aspect = w / h
    renderer.setSize(w, h, false)
    renderer.setPixelRatio(min(2, Math.sqrt((3840 * 2160) / w / h), cfg.scale / 100))
    // Limit the depth target on touch devices, independent of the screen render scale.
    const sizes = touch ? [512, 768, 1024, 2048] : [512, 1024, 2048, 4096]
    const size = min(sizes[cfg.shadow], renderer.capabilities.maxTextureSize)
    if (sun.shadow.mapSize.width !== size) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(size, size)
    }
    sun.castShadow = cfg.shadow > 0
    renderer.shadowMap.enabled = cfg.shadow > 0
    scene.environmentIntensity = [0, 0.45, 0.88][cfg.reflection]
    if (!cfg.reflection) scene.environment = null
    env = cfg.reflection
  }
  function orbitDrag(dx: number, dy: number) {
    orbit.yaw += dx * 0.006
    orbit.pitch = clamp(orbit.pitch + dy * 0.005, -1.2, 1.3)
  }
  function zoom(v: number) {
    orbit.zoom = clamp(orbit.zoom * Math.exp(v * 0.0011), 0.42, 1.8)
  }
  const aim = new V(),
    eye = new V(),
    dir = new V()
  function render(s: Site, cfg: Settings, dt: number) {
    if (env > 0 && scene.background instanceof T.Texture && scene.environment !== scene.background)
      scene.environment = scene.background
    if (view !== cfg.view || lastSite !== s) {
      reset()
      view = cfg.view
    }
    const m = s.m
    if (lastV !== s.version || lastSite !== s) {
      terrain.update(s)
      lastV = s.version
    }
    area.visible = s.id >= 2
    trail.update(s, lastSite !== s)
    lastSite = s
    contact.set(m.x, m.z, cos(m.yaw), sin(m.yaw))
    const base = s.baseY
    machine.root.position.set(m.x, base, m.z)
    machine.root.rotation.y = m.yaw
    machine.house.rotation.y = m.swing
    machine.pose(m.b, m.s, m.k, m.left, m.right, view === 1, m.load / CAP)
    truck.setFill(m.truck / TRUCK)
    const tip = s.tip
    const targetY = abs(tip.x - TX) < 2.3 && abs(tip.z - TZ) < 1.225 ? 2.67 : s.at(tip.x, tip.z) + 0.06
    ring.position.set(tip.x, targetY, tip.z)
    dot.position.copy(ring.position)
    ring.visible = dot.visible = cfg.hints && tip.y >= targetY
    line.visible = ring.visible && view !== 0 && tip.y - targetY > 0.001
    if (line.visible) {
      line.position.copy(ring.position)
      line.scale.y = tip.y - targetY
      line.material.dashSize = 0.12 / line.scale.y
      line.material.gapSize = 0.1 / line.scale.y
    }
    dust(s, cfg.particles, dt)
    const a = s.angle
    if (view === 1) {
      machine.cab.getWorldPosition(eye)
      const yaw = a + 0.16 - orbit.yaw,
        pitch = clamp(-0.22 - orbit.pitch, -1.43, 1.26)
      eye.y += sin(s.tick * 0.32) * min(1, s.work * 10) * 0.009
      aim.copy(eye).add(dir.set(cos(yaw) * cos(pitch), sin(pitch), -sin(yaw) * cos(pitch)))
      camera.fov = clamp(74 * orbit.zoom, 42, 94)
    } else {
      const sky = view === 2,
        offset = sky ? 1.3 : 2.45
      aim.set(m.x + cos(a) * offset, base + (sky ? 0 : 2.55), m.z - sin(a) * offset)
      const y = orbit.yaw + (sky ? 0 : 0.56),
        pitch = sky ? clamp(1.569 + orbit.pitch, 0.6, 1.569) : clamp(0.172 + orbit.pitch, 0.035, 1.42)
      // Fit more of the machine into tall screens, blending to the desktop framing.
      const portrait = touch ? clamp((1 - camera.aspect) / 0.38, 0, 1) : 0
      const framing = 1.4 - portrait * (sky ? 0.28 : 0.22)
      const dist = (sky ? 22 : 13.7) * orbit.zoom * max(1, framing / camera.aspect)
      eye.set(dist * sin(y) * cos(pitch), dist * sin(pitch), dist * cos(y) * cos(pitch)).add(aim)
      eye.y = max(eye.y, s.at(eye.x, eye.z) + 0.65)
      camera.fov = sky ? 51 : 40
    }
    camera.position.copy(eye)
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    sun.target.position.set(m.x, 0, m.z)
    sun.position.set(m.x + 10, 17, m.z + 8)
    renderer.render(scene, camera)
  }
  return { configure, render, orbitDrag, zoom, reset, camera, renderer }
}
