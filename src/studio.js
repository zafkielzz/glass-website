// Phòng thử: one mirror on a wall, reflecting a photographed room.
import * as THREE from 'three'
import gsap from 'gsap'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MIRRORS, ROOMS } from './data.js'
import { canvasTexture, glassColors, lightUniforms, makeMirror, makeWall, picture } from './glass.js'

const FLOOR = -150 // the mirror's centre hangs 150 cm above the floor
// hour, sun colour, sun strength, light patch position, room tint, ambient
const DAY = [
  [5, '#ffb7a0', 0.08, -110, '#6d7396', 0.8], [7, '#ffd2a0', 0.6, -95, '#d8cfd0', 0.82], [10, '#fff1d0', 0.6, -50, '#ffffff', 0.84],
  [13, '#fffaf0', 0.45, 10, '#ffffff', 0.9], [16, '#ffe2ac', 0.6, 60, '#fff3e2', 0.84], [18, '#ff9e4d', 0.8, 105, '#eab58c', 0.72],
  [19.5, '#8a6fb0', 0.1, 120, '#5b5478', 0.7], [23, '#5b6cc0', 0.04, 130, '#34385c', 0.68],
].map(([h, c, a, x, t, m]) => ({ h, c: new THREE.Color(c), a, x, t: new THREE.Color(t), m }))
// model, x, stands on the piece before it?, z, turn
const PROPS = {
  khach: [['modern_wooden_cabinet', 6, 0, 26, 0], ['potted_plant_02', -52, 1, 26, 0.6], ['ceramic_vase_01', 58, 1, 28, 0]],
  ngu: [['mid_century_lounge_chair', 88, 0, 62, -0.6], ['side_table_tall_01', -78, 0, 30, 0], ['ceramic_vase_01', -78, 1, 30, 1]],
  tam: [['side_table_tall_01', 74, 0, 28, 0], ['potted_plant_04', 74, 1, 28, 0]],
  cafe: [['modern_arm_chair_01', 88, 0, 60, -0.5], ['potted_plant_02', -84, 0, 34, 0]],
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

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 700), new THREE.MeshStandardMaterial({ roughness: 0.42, map: blank }))
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, 347)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1600, 9, 1.6), new THREE.MeshStandardMaterial({ color: '#e9e6e0', roughness: 0.6 }))
  skirt.position.set(0, FLOOR + 4.5, -1.6)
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
      plank.repeat.set(9, 4)
      const [, , ...parts] = await Promise.all([room.ready, plank.ready, ...PROPS[id].map(p => model(p[0]))])
      const group = new THREE.Group()
      let top = 0
      PROPS[id].forEach(([, x, onTop, z, turn], i) => {
        const o = parts[i].scene.clone(); o.scale.setScalar(100); o.position.set(x, onTop ? top : FLOOR, z); o.rotation.y = turn
        group.add(o)
        if (onTop) return
        const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3())
        top = box.max.y
        const b = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.35, size.z * 1.6), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }))
        b.rotation.x = -Math.PI / 2; b.position.set(x, FLOOR + 0.3, z); group.add(b)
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
    scene.remove(props); props = k.group; props.visible = !photo; scene.add(props)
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
  const resetZoom = () => { view.tz = photo ? 1.6 : portrait && person ? ZOOM[1] : 1 } // step back so the whole figure fits a phone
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

  // The visitor's own wall: their photo stays fixed on the screen and dragging slides the mirror over it.
  // image: an ImageBitmap decoded upside down, or null to go back to the rooms.
  let photo = null
  const pan = { x: 0, y: 0 }
  function setPhoto(image) {
    photo?.dispose()
    photo = image && Object.assign(new THREE.Texture(image), { flipY: false, colorSpace: THREE.SRGBColorSpace, needsUpdate: true })
    wall.u.uPhoto.value = photo; wall.u.uPhotoOn.value = photo ? 1 : 0
    if (photo) wall.u.uPhotoAsp.value = image.width / image.height
    floor.visible = skirt.visible = props.visible = !photo
    pan.x = pan.y = 0; view.ty = photo ? 0 : 0.28; view.tp = photo ? 0 : 0.03; resetZoom()
  }

  const ZOOM = [0.42, 1.55]
  const view = { yaw: 0.28, pitch: 0.03, zoom: 1, ty: 0.28, tp: 0.03, tz: 1 }
  const zoom = f => { view.tz = THREE.MathUtils.clamp(view.tz * f, ZOOM[0], photo ? 2.4 : ZOOM[1]) } // 2.4 and the 0.4 below: the camera never sees past the wall's edge
  function drag(dx, dy) {
    if (photo) { for (const [a, d, max] of [['x', dx, size[0]], ['y', dy, size[1]]]) pan[a] = THREE.MathUtils.clamp(pan[a] - d, -0.4 * max, 0.4 * max); return }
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
    if (size) camera.setViewOffset(...size, lens.x + pan.x, lens.y + pan.y, ...size)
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
  return { compile, scene, camera, update, resize, drag, zoom, resetZoom, setRoom, setMirror, setGlass, setHour, setLed, setPerson, setCamera, setPhoto, view }
}
