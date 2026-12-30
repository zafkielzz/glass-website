// Phòng thử: one mirror on a wall, reflecting a photographed room.
import * as THREE from 'three'
import gsap from 'gsap'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MIRRORS, ROOMS } from './data.js'
import { canvasTexture, glassColors, lightUniforms, makeMirror, makeWall, picture } from './glass.js'

const FLOOR = -150 // the mirror's centre hangs 150 cm above the floor
const CEILING = 285, SIDE = 430, DEPTH = 1100 // cm: ceiling height, how far the side walls stand from the mirror, how deep the room is
// hour, sun colour, sun strength, light patch position, room tint, ambient
const DAY = [
  [5, '#ffb7a0', 0.08, -110, '#6d7396', 0.8], [7, '#ffd2a0', 0.6, -95, '#d8cfd0', 0.82], [10, '#fff1d0', 0.6, -50, '#ffffff', 0.84],
  [13, '#fffaf0', 0.45, 10, '#ffffff', 0.9], [16, '#ffe2ac', 0.6, 60, '#fff3e2', 0.84], [18, '#ff9e4d', 0.8, 105, '#eab58c', 0.72],
  [19.5, '#8a6fb0', 0.1, 120, '#5b5478', 0.7], [23, '#5b6cc0', 0.04, 130, '#34385c', 0.68],
].map(([h, c, a, x, t, m]) => ({ h, c: new THREE.Color(c), a, x, t: new THREE.Color(t), m }))
const solid = (geometry, color, roughness = 0.6, metalness = 0, map = null) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness, metalness, map, side: THREE.DoubleSide }))
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh }
const CHROME = ['#d9dde0', 0.18, 1]
// Poly Haven has no washstand, so this one is built here. In cm, its back on the wall, standing on the floor.
function vanity() {
  const grain = canvasTexture(128, x => { // wood: pale board, darker streaks along the grain
    x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(60,35,15,${0.04 + Math.random() * 0.1})`; x.fillRect(Math.random() * 128, 0, 0.6 + Math.random() * 2.2, 128) }
  })
  const g = new THREE.Group(), bowl = [[0, 1.2], [13, 1.2], [19, 7], [20.5, 13], [21.5, 13], [20.5, 6], [14, 0], [0, 0]].map(p => new THREE.Vector2(...p))
  g.add(
    at(solid(new THREE.BoxGeometry(92, 10, 36), '#2b2724'), 0, 5, 20), // plinth
    at(solid(new THREE.BoxGeometry(100, 70, 44), '#8a6748', 0.6, 0, grain), 0, 45, 22),
    at(solid(new THREE.BoxGeometry(106, 3.5, 50), '#f1efe9', 0.22), 0, 81.75, 25), // stone top
    at(solid(new THREE.LatheGeometry(bowl, 48), '#fbfbf8', 0.12), 0, 83.5, 29),
    at(solid(new THREE.CylinderGeometry(1.3, 1.6, 19, 20), ...CHROME), 0, 93, 6), // tap
    at(solid(new THREE.CylinderGeometry(1.1, 1.1, 13, 16).rotateX(Math.PI / 2), ...CHROME), 0, 101.4, 12),
  )
  for (const x of [-25, 25]) g.add(at(solid(new THREE.BoxGeometry(49, 66, 1.2), '#a8825e', 0.55, 0, grain), x, 45, 44.4), at(solid(new THREE.BoxGeometry(1.2, 14, 1.6), '#2b2724', 0.4), x * 0.14, 45, 45.6)) // doors, handles
  g.userData.top = 83.5 // things stand on the stone, not on the tap
  return g
}
function towel() {
  const g = new THREE.Group()
  g.add(at(solid(new THREE.CylinderGeometry(0.9, 0.9, 46, 16).rotateZ(Math.PI / 2), ...CHROME), 0, 0, 5), at(solid(new THREE.BoxGeometry(34, 54, 2.4), '#e9e1d2', 1), 0, -25, 5), at(solid(new THREE.BoxGeometry(34.3, 3.2, 2.7), '#8fa9a6', 1), 0, -45, 5))
  for (const x of [-21, 21]) g.add(at(solid(new THREE.CylinderGeometry(0.9, 0.9, 5, 12).rotateX(Math.PI / 2), ...CHROME), x, 0, 2.5))
  return g
}
function rug(w, d, color, edge) {
  const map = canvasTexture(256, x => {
    const h = x.canvas.height
    x.fillStyle = color; x.fillRect(0, 0, 256, h)
    for (let i = 0; i < 5000; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; x.fillRect(Math.random() * 256, Math.random() * h, 2, 1) } // weave
    x.strokeStyle = edge; x.lineWidth = 5; x.strokeRect(11, 11, 234, h - 22); x.lineWidth = 1.5; x.strokeRect(19, 19, 218, h - 38)
  }, Math.round(256 * d / w))
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 1 }))
}
// Our own prints for the picture frames: arches and a sun in the glass colours.
function painting(colors) {
  const map = canvasTexture(256, x => {
    x.fillStyle = '#efe6d6'; x.fillRect(0, 0, 256, 256)
    x.fillStyle = colors[1]; x.beginPath(); x.arc(196, 62, 22, 0, 7); x.fill()
    colors.forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(72 + i * 56, 196, 92 - i * 26, Math.PI, 0); x.fill() })
  })
  map.flipY = false // as glTF textures are
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 })
}

// What stands in each room, in cm from the mirror (x) and from the wall (z). The mirror hangs 108 to 192 cm up, so nothing under it is taller than 105.
// m: a model, or make: a thing built above, or rug: [width, depth, colour, border]. turn, s: rotation and scale.
// on: stands on the floor piece listed before it. y: hangs on the wall, centred this high. top: 1 hangs from the ceiling.
// art: three colours for the print inside a picture frame.
const PROPS = {
  khach: [
    { m: 'Sofa_01', x: 0, z: 44, s: 1.1 },
    { m: 'side_table_tall_01', x: -134, z: 26 }, { m: 'potted_plant_02', x: -134, z: 26, on: 1, turn: 0.6 },
    { m: 'coffee_table_round_01', x: 4, z: 160, s: 0.7 }, { m: 'ceramic_vase_01', x: -8, z: 156, on: 1, s: 0.8 },
    { m: 'mid_century_lounge_chair', x: 172, z: 90, turn: -0.75 }, { m: 'hanging_picture_frame_02', x: 152, y: 160, art: ['#c8553d', '#e3a84a', '#2f5d50'] },
    { rug: [300, 190, '#d9d0bf', '#9a8b74'], x: 10, z: 125 },
  ],
  ngu: [
    { m: 'vintage_day_bed', x: 0, z: 44, s: 0.9 },
    { m: 'painted_wooden_nightstand', x: -124, z: 28 }, { m: 'ceramic_vase_01', x: -124, z: 28, on: 1, turn: 1 },
    { m: 'modern_ceiling_lamp_01', x: -124, z: 30, top: 1 }, { m: 'hanging_picture_frame_01', x: 138, y: 152, art: ['#b86a93', '#e9b872', '#8298a5'] },
    { rug: [230, 150, '#8f6f62', '#e6d9c8'], x: 0, z: 150 },
  ],
  tam: [
    { make: vanity, x: 0, z: -2 }, { m: 'potted_plant_04', x: -38, z: 14, on: 1 },
    { m: 'modern_ceiling_lamp_01', x: -92, z: 26, top: 1 }, { make: towel, x: 118, y: 96 },
    { m: 'potted_plant_02', x: -150, z: 40, turn: 2.2 },
    { rug: [96, 58, '#e9e4d8', '#b9c4c2'], x: 0, z: 88 },
  ],
  cafe: [
    { m: 'round_wooden_table_01', x: 0, z: 60, s: 0.7 }, { m: 'potted_plant_04', x: 0, z: 56, on: 1 },
    { m: 'painted_wooden_chair_01', x: -78, z: 62, turn: 1.2 }, { m: 'painted_wooden_chair_01', x: 78, z: 62, turn: -1.2 },
    { m: 'hanging_industrial_lamp', x: -108, z: 40, top: 1 }, { m: 'hanging_industrial_lamp', x: 108, z: 40, top: 1 },
    { m: 'potted_plant_02', x: -218, z: 36 }, { m: 'hanging_picture_frame_01', x: -218, y: 158, art: ['#0d5a3a', '#f0c36a', '#1f3a5f'] },
    { m: 'modern_arm_chair_01', x: 218, z: 72, turn: -0.6 }, { m: 'hanging_picture_frame_02', x: 218, y: 162, art: ['#1f3a5f', '#c8553d', '#f0c36a'] },
  ],
}

export function createStudio(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 5, 2000)
  const defines = { STUDIO: 1 }
  const blank = canvasTexture(2, () => {})
  const s = { ...lightUniforms(), uRoom: { value: blank }, uYaw: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uCam: { value: blank }, uCamOn: { value: 0 }, uCamAsp: { value: 1.33 } }
  const wall = makeWall(s, defines)
  wall.u.uFloorY.value = FLOOR
  wall.u.uWall.value.set(ROOMS[0].wall)
  wall.u.uMan.value = canvasTexture(256, x => { // a plain standing figure, 200 cm tall canvas
    const p = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill() }
    x.scale(2.56, 2.56); x.fillStyle = '#000'
    p(50, 46.5, 8.2, 11.5); x.fillRect(45, 52, 10, 14)
    x.beginPath(); x.moveTo(45, 62); x.bezierCurveTo(32, 65, 28, 68, 27, 86); x.lineTo(24, 126); x.quadraticCurveTo(27, 131, 30, 126); x.lineTo(35, 88); x.lineTo(36, 112)
    x.lineTo(34, 196); x.quadraticCurveTo(40, 202, 45, 197); x.lineTo(50, 128); x.lineTo(55, 197); x.quadraticCurveTo(60, 202, 66, 196); x.lineTo(64, 112); x.lineTo(65, 88)
    x.lineTo(70, 126); x.quadraticCurveTo(73, 131, 76, 126); x.lineTo(73, 86); x.bezierCurveTo(72, 68, 68, 65, 55, 62); x.fill()
  }, 512)
  scene.add(wall.mesh)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, DEPTH), new THREE.MeshStandardMaterial({ roughness: 0.42, map: blank }))
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, DEPTH / 2 - 3)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1600, 9, 1.6), new THREE.MeshStandardMaterial({ color: '#e9e6e0', roughness: 0.6 }))
  skirt.position.set(0, FLOOR + 4.5, -1.6)
  // Side walls and a ceiling close the room, so a wide swing of the camera never looks past the wall's end into nothing.
  // They reuse the wall's paint: their own coordinates start 800 cm out, far from the mirror's shadow and the sun patch.
  for (const k of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(DEPTH, 1200).translate(800 + DEPTH / 2, 0, 0), wall.mesh.material)
    side.rotation.y = -k * Math.PI / 2; side.position.set(k * SIDE, 0, k < 0 ? 797.5 + DEPTH : -802.5)
    const foot = at(new THREE.Mesh(new THREE.PlaneGeometry(DEPTH, 9), skirt.material), k * (SIDE - 0.8), FLOOR + 4.5, DEPTH / 2 - 2.5)
    foot.rotation.y = side.rotation.y // one-sided like the wall: both vanish together when the camera swings outside the room
    scene.add(side, foot)
  }
  // The ceiling is unlit paint: no light in the room points up, so a lit one comes out as a dark lid.
  scene.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1600, DEPTH).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e4e0d8' })), 0, FLOOR + CEILING, DEPTH / 2 - 2.5))
  const lamp = new THREE.PointLight('#ff4433', 0, 420, 1.3); lamp.position.set(0, 0, 14)
  const sun = new THREE.DirectionalLight('#fff', 0); sun.position.set(-120, 160, 220)
  scene.add(floor, skirt, lamp, sun)

  const blob = canvasTexture(64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) })
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), models = {}, pmrem = new THREE.PMREMGenerator(renderer)
  // Light for the furniture, from a small copy of the room photo: the full one took over 100 MB of graphics memory.
  const furnitureLight = image => pmrem.fromEquirectangular(Object.assign(new THREE.Texture(image), { flipY: false, colorSpace: THREE.SRGBColorSpace, mapping: THREE.EquirectangularReflectionMapping, needsUpdate: true }))
  furnitureLight(Object.assign(document.createElement('canvas'), { width: 1024, height: 512 })).dispose() // its shaders take 0.4 s to build: do that behind the loading screen
  const model = id => (models[id] ??= gltf.loadAsync(`./model/${id}.glb`))

  const rooms = {}, mirrors = {}
  let current = null, props = new THREE.Group()
  scene.add(props)

  async function setRoom(id) {
    const r = ROOMS.find(x => x.id === id)
    rooms[id] ??= (async () => {
      const room = picture(`./room/${id}.webp`, { wrapS: THREE.RepeatWrapping, mapping: THREE.EquirectangularReflectionMapping })
      const plank = picture(`./floor/${r.floor}.webp`, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 })
      plank.repeat.set(9, 4 * DEPTH / 700)
      const [, , ...parts] = await Promise.all([room.ready, plank.ready, ...PROPS[id].map(p => p.m && model(p.m))])
      const group = new THREE.Group()
      let top = 0
      PROPS[id].forEach((p, i) => {
        if (p.rug) return group.add(at(rug(...p.rug), p.x, FLOOR + 0.2, p.z))
        const hung = p.y != null || p.top
        const o = p.make ? p.make() : parts[i].scene.clone()
        o.traverse(c => {
          const name = c.material?.name ?? ''
          if (name.endsWith('_glass') && (c.material.transparent || c.material.transmission)) c.visible = false // clear glass only darkens what is behind it, and costs weak GPUs a second pass
          if (name.endsWith('_artwork')) c.material = painting(p.art)
        })
        o.scale.setScalar((p.make ? 1 : 100) * (p.s ?? 1)); o.rotation.y = p.turn ?? 0; o.position.set(p.x, 0, p.z ?? -2)
        const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3())
        o.position.y = p.top ? FLOOR + CEILING - box.max.y : p.y != null ? FLOOR + p.y - (box.min.y + box.max.y) / 2 : (p.on ? top : FLOOR) - box.min.y
        group.add(o)
        if (p.on || p.top) return
        const shade = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: hung ? 0.7 : 1 })
        if (p.y != null) return group.add(at(new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.35, size.y * 1.3), shade), p.x + 4, FLOOR + p.y - 5, -2.3)) // a soft shadow on the wall
        top = o.position.y + (o.userData.top ?? box.max.y)
        group.add(at(new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.35, size.z * 1.6).rotateX(-Math.PI / 2), shade), (box.min.x + box.max.x) / 2, FLOOR + 0.3, (box.min.z + box.max.z) / 2))
      })
      const maps = new Set([room, plank])
      group.traverse(o => o.material && Object.values(o.material).forEach(v => v?.isTexture && maps.add(v)))
      for (const t of maps) { renderer.initTexture(t); await new Promise(requestAnimationFrame) } // one picture per frame, so nothing stutters
      const env = furnitureLight(await createImageBitmap(room.image, { resizeWidth: 1024, resizeHeight: 512, resizeQuality: 'high' })).texture
      scene.environment ??= env
      // compile off the main thread, before anything is shown
      await renderer.compileAsync(group, camera, scene)
      return { room, plank, group, env }
    })().catch(e => { delete rooms[id]; throw e })
    setRoom.last = id
    const k = await rooms[id]
    if (setRoom.last !== id) return // the visitor already picked another room
    s.uRoom.value = k.room; s.uYaw.value = r.yaw
    scene.environment = k.env; scene.environmentRotation.y = r.yaw - Math.PI
    floor.material.map = k.plank
    scene.remove(props); props = k.group; scene.add(props)
    wall.u.uTile.value = r.tile || 0
    const c = new THREE.Color(r.wall)
    gsap.to(wall.u.uWall.value, { r: c.r, g: c.g, b: c.b, duration: 0.8, overwrite: true })
  }

  function setMirror(id, animate = true) {
    const m = MIRRORS.find(x => x.id === id)
    const it = (mirrors[id] ??= makeMirror({ ...m, rain: 0 }, s, defines))
    if (current === it) return
    if (current) scene.remove(current.group)
    current = it
    scene.add(it.group)
    wall.u.uSil.value = it.sil
    gsap.killTweensOf([it.u.uAsm, it.u.uLead])
    if (!animate) { it.u.uAsm.value = it.u.uLead.value = 1; return }
    gsap.fromTo(it.u.uAsm, { value: 0.45 }, { value: 1, duration: 1.5, ease: 'power2.out' })
    gsap.fromTo(it.u.uLead, { value: 0 }, { value: 1, duration: 0.9, delay: 0.9 })
  }
  function setGlass(key) {
    glassColors(key).forEach((c, i) => gsap.to(current.u['uC' + i].value, { r: c.r, g: c.g, b: c.b, duration: 0.7, overwrite: true }))
    const glow = glassColors(key)[1].multiplyScalar(1.25)
    gsap.to(s.uLedCol.value, { r: glow.r, g: glow.g, b: glow.b, duration: 0.7, overwrite: true })
    lamp.color.copy(glow)
  }
  const state = { hour: 16, led: 0 }
  function light() {
    const h = THREE.MathUtils.clamp(state.hour, 5, 23), i = Math.max(1, DAY.findIndex(d => d.h >= h)), a = DAY[i - 1], b = DAY[i], t = (h - a.h) / (b.h - a.h)
    const mix = k => THREE.MathUtils.lerp(a[k], b[k], t)
    s.uSunCol.value.lerpColors(a.c, b.c, t); s.uTint.value.lerpColors(a.t, b.t, t)
    s.uSunAmt.value = mix('a'); s.uSunX.value = mix('x'); s.uAmb.value = mix('m'); s.uLed.value = state.led
    const lum = s.uTint.value.r * 0.3 + s.uTint.value.g * 0.59 + s.uTint.value.b * 0.11
    scene.environmentIntensity = 0.1 + lum * 1.5; sun.color.copy(s.uSunCol.value); sun.intensity = s.uSunAmt.value * 2.4
    lamp.intensity = state.led * 260 * (1.25 - lum)
  }
  const setHour = h => { state.hour = h; light() }
  const setLed = on => gsap.to(state, { led: on ? 1 : 0, duration: 0.7, ease: on ? 'bounce.out' : 'power2.out', onUpdate: light, overwrite: true })
  let person = false
  const resetZoom = () => { view.tz = portrait && person ? 1.55 : 1 } // step back so the whole figure fits a phone
  const setPerson = on => {
    person = on; resetZoom()
    gsap.to(wall.u.uPerson, { value: on ? 1 : 0, duration: 0.6, overwrite: true })
  }

  let stream = null, video = null
  async function setCamera(on) {
    if (!on) {
      stream?.getTracks().forEach(t => t.stop()); stream = null
      gsap.to(s.uCamOn, { value: 0, duration: 0.5 })
      return
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false })
    video ??= Object.assign(document.createElement('video'), { muted: true, playsInline: true })
    video.srcObject = stream
    await video.play()
    s.uCam.value = new THREE.VideoTexture(video); s.uCam.value.colorSpace = THREE.SRGBColorSpace
    s.uCamAsp.value = video.videoWidth / video.videoHeight
    gsap.to(s.uCamOn, { value: 0.94, duration: 0.8 })
  }

  const ZOOM = [0.42, 2.2] // furthest out, the camera is still inside the room's DEPTH
  const view = { yaw: 0.28, pitch: 0.03, zoom: 1, ty: 0.28, tp: 0.03, tz: 1 }
  const zoom = f => { view.tz = THREE.MathUtils.clamp(view.tz * f, ...ZOOM) }
  function drag(dx, dy) {
    view.ty = THREE.MathUtils.clamp(view.ty - dx * 0.0045, -0.95, 0.95)
    view.tp = THREE.MathUtils.clamp(view.tp + dy * 0.003, -0.22, 0.3)
  }
  let portrait = false, size = null, aimDrop = 22
  const lens = { x: 0, y: 0, d: 420 }, goal = { ...lens }
  function update(time, dt) {
    s.uTime.value = time
    const k = 1 - Math.exp(-dt * 7)
    view.yaw += (view.ty - view.yaw) * k; view.pitch += (view.tp - view.pitch) * k; view.zoom += (view.tz - view.zoom) * k
    for (const a in lens) lens[a] += (goal[a] - lens[a]) * k // glide when the panel changes size
    if (size) camera.setViewOffset(...size, lens.x, lens.y, ...size)
    const d = lens.d * view.zoom, y = -aimDrop * THREE.MathUtils.smoothstep(view.zoom, ZOOM[0], 1)
    camera.position.set(Math.sin(view.yaw) * d * Math.cos(view.pitch), y + Math.sin(view.pitch) * d, Math.cos(view.yaw) * d * Math.cos(view.pitch))
    camera.lookAt(0, y, 0)
  }
  function resize(w, h, pw, ph, free) { // free: the part of the screen the panel leaves open
    const first = !size, half = Math.tan(THREE.MathUtils.degToRad(15))
    size = [w, h]; portrait = free.w / free.h < 0.9; aimDrop = portrait ? 12 : 22
    wall.u.uPersonX.value = portrait ? -52 : -78
    goal.x = w / 2 - (free.x + free.w / 2); goal.y = h / 2 - (free.y + free.h / 2)
    goal.d = Math.max((portrait ? 66 : 96) / half / (free.h / h), (portrait ? 41 : 62) / half / (free.w / h))
    if (first) Object.assign(lens, goal)
    camera.aspect = w / h; camera.updateProjectionMatrix()
    s.uRes.value.set(pw, ph)
  }
  light()
  const compile = () => renderer.compileAsync(scene, camera)
  return { compile, scene, camera, update, resize, drag, zoom, resetZoom, setRoom, setMirror, setGlass, setHour, setLed, setPerson, setCamera, view }
}
