// Geometry and shaders for a stained-glass mirror and the wall it hangs on.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLASS } from './data.js'

// Cloudy noise is drawn once into a repeating picture (32 units wide) and looked up afterwards.
// Working it out per pixel per frame was more than half of the GPU time.
const NOISE = /* glsl */`
uniform sampler2D uNoise;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fbm(vec2 p){ return texture(uNoise, p / 32.).r; }
float noise(vec2 p){ return texture(uNoise, p / 32.).g; }
`
function noiseTexture(size = 512, units = 32) {
  const data = new Uint8Array(size * size * 2), sum = new Float32Array(size * size)
  for (let o = 0, amp = 0.5 / 0.9375, n = units; o < 4; o++, amp /= 2, n *= 2) {
    const grid = Float32Array.from({ length: n * n }, Math.random), step = n / size
    for (let y = 0, k = 0; y < size; y++) {
      const gy = y * step, y0 = gy | 0, fy = gy - y0, v = fy * fy * (3 - 2 * fy), a = y0 * n, b = ((y0 + 1) % n) * n
      for (let x = 0; x < size; x++, k++) {
        const gx = x * step, x0 = gx | 0, fx = gx - x0, u = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % n
        const top = grid[a + x0] + (grid[a + x1] - grid[a + x0]) * u, low = grid[b + x0] + (grid[b + x1] - grid[b + x0]) * u
        const val = top + (low - top) * v
        sum[k] += val * amp
        if (!o) data[k * 2 + 1] = val * 255
      }
    }
  }
  sum.forEach((v, k) => { data[k * 2] = v * 255 })
  const t = new THREE.DataTexture(data, size, size, THREE.RGFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.needsUpdate = true
  return t
}
const uNoise = { value: noiseTexture() }

// What the mirror sees. Story: a photographed sky fixed to the screen, so diving in is seamless.
// Studio: a photographed room, corrected for the viewer's position.
const ENV = /* glsl */`
uniform float uTime; uniform vec2 uRes;
#ifdef STUDIO
  uniform sampler2D uRoom; uniform float uYaw; uniform vec3 uTint;
  vec3 look(vec3 pos, vec3 dir, float lod){
    vec3 c = vec3(0., -10., 210.); float R = 330.; vec3 o = pos - c;
    float b = dot(o, dir); float t = -b + sqrt(max(0., b * b - dot(o, o) + R * R));
    vec3 d = normalize(o + dir * t);
    vec2 uv = vec2(fract((atan(d.z, d.x) + uYaw) / 6.2831853), .5 + asin(clamp(d.y, -1., 1.)) / 3.1415927);
    return textureLod(uRoom, uv, lod).rgb * uTint;
  }
#else
  uniform sampler2D uSkyA, uSkyB; uniform float uMix;
  vec2 skyUv(vec2 frag){
    vec2 s = frag / uRes - .5; float ra = uRes.x / uRes.y, ta = 1.766;
    s *= ra > ta ? vec2(1., ta / ra) : vec2(ra / ta, 1.);
    return s * .84 + .5 + vec2(sin(uTime * .05) * .035, 0.);
  }
  vec3 sky(vec2 uv, float lod){ return mix(textureLod(uSkyA, uv, lod).rgb, textureLod(uSkyB, uv, lod).rgb, uMix); }
#endif
`

// Light through a window with leaves outside, in wall centimetres.
const SUN = /* glsl */`
uniform vec3 uSunCol; uniform float uSunAmt, uSunX, uAmb, uLed; uniform vec3 uLedCol;
float sunPatch(vec2 p){
  vec2 q = vec2(p.x - uSunX - p.y * .42, p.y - 6. - (p.x - uSunX) * .1);
  vec2 cell = vec2(34., 44.);
  vec2 g = abs(fract(q / cell + .5) - .5) * cell;
  float soft = 1.6 + abs(p.y + 70.) * .022;
  float bars = smoothstep(cell.x * .5 - 1.6, cell.x * .5 - 1.6 - soft, g.x) * smoothstep(cell.y * .5 - 1.6, cell.y * .5 - 1.6 - soft, g.y);
  float win = smoothstep(51., 51. - soft * 2., abs(q.x)) * smoothstep(66., 66. - soft * 2., abs(q.y));
  vec2 w = p * .045 + vec2(sin(uTime * .35 + p.y * .02), cos(uTime * .27 + p.x * .02)) * .22;
  float leaf = smoothstep(.36, .58, fbm(w + fbm(w * 1.9) * .9));
  return bars * win * mix(.22, 1., leaf);
}
`

const ASSEMBLE = /* glsl */`
attribute vec3 aC; attribute vec4 aS;
uniform float uAsm, uTime;
varying vec3 vN, vW; varying vec2 vP; varying vec4 vS; varying float vE;
mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c;
  return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
void main(){
  float p = clamp(uAsm * 1.7 - aS.x * .7, 0., 1.); p = p * p * (3. - 2. * p);
  float e = 1. - p;
  mat3 r = rot(normalize(aS.yzw - .5 + .001), e * (1.4 + aS.y * 4. + uTime * .12 * (aS.z - .3)));
  vec3 far = vec3((aS.y - .5) * 250., (aS.z - .5) * 130., aS.w * 130. - 40.);
  far.y += sin(uTime * .4 + aS.x * 20.) * 4.;
  vec3 pos = r * (position - aC) + aC + far * e;
  vP = position.xy; vS = aS; vE = e;
  vN = normalize(mat3(modelMatrix) * r * normal);
  vec4 w = modelMatrix * vec4(pos, 1.); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const GLASS_FRAG = /* glsl */`
varying vec3 vN, vW; varying vec2 vP; varying vec4 vS; varying float vE;
uniform vec3 uC0, uC1, uC2;
${NOISE}${ENV}${SUN}
void main(){
  // opalescent streaks, each piece cut from the sheet at its own angle
  float a = (vS.y - .5) * 1.5; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vP + vS.xw * 90.;
  float w = fbm(q * vec2(.16, .05));
  float s = fbm(vec2(q.x * .55 + w * 5., q.y * .07 + w * 1.2));
  float fine = fbm(vec2(q.x * 1.9 + w * 8., q.y * .16));
  s = clamp((s - .5) * 1.7 + .5 + (fine - .5) * .35 + (vS.z - .5) * .3, 0., 1.);
  vec3 col = mix(uC0, uC1, smoothstep(.12, .52, s)); col = mix(col, uC2, smoothstep(.56, .98, s) * .85);

  vec3 n = normalize(vN + vec3(noise(q * .5) - .5, noise(q * .5 + 40.) - .5, 0.) * .16);
  vec3 v = normalize(cameraPosition - vW), r = reflect(-v, n);
  float f = .05 + .6 * pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  float sun = sunPatch(vW.xy) * uSunAmt * (1. - vE);
  vec3 lit = col * (uAmb * (.82 + .18 * n.y) + sun * uSunCol * .9);
  #ifdef STUDIO
    lit *= uTint; vec3 refl = look(vW, r, 4.);
  #else
    vec3 refl = sky(skyUv(gl_FragCoord.xy) + n.xy * .5, 6.);
    lit = mix(lit, col * (.35 + 1.1 * refl), vE * .7);
  #endif
  lit += refl * f + uSunCol * pow(max(0., dot(r, normalize(vec3(.35, .6, .7)))), 60.) * (.12 + uSunAmt * .5);
  // back light: the glass burns brighter than its own colour
  lit = mix(lit, col * (.95 + s * 1.1) + uC2 * (.1 + .5 * s * s), uLed * .94);
  gl_FragColor = vec4(lit, 1.);
  #include <colorspace_fragment>
}`

const MIRROR_FRAG = /* glsl */`
varying vec3 vN, vW; varying vec2 vP; varying vec4 vS; varying float vE;
uniform float uDive, uRain;
#ifdef STUDIO
  uniform sampler2D uCam; uniform float uCamOn, uCamAsp;
#endif
${NOISE}${ENV}${SUN}
vec2 drops(vec2 p, float size, float speed){ // offset caused by water drops on the surface
  vec2 g = p / size; g.y += uTime * speed; vec2 id = floor(g); vec2 f = fract(g) - .5;
  float h = hash(id + 3.7); vec2 c = (vec2(hash(id), hash(id + 9.1)) - .5) * .5; vec2 d = f - c; d.y *= .8;
  float m = smoothstep(.26 * h, .02, length(d)) * step(.45, h);
  return d * m;
}
void main(){
  vec3 n = normalize(vN);
  vec2 tilt = (vS.yz - .5) * .035 + (vec2(noise(vP * .09 + vS.x * 9.), noise(vP * .09 + 50.)) - .5) * .012; // hand-set pieces never sit flat
  if(uRain > .01){ tilt += (drops(vP, 1.7, .0) + drops(vP + 7., 3.4, .1)) * -.42 * uRain; }
  vec3 v = normalize(cameraPosition - vW); float ndv = clamp(dot(n, v), 0., 1.);
  #ifdef STUDIO
    vec3 r = reflect(-v, normalize(n + vec3(tilt, 0.) * .35));
    r = normalize(vec3(r.x * 1.7, r.y * 1.7 - .13, r.z)); // slightly convex and tipped down: a small mirror still shows the furniture
    vec3 col = look(vW, r, 0.) * .96;
    if(uCamOn > .001){
      vec2 c = vec2(-(vP.x + r.x * 40.) / (92. * uCamAsp), (vP.y + r.y * 40.) / 92.) + .5 + tilt * .8;
      vec2 cc = clamp(c, 0., 1.);
      col = mix(col, texture2D(uCam, cc).rgb, uCamOn);
    }
  #else
    vec2 uv = skyUv(gl_FragCoord.xy) + (tilt + n.xy * (.12 + vE * .3)) * (1. - uDive);
    vec3 col = sky(uv, 0.);
    col = mix(col, mix(col * 1.12 + .03, vec3(1.), pow(1. - ndv, 3.) * .6), (1. - uDive) * mix(.4, 1., vE));
  #endif
  col += uLedCol * uLed * .018 * (1. - uDive);
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`

const LEAD_VERT = /* glsl */`
attribute vec3 aDir; attribute float aT; uniform float uLead; varying vec3 vN, vW;
void main(){
  float g = smoothstep(0., .25, uLead * 1.25 - aT);
  vec4 w = modelMatrix * vec4(position + aDir * g, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * aDir);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const LEAD_FRAG = /* glsl */`
varying vec3 vN, vW;
${NOISE}${ENV}${SUN}
void main(){
  vec3 n = normalize(vN + (noise(vW.xy * 2.2) - .5) * .5), v = normalize(cameraPosition - vW), r = reflect(-v, n);
  #ifdef STUDIO
    vec3 e = look(vW, r, 5.);
  #else
    vec3 e = sky(skyUv(gl_FragCoord.xy) + n.xy * .4, 7.);
  #endif
  vec3 col = vec3(.006, .007, .009) + e * (.02 + .3 * pow(max(0., n.y * .6 + n.z * .35), 3.)) + uSunCol * sunPatch(vW.xy) * uSunAmt * .05;
  gl_FragColor = vec4(col + uLedCol * uLed * .015, 1.);
  #include <colorspace_fragment>
}`

const WALL_FRAG = /* glsl */`
varying vec2 vP;
uniform vec3 uWall; uniform sampler2D uSil; uniform float uReveal, uTile, uPerson, uPersonX, uFloorY; uniform sampler2D uMan;
uniform sampler2D uPhoto; uniform float uPhotoOn, uPhotoAsp;
${NOISE}${ENV}${SUN}
vec4 sil(vec2 p, float lod){ // painted silhouette of the mirror, 160 cm square
  vec2 uv = p / 160. + .5; vec2 e = smoothstep(vec2(0.), vec2(.03), uv) * smoothstep(vec2(1.), vec2(.97), uv);
  return textureLod(uSil, uv, lod) * e.x * e.y;
}
void main(){
  vec2 p = vP;
  #ifndef STUDIO
    float shut = 1.;
    if(uReveal < 1.){ // the wall closes in from the edges, leaving the sky only inside the mirror
      float r = mix(330., -40., uReveal);
      shut = smoothstep(r - 22., r + 22., length(p * vec2(.8, 1.)) + (fbm(p * .035) - .5) * 60.);
      if(shut <= 0.){ gl_FragColor = vec4(sky(skyUv(gl_FragCoord.xy), 0.), 1.);
        #include <colorspace_fragment>
        return; }
    }
  #endif
  float grain = fbm(p * .55) * .6 + noise(p * 3.1) * .4, broad = fbm(p * .018 + 4.);
  vec3 wall = uWall * (.94 + .1 * broad + .055 * (grain - .5));
  if(uTile > .5){
    vec2 t = vec2(p.x + (mod(floor(p.y / 7.5), 2.) < .5 ? 0. : 7.5), p.y) / vec2(15., 7.5); vec2 f = abs(fract(t) - .5) * vec2(15., 7.5);
    float gr = smoothstep(7.5, 7.28, f.x) * smoothstep(3.75, 3.53, f.y);
    wall *= mix(.8, .97 + .07 * hash(floor(t)), gr);
  }
  float sun = sunPatch(p);
  vec2 off = vec2(7. - uSunX * .05, -8.);
  vec4 sh = sil(p - off, 1.8), ao = sil(p - vec2(0., -1.5), 4.2);
  float amb = uAmb * (1. - .42 * ao.a) * (1. - .22 * smoothstep(60., 260., length(p)));
  vec3 light = vec3(amb) + uSunCol * sun * uSunAmt * (1. - sh.a);
  // sunlight that came through the coloured glass lands on the wall as colour
  light = light * (1. - .3 * sh.a * min(1., uSunAmt * 2.)) + sh.rgb * uSunCol * uSunAmt * (.45 + .75 * sun);
  if(uPerson > .01){ // someone 165 cm tall stands next to it
    vec2 q = vec2((p.x - uPersonX + 50.) / 100., (p.y - uFloorY) / 200.);
    if(q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) light *= 1. - textureLod(uMan, q, 1.6).a * .5 * uPerson;
  }
  vec3 col = wall * light;
  #ifdef STUDIO
    col *= uTint;
    if(uPhotoOn > .5){ // the visitor's own wall: their photo covers the screen and only the mirror's shadow falls on it
      vec2 s = gl_FragCoord.xy / uRes - .5; float a = uRes.x / uRes.y / uPhotoAsp;
      col = texture2D(uPhoto, s * (a > 1. ? vec2(1., 1. / a) : vec2(a, 1.)) + .5).rgb * (1. - .35 * ao.a) * (1. - .25 * sh.a);
    }
  #endif
  // LED glow: the silhouette, blurred at several sizes
  if(uLed > .001){
    float halo = sil(p, 3.6).a * .9 + sil(p, 4.7).a * .8 + sil(p, 5.6).a * .7 + sil(p, 6.6).a * .55;
    col += (uWall * .55 + .22) * uLedCol * (halo + .34 * exp(-length(p) / 120.)) * uLed;
  }
  #ifndef STUDIO
    if(shut < 1.) col = mix(sky(skyUv(gl_FragCoord.xy), 0.), col, shut);
  #endif
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
  #include <colorspace_fragment>
}`

const toShape = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))
const rand = s => { const x = Math.sin(s * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }

function pieces(list, depth, z, seed) {
  return mergeGeometries(list.map((pts, i) => {
    const g = new THREE.ExtrudeGeometry(toShape(pts), { depth, bevelThickness: 0.07, bevelSize: 0.07, bevelOffset: -0.07, bevelSegments: 1, curveSegments: 1 })
    g.translate(0, 0, z)
    g.computeBoundingBox()
    const c = g.boundingBox.getCenter(new THREE.Vector3()), n = g.attributes.position.count
    const k = seed + i * 4.37, s = [rand(k), rand(k + 1), rand(k + 2), rand(k + 3)]
    g.setAttribute('aC', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3))
    g.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => s).flat(), 4))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }))
}

// Rounded beads of lead. TubeGeometry twists at sharp corners, and these lines are flat, so a plain sweep does it.
function lead(lines) {
  const pos = [], dir = [], t = [], idx = [], SIDES = 7
  lines.forEach(({ pts, closed, w }, li) => {
    const path = new THREE.CurvePath()
    const v = pts.map(p => new THREE.Vector2(...p))
    if (closed) v.push(v[0].clone())
    for (let i = 1; i < v.length; i++) if (v[i].distanceTo(v[i - 1]) > 0.01) path.add(new THREE.LineCurve(v[i - 1], v[i]))
    const n = Math.max(2, Math.round(path.getLength() / 0.7)), q = path.getSpacedPoints(n), base = pos.length / 3
    for (let i = 0; i <= n; i++) {
      const a = q[i ? i - 1 : closed ? n - 1 : 0], b = q[i < n ? i + 1 : closed ? 1 : n]
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l
      for (let s = 0; s < SIDES; s++) {
        const f = s / (SIDES - 1) * Math.PI
        pos.push(q[i].x, q[i].y, 0.5)
        dir.push(nx * Math.cos(f) * w, ny * Math.cos(f) * w, Math.sin(f) * w * 0.8 - 0.05)
        t.push(rand(li + 0.3) * 0.5 + (i / n) * 0.5)
        if (i < n && s < SIDES - 1) { const k = base + i * SIDES + s; idx.push(k, k + 1, k + SIDES, k + 1, k + SIDES + 1, k + SIDES) }
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1))
  g.setIndex(idx)
  return g
}

// Pictures are decoded in the background; three's TextureLoader decodes them while drawing, which freezes the page.
const bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
export function picture(url, settings) {
  const t = Object.assign(new THREE.Texture(), { flipY: false, colorSpace: THREE.SRGBColorSpace }, settings)
  t.ready = bitmaps.loadAsync(url).then(image => { t.image = image; t.needsUpdate = true })
  return t
}
export function canvasTexture(size, draw, height = size) {
  const c = document.createElement('canvas'); c.width = size; c.height = height
  draw(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function silhouette(m, palette) {
  return canvasTexture(512, x => {
    x.translate(256, 256); x.scale(512 / 160, -512 / 160)
    const fill = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(p => x.lineTo(...p)); x.fill() }
    fill(m.outline, '#000')
    m.glass.forEach((g, i) => fill(g, palette[i % 3 === 2 ? 2 : 1]))
  })
}

export const glassColors = key => GLASS[key].c.map(c => new THREE.Color(c))

// shared: uniforms used by the whole scene (time, sky or room, sun, LED).
export function makeMirror(m, shared, defines = {}, seed = 1) {
  const [c0, c1, c2] = glassColors(m.kinh)
  const u = { uAsm: { value: 1 }, uLead: { value: 1 }, uDive: { value: 0 }, uRain: { value: m.rain || 0 }, uC0: { value: c0 }, uC1: { value: c1 }, uC2: { value: c2 } }
  const uniforms = { ...shared, ...u }
  const mat = (vertexShader, fragmentShader, side = THREE.FrontSide) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader, fragmentShader, side })
  const group = new THREE.Group()
  group.add(
    new THREE.Mesh(pieces(m.glass, 0.3, 0.1, seed), mat(ASSEMBLE, GLASS_FRAG)),
    new THREE.Mesh(pieces(m.cells, 0.25, 0.1, seed + 500), mat(ASSEMBLE, MIRROR_FRAG)),
    new THREE.Mesh(lead([{ pts: m.outline, closed: true, w: 0.42 }, ...m.cells.map(pts => ({ pts, closed: true, w: 0.27 })), ...m.cuts.map(pts => ({ pts, w: 0.22 }))]), mat(LEAD_VERT, LEAD_FRAG, THREE.DoubleSide)),
  )
  // pieces fly far outside their resting bounds
  group.children.forEach(c => { c.frustumCulled = false })
  return { group, u, sil: silhouette(m, GLASS[m.kinh].c) }
}

export function makeWall(shared, defines = {}) {
  const u = { uWall: { value: new THREE.Color() }, uSil: { value: null }, uReveal: { value: 1 }, uTile: { value: 0 }, uPerson: { value: 0 }, uPersonX: { value: -78 }, uMan: { value: null }, uFloorY: { value: -150 }, uPhoto: { value: null }, uPhotoOn: { value: 0 }, uPhotoAsp: { value: 1 } }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1200), new THREE.ShaderMaterial({
    uniforms: { ...shared, ...u }, defines,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: WALL_FRAG,
  }))
  mesh.position.z = -2.5
  return { mesh, u }
}

export const lightUniforms = () => ({
  uNoise, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  uSunCol: { value: new THREE.Color() }, uSunAmt: { value: 0 }, uSunX: { value: 0 }, uAmb: { value: 1 }, uLed: { value: 0 }, uLedCol: { value: new THREE.Color('#ff3b2e') },
})
