// Turns hand-drawn outlines + ribs into the real pieces of a stained-glass mirror:
// mirror cells, coloured glass pieces and lead lines. Run: npm run mirrors
// All drawings here are our own. Units are centimetres, y points up, origin = centre.
import fs from 'node:fs'
import assert from 'node:assert'
import ClipperLib from 'clipper-lib'

const S = 1000 // clipper works on integers
const up = p => p.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }))
const down = p => p.map(({ X, Y }) => [X / S, Y / S])
const { Clipper, ClipperOffset, ClipType, PolyType, PolyFillType, JoinType, EndType } = ClipperLib

function bool(type, a, b) {
  const c = new Clipper(), out = []
  c.AddPaths(a, PolyType.ptSubject, true)
  c.AddPaths(b, PolyType.ptClip, true)
  c.Execute(type, out, PolyFillType.pftNonZero, PolyFillType.pftNonZero)
  return out
}
const diff = (a, b) => bool(ClipType.ctDifference, a, b)
const union = a => Clipper.SimplifyPolygons(a, PolyFillType.pftNonZero)
function offset(paths, d) {
  const o = new ClipperOffset(2, 0.01 * S), out = []
  o.AddPaths(paths, JoinType.jtRound, EndType.etClosedPolygon)
  o.Execute(out, d * S)
  return out
}

// Catmull-Rom through points. A point [x, y, 1] is a sharp corner.
function spline(pts, closed, step = 10) {
  const n = pts.length, out = []
  const at = i => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p1 = at(i), p2 = at(i + 1)
    const p0 = p1[2] ? p1 : at(i - 1), p3 = p2[2] ? p2 : at(i + 2)
    for (let k = 0; k < step; k++) {
      const t = k / step, t2 = t * t, t3 = t2 * t
      out.push([0, 1].map(a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)))
    }
  }
  if (!closed) out.push(pts[n - 1].slice(0, 2))
  return out
}
const polar = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2, i))

// Even spacing along a line, with the normal at each sample.
function resample(line, gap, closed) {
  const pts = closed ? [...line, line[0]] : line
  const len = [0]
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = len.at(-1), n = Math.max(1, Math.round(total / gap)), out = []
  for (let k = 0, i = 1; k < (closed ? n : n + 1); k++) {
    const d = Math.min(total, k * total / n)
    while (i < pts.length - 1 && len[i] < d) i++
    const f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1), a = pts[i - 1], b = pts[i]
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1
    out.push({ p: [a[0] + tx * f, a[1] + ty * f], n: [-ty / l, tx / l], t: d / total })
  }
  return out
}

function strip(line, w0, w1 = w0, wm = (w0 + w1) / 2) {
  const s = resample(line, 1, false)
  const w = t => (t < 0.5 ? w0 + (wm - w0) * t * 2 : wm + (w1 - wm) * (t - 0.5) * 2) / 2
  return [...s.map(({ p, n, t }) => [p[0] + n[0] * w(t), p[1] + n[1] * w(t)]), ...s.reverse().map(({ p, n, t }) => [p[0] - n[0] * w(t), p[1] - n[1] * w(t)])]
}

const inside = (pt, paths) => paths.some(p => Clipper.PointInPolygon({ X: Math.round(pt[0] * S), Y: Math.round(pt[1] * S) }, p) !== 0)
function reach(p, d, max, stop) {
  for (let l = 0.3; l <= max; l += 0.12) if (stop([p[0] + d[0] * l, p[1] + d[1] * l])) return l
  return null
}

function build(m) {
  const outline = spline(m.outline, true)
  let O = union([up(outline)])
  if (Clipper.Orientation(O[0]) === false) O[0].reverse()
  // Rounding the outline (open + close) removes needle tips no glazier could cut.
  O = offset(offset(offset(O, -0.8), 1.6), -0.8)
  const ribs = m.ribs.map(r => ({ line: spline(r.p, false), w: r.w }))
  const ribPaths = ribs.map(r => up(strip(r.line, ...r.w))).map(p => (Clipper.Orientation(p) ? p : p.reverse()))
  const raw = diff(offset(O, -m.frame), union(ribPaths))
  // Morphological opening: this is what gives the soft, melted webs at every joint.
  const cells = offset(offset(raw, -m.round), m.round).filter(p => Math.abs(Clipper.Area(p)) / S / S > 7)
  const glass = diff(O, cells)

  const cuts = [], out = down(O[0])
  const cut = (p, d, max) => {
    const l = reach(p, d, max, q => inside(q, cells))
    if (l) cuts.push([[p[0] - d[0] * 0.6, p[1] - d[1] * 0.6], [p[0] + d[0] * (l + 0.3), p[1] + d[1] * (l + 0.3)]])
  }
  for (const s of resample(out, m.gap, true)) {
    const d = inside([s.p[0] + s.n[0] * 0.4, s.p[1] + s.n[1] * 0.4], O) ? s.n : s.n.map(v => -v)
    cut(s.p, d, m.frame * 1.7)
  }
  for (const r of ribs) for (const s of resample(r.line, m.gap * 1.15, false).slice(1, -1)) {
    if (!inside(s.p, glass) || inside(s.p, cells)) continue
    const a = reach(s.p, s.n, 5, q => inside(q, cells)), b = reach(s.p, s.n.map(v => -v), 5, q => inside(q, cells))
    if (a && b && a + b < 6) cuts.push([[s.p[0] + s.n[0] * (a + 0.3), s.p[1] + s.n[1] * (a + 0.3)], [s.p[0] - s.n[0] * (b + 0.3), s.p[1] - s.n[1] * (b + 0.3)]])
  }
  const cutPaths = cuts.map(c => up(strip(c, 0.06))).map(p => (Clipper.Orientation(p) ? p : p.reverse()))
  const tidy = p => Clipper.CleanPolygon(p, 0.03 * S)
  // Glass left with a hole (no cut reached it) would triangulate wrongly, so it must not happen.
  const pieces = diff(glass, cutPaths)
  assert(pieces.every(p => Clipper.Orientation(p)), `${m.id}: a glass piece still has a hole, add cuts`)

  const round2 = p => tidy(p).map(({ X, Y }) => [X, Y].map(v => +(v / S).toFixed(2)))
  const res = {
    id: m.id,
    outline: round2(O[0]),
    cells: cells.map(round2),
    glass: pieces.filter(p => Clipper.Area(p) / S / S > 0.25).map(round2),
    // drawn lead stops at the edges; only the cutting strip overshoots them
    cuts: cuts.map(([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(0.3, 0.65 / l), j = 0.3 / l; return [[a, k], [b, -j]].map(([p, f]) => [0, 1].map(i => +(p[i] + (b[i] - a[i]) * f).toFixed(2))) }),
  }
  // The widest open spot of mirror: the camera flies through it between chapters.
  let eye = [0, 0, 0]
  for (const c of res.cells) for (let x = -30; x <= 30; x += 0.5) for (let y = -45; y <= 45; y += 0.5) {
    if (Clipper.PointInPolygon({ X: x * S, Y: y * S }, up(c)) !== 1) continue
    const r = Math.min(...c.map(q => Math.hypot(q[0] - x, q[1] - y)))
    if (r > eye[2]) eye = [x, y, +r.toFixed(2)]
  }
  res.eye = eye
  const xs = res.outline.map(p => p[0]), ys = res.outline.map(p => p[1])
  res.size = [Math.round(Math.max(...xs) - Math.min(...xs)), Math.round(Math.max(...ys) - Math.min(...ys))]
  return res
}

const mirrors = [
  { // a river pebble wrapped in fog
    id: 'suong', frame: 3, round: 2.2, gap: 11,
    outline: [[-6, 41], [9, 40], [18, 31], [19, 18], [23, 5], [21, -12], [22, -26], [13, -38], [-2, -42], [-15, -37], [-21, -25], [-19, -10], [-23, 4], [-20, 20], [-16, 33]],
    ribs: [
      { p: [[-24, 13], [-10, 20], [6, 19], [21, 26]], w: [5, 5, 1.8] },
      { p: [[23, 0], [12, -9], [-4, -13], [-22, -24]], w: [6, 4, 1.8] },
      { p: [[12, -9], [9, -24], [14, -39]], w: [2.4, 4, 2] },
    ],
  },
  { // a banyan leaf: one midrib, side veins
    id: 'la', frame: 2.8, round: 1.9, gap: 9.5,
    outline: [[3, 45, 1], [12, 31], [21, 17], [23, 1], [18, -17], [8, -30], [0, -41, 1], [-10, -30], [-19, -16], [-22, 0], [-19, 16], [-10, 30]],
    ribs: [
      { p: [[3, 45], [1, 24], [-1, 0], [0, -41]], w: [1.6, 5, 2.4] },
      { p: [[0, 19], [10, 24], [17, 28]], w: [2, 1.4, 2] },
      { p: [[0, 10], [-10, 17], [-19, 20]], w: [2, 1.4, 2] },
      { p: [[-1, -3], [11, 4], [24, 7]], w: [2, 1.4, 2] },
      { p: [[-1, -12], [-12, -5], [-24, -2]], w: [2, 1.4, 2] },
      { p: [[0, -23], [9, -16], [19, -14]], w: [2, 1.4, 2] },
    ],
  },
  { // a delta from the air: the river splits on its way to the sea
    id: 'song', frame: 3, round: 2.6, gap: 10,
    outline: [[-20, 30], [-15, 38], [-5, 41], [8, 41], [17, 37], [21, 28], [21, 0], [21, -28], [16, -37], [6, -41], [-7, -41], [-16, -37], [-20, -28], [-20, 0]],
    ribs: [
      { p: [[7, 43], [-3, 29], [7, 15], [-5, 2], [-1, -11]], w: [6, 4, 2.6] },
      { p: [[-1, -11], [-12, -21], [-9, -33], [-15, -43]], w: [4, 5, 2.4] },
      { p: [[-1, -11], [9, -20], [5, -31], [12, -43]], w: [4, 5, 2.4] },
      { p: [[7, 15], [15, 10], [23, 12]], w: [3.4, 4, 2] },
    ],
  },
  { // a drop that has not fallen yet
    id: 'mua', frame: 2.8, round: 2.1, gap: 10,
    outline: [[1, 46, 1], [5, 31], [13, 16], [21, 0], [23, -16], [17, -32], [5, -40], [-8, -40], [-19, -32], [-23, -16], [-20, 0], [-11, 16], [-3, 31]],
    ribs: [
      { p: [[-7, 24], [-6, 6], [-11, -12], [-8, -42]], w: [1.6, 5, 2.6] },
      { p: [[7, 26], [6, 10], [9, -8], [6, -24]], w: [1.6, 5, 2.4] },
      { p: [[-10, -15], [0, -21], [6, -24], [15, -25], [24, -22]], w: [2.4, 4, 2] },
    ],
  },
  { // an arched window with the sun going down behind it
    id: 'nang', frame: 3, round: 1.8, gap: 9.5,
    outline: [[-21, -38, 1], [21, -38, 1], [21.6, -14], [21, 10], [17, 27], [8, 38], [0, 41], [-8, 38], [-17, 27], [-21, 10], [-21.6, -14]],
    ribs: [
      { p: [[-24, -16], [-12, -7], [0, -4], [12, -7], [24, -16]], w: [4, 4, 5] },
      { p: [[-8, -6], [-15, 9], [-23, 20]], w: [1.6, 4, 2.2] },
      { p: [[-3, -5], [-5, 17], [-10, 40]], w: [1.6, 4.4, 2.4] },
      { p: [[4, -5], [8, 16], [14, 35]], w: [1.6, 4.4, 2.4] },
      { p: [[9, -6], [16, 3], [24, 8]], w: [1.6, 4, 2.2] },
    ],
  },
  { // a paper lantern flower set on the river
    id: 'hoadang', frame: 3.4, round: 1.6, gap: 8,
    outline: polar(16, (a, i) => { const r = i % 2 ? 23.5 : 34 + (i % 4 ? -2 : 2); return [Math.sin(a) * r, Math.cos(a) * r, i % 2 ? 0 : 1] }),
    // an inner ring plus one web per petal
    ribs: [
      { p: polar(17, a => { const t = a * 17 / 16; return [Math.sin(t) * 14.5, Math.cos(t) * 14.5] }), w: [2.2, 2.2] },
      ...polar(8, a => ({ p: [14, 19, 26].map(r => [Math.sin(a + Math.PI / 8) * r, Math.cos(a + Math.PI / 8) * r]), w: [2, 2.6] })),
    ],
  },
].map(build)

for (const m of mirrors) {
  assert(m.cells.length && m.glass.length > 6, m.id)
  console.log(m.id.padEnd(8), `${m.size[1]}×${m.size[0]} cm`, `${m.cells.length} mirror cells`, `${m.glass.length} glass pieces`)
}
fs.writeFileSync(new URL('../src/mirrors.json', import.meta.url), JSON.stringify(mirrors))

// Flat preview, handy when changing a drawing: tools/preview.svg
const P = p => 'M' + p.map(([x, y]) => `${x} ${-y}`).join('L') + 'Z'
fs.writeFileSync(new URL('./preview.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -50 330 100" width="1650" height="500"><rect x="-30" y="-50" width="330" height="100" fill="#fff"/>${mirrors.map((m, i) => `<g transform="translate(${i * 54},0)" stroke="#1c2024" stroke-width=".55" stroke-linejoin="round">${m.glass.map((g, k) => `<path d="${P(g)}" fill="hsl(${i * 57 + k * 5 % 20},60%,${58 + (k * 7) % 14}%)"/>`).join('')}${m.cells.map(c => `<path d="${P(c)}" fill="#8fb9ee"/>`).join('')}</g>`).join('')}</svg>`)
