// Six hours, six mirrors. Everything is a function of scroll, so it plays backwards too.
import * as THREE from 'three'
import { MIRRORS } from './data.js'
import { lightUniforms, makeMirror, makeWall } from './glass.js'

export const INTRO = 2.2, CHAPTER = 2.6 // lengths in screens
export const LENGTH = INTRO + CHAPTER * MIRRORS.length
const HOLD = 0.24 // chapter 1 skips the pull-out: the intro already placed it

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp
const ease = (a, b, v) => THREE.MathUtils.smootherstep(v, a, b)

// Where are we? { intro: 0..1 | null, i, p, hour }
export function locate(screens) {
  if (screens < INTRO) return { intro: clamp(screens / INTRO, 0, 1), i: 0, p: HOLD, hour: lerp(4.9, MIRRORS[0].gio, clamp(screens / INTRO, 0, 1)) }
  const c = clamp((screens - INTRO) / CHAPTER, 0, MIRRORS.length - 0.0001)
  const i = Math.floor(c), raw = c - i, p = i ? raw : HOLD + raw * (1 - HOLD)
  const next = MIRRORS[i + 1]
  return { intro: null, i, p, hour: next ? lerp(MIRRORS[i].gio, next.gio, ease(0.7, 1, p)) : MIRRORS[i].gio }
}
// Scroll position (in screens) where chapter i is fully composed.
export const screenOf = i => INTRO + CHAPTER * (i ? i + 0.42 : 0.2)

export function createStory(loader) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 1500)
  const skies = MIRRORS.map(m => {
    const t = loader.load(`./sky/${m.id}.webp`)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping
    return t
  })
  const s = { ...lightUniforms(), uSkyA: { value: skies[0] }, uSkyB: { value: skies[1] }, uMix: { value: 0 } }
  const wall = makeWall(s)
  scene.add(wall.mesh)
  const items = MIRRORS.map((m, i) => { const it = makeMirror(m, s, {}, 1 + i * 31); it.group.visible = !i; scene.add(it.group); return it })
  let portrait = false

  function update(at, time, pointer) {
    const { intro, i, p } = at, m = MIRRORS[i], it = items[i], last = i === MIRRORS.length - 1
    items.forEach((x, k) => {
      const loose = intro !== null && k !== i // glass of the other five drifts past us while the first mirror comes together
      x.group.visible = k === i || (loose && intro < 0.6)
      x.group.position.set(loose ? 22 : 0, loose ? 14 : 0, loose ? intro * 420 : 0)
      if (loose) { x.u.uAsm.value = x.u.uLead.value = 0; x.u.uDive.value = 0 }
    })
    s.uTime.value = time
    s.uSkyA.value = skies[i]; s.uSkyB.value = skies[i + 1] || skies[i]
    wall.u.uSil.value = it.sil; wall.u.uWall.value.set(m.wall)

    const q = intro ?? 1
    it.u.uAsm.value = i ? 1 : ease(0.1, 0.72, q)
    it.u.uLead.value = i ? 1 : ease(0.6, 0.86, q)
    wall.u.uReveal.value = i ? 1 : ease(0.7, 1, q)

    // out of one mirror, into the next
    const out = i ? 1 - ease(0, HOLD, p) : 0, dive = last ? 0 : ease(0.7, 1, p), near = Math.max(out, dive)
    s.uMix.value = last ? 0 : ease(0.8, 0.985, p)
    it.u.uDive.value = ease(0.55, 1, near)

    const hold = clamp((p - HOLD) / (0.72 - HOLD), 0, 1)
    s.uSunCol.value.set(m.sun[0]); s.uSunAmt.value = m.sun[1]; s.uSunX.value = lerp(m.at[0], m.at[1], p); s.uAmb.value = m.amb
    // the lamp comes on with a small stutter
    const lit = m.led ? ease(0.2, 0.34, p) : 0
    s.uLed.value = lit * (lit < 1 && lit > 0 ? 0.75 + 0.25 * Math.sin(p * 900) : 1)

    const half = Math.tan(THREE.MathUtils.degToRad(15)), asp = camera.aspect
    // fit: 114 cm tall view, or 84 cm wide on phones
    const far = Math.max(57 / half, 40 / half / asp) * (intro === null ? 1 : lerp(1.12, 1, ease(0.2, 1, q))) * (last ? 1 + 0.18 * ease(0.72, 1, p) : 1)
    const close = m.eye[2] * 0.9 / (half * Math.hypot(1, asp))
    const d = Math.exp(lerp(Math.log(far), Math.log(close), near))
    const aim = ease(0, 0.8, near)
    const cx = portrait ? 0 : -far * half * asp * 0.05, cy = portrait ? -far * half * 0.3 : 0
    const sway = 1 - near
    camera.position.set(lerp(cx, m.eye[0], aim) + ((hold - 0.5) * 34 + pointer.x * 9) * sway, lerp(cy, m.eye[1], aim) + (pointer.y * 6 + 3) * sway, d + 0.5)
    camera.lookAt(lerp(cx, m.eye[0], aim), lerp(cy, m.eye[1], aim), 0)
  }
  const resize = (w, h, pw, ph) => { camera.aspect = w / h; portrait = w / h < 0.8; camera.updateProjectionMatrix(); s.uRes.value.set(pw, ph) }
  return { scene, camera, update, resize, items, shared: s, wall }
}
