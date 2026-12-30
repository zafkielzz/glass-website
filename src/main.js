import '@fontsource-variable/phudu/wght.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import './style.css'
import * as THREE from 'three'
import Lenis from 'lenis'
import { MIRRORS, ROOMS, GLASS, clock, cm } from './data.js'
import { SHOP } from './config.js'
import { orderMessage } from './order.js'
import { createStory, locate, screenOf, LENGTH } from './story.js'
import { createStudio } from './studio.js'
import { createBot, FAQ } from './bot.js'

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches
const thumb = id => `./thumb/${id}.webp`
const root = document.documentElement

// ---------- content ----------
$('#chapters').innerHTML = MIRRORS.map((m, i) => `
  <article class="chap" data-i="${i}">
    <h2>${m.ten.split(' ').map(w => `<span class="line"><span>${w}</span></span>`).join('')}</h2>
    <div class="tell"><p>${m.ke}</p><p class="spec">${cm(m)}, kính ${GLASS[m.kinh].ten.toLowerCase()}${m.led ? ', có đèn' : ''}</p>
    <button class="cta" data-try="${m.id}">Treo thử trong phòng</button></div>
  </article>`).join('')
$('#menu ul').innerHTML = MIRRORS.map((m, i) => `<li><button data-go="${i}"><img src="${thumb(m.id)}" alt="" width="26" height="34" loading="lazy"><span>${m.ten}</span><span>${clock(m.gio)}</span></button></li>`).join('')
$('#sau-tam .row').innerHTML = MIRRORS.map(m => `<li style="--h:${m.size[1]}"><button data-try="${m.id}"><img src="${thumb(m.id)}" alt="Gương ${m.ten}" loading="lazy"><b>${m.ten}</b><span>${cm(m)}</span></button></li>`).join('')
$('.faq div').innerHTML = FAQ.map(([q, a]) => `<details name="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')
$('#story').style.height = `calc(${LENGTH + 1} * 100svh)`

const radio = (name, value, label, inner) => `<label title="${label}"><input type="radio" name="${name}" value="${value}" aria-label="${label}">${inner}</label>`
$('.f-guong .opts').innerHTML = MIRRORS.map(m => radio('guong', m.id, m.ten, `<img src="${thumb(m.id)}" alt="" loading="lazy">`)).join('')
$('.f-phong .opts').innerHTML = ROOMS.map(r => radio('phong', r.id, r.ten, `<span>${r.ten}</span>`)).join('') + '<label class="own"><input type="file" accept="image/*" aria-label="Ướm gương lên ảnh tường nhà bạn"><span>Ảnh nhà bạn</span></label>'
$('.f-kinh .opts').innerHTML = Object.entries(GLASS).map(([k, g]) => radio('kinh', k, g.ten, `<i style="--a:${g.c[0]};--b:${g.c[1]};--c:${g.c[2]}"></i>`)).join('')

// ---------- scrolling ----------
const goTo = (target, opts) => (lenis ? lenis.scrollTo(target, { duration: 1.6, ...opts }) : typeof target === 'number' ? scrollTo(0, target) : $(target).scrollIntoView())
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openMenu(false); goTo(a.getAttribute('href') === '#top' ? 0 : a.getAttribute('href')) }))

const pane = $('.pane'), now = $('.now')
const openMenu = on => { pane.classList.toggle('open', on); now.setAttribute('aria-expanded', on) }
now.addEventListener('click', () => openMenu(!pane.classList.contains('open')))
addEventListener('keydown', e => e.key === 'Escape' && openMenu(false))
document.addEventListener('pointerdown', e => pane.contains(e.target) || openMenu(false))

// ---------- 3D ----------
const stage = $('.stage'), studioEl = $('#phong-thu'), panel = $('.panel')
let renderer, story, studio
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' })
} catch { /* falls through to the flat page */ }
if (!renderer) document.body.classList.add('nogl')
const lenis = calm || !renderer ? null : new Lenis({ lerp: 0.09, ...touch && { eventsTarget: document.createElement('i') } })
// Lenis' touch listeners make the browser wait for our code before every swipe. Fingers scroll natively; Lenis only does the menu jumps, which a touch stops.
if (touch) addEventListener('touchstart', () => lenis?.isScrolling === 'smooth' && lenis.scrollTo(scrollY, { immediate: true }), { passive: true })

const zalo = SHOP.zalo && `https://zalo.me/${SHOP.zalo.replace(/\D/g, '')}`
const bot = createBot($('#bot'), $('.ask'), {
  shop: SHOP.ten, mirrors: MIRRORS, rooms: ROOMS,
  contact: zalo ? `<a href="${zalo}" target="_blank" rel="noopener">Nhắn Zalo cho xưởng</a>` : '',
  card: (m, a) => `<span class="pickc"><img src="${thumb(m.id)}" alt="" width="54" height="70"><b>${m.ten}</b><span>${cm(m)}, kính ${GLASS[m.kinh].ten.toLowerCase()}</span><span class="acts">${renderer ? `<button type="button" data-try="${m.id}" data-room="${a.noi}" data-led="${a.den}">Treo thử</button>` : ''}<button type="button" data-buy="${m.id}" data-room="${a.noi}" data-led="${a.den}">Đặt tấm này</button></span></span>`,
})

let storyReady = false, studioReady = false, seen = scrollY // seen: the scroll position the 3D shows
const ready = () => document.body.classList.remove('loading')
if (renderer) {
  story = createStory()
  studio = createStudio(renderer)
  Promise.allSettled(story.skies.map(t => t.ready)).then(async () => {
    story.skies.forEach(t => t.image && renderer.initTexture(t)) // all on the GPU now, not one by one mid-scroll
    await renderer.compileAsync(story.scene, story.camera) // shaders compile in the background, not mid-scroll
    storyReady = true; ready()
    // build the try-on room early, but only while the visitor is not scrolling
    const warm = () => (lenis?.isScrolling ? setTimeout(warm, 700) : prepareStudio())
    if (!navigator.connection?.saveData) setTimeout(warm, 1200)
  })
}
setTimeout(ready, renderer ? 8000 : 0) // never keep a visitor on a blank screen

const form = $('.panel'), order = $('.order')
const pick = (name, value) => { const el = $(`[name="${name}"][value="${value}"]`, form); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })) }
const note = $('.note'), noteText = note.textContent
form.addEventListener('input', e => { if (e.target.name === 'gio') { $('.hour output').textContent = clock(+e.target.value); studio?.setHour(+e.target.value) } })
// The visitor's own wall, from the phone's camera or a saved picture. The picture never leaves the device.
let photoOn = false
const own = $('.own')
async function usePhoto(input) {
  const file = input.files[0]
  input.value = '' // so the same picture can be chosen again
  if (!file) return
  try {
    const raw = await createImageBitmap(file), k = Math.min(1, 2048 / Math.max(raw.width, raw.height)) // a phone photo at full size would take 50 MB of graphics memory
    studio.setPhoto(await createImageBitmap(raw, { resizeWidth: Math.round(raw.width * k), resizeHeight: Math.round(raw.height * k), resizeQuality: 'high', imageOrientation: 'flipY' }))
    raw.close()
  } catch { tip.textContent = 'Không đọc được ảnh này, bạn thử ảnh khác.'; room.classList.remove('used'); return }
  const picked = $('[name="phong"]:checked', form)
  if (picked) picked.checked = false
  photoOn = true; own.classList.add('on')
  if (full) setTip(); else openFull()
}
form.addEventListener('change', async e => {
  if (e.target.type === 'file') return usePhoto(e.target)
  const { name, value, checked } = e.target
  if (name === 'guong') {
    studio?.setMirror(value, !calm); 
    const m = MIRRORS.find(x => x.id === value)
    pick('kinh', m.kinh)
    if (m.led && !form.led.checked) form.led.click() // this one is made to glow
  }
  if (name === 'kinh') { studio?.setGlass(value); $('.f-kinh output').textContent = GLASS[value].ten }
  if (name === 'led') studio?.setLed(checked)
  if (name === 'nguoi') studio?.setPerson(checked)
  if (name === 'phong') {
    if (photoOn) { photoOn = false; own.classList.remove('on'); studio.setPhoto(null); setTip() }
    form.classList.add('busy')
    try { await studio?.setRoom(value); note.textContent = noteText } catch { note.textContent = 'Chưa tải được căn phòng này. Kiểm tra mạng rồi chọn lại.' }
    form.classList.remove('busy')
  }
  if (name === 'cam') {
    try { await studio?.setCamera(checked); note.textContent = noteText } catch { e.target.checked = false; note.textContent = 'Chưa mở được camera. Hãy cho phép camera trong trình duyệt rồi bật lại.' }
  }
})
let prepared = false
function prepareStudio(id = 'nang', roomId = 'khach') {
  if (prepared) return
  prepared = true
  pick('guong', id); pick('phong', roomId); $('.hour output').textContent = clock(16)
  studio?.setRoom(roomId).then(studio.compile).then(() => {
    // draw it once, then cover it in the same task: uploads every texture without being seen
    studio.update(0, 0); renderer.render(studio.scene, studio.camera)
    story.update(locate(seen / stage.clientHeight), performance.now() / 1000, pointer); renderer.render(story.scene, story.camera)
  }).catch(() => {}).finally(() => { studioReady = true }) // a failed room is already reported in the panel
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-try],[data-go],[data-order],[data-buy],[data-ask]')
  if (!t) return
  const d = t.dataset // room and led: the bot's answers ride along with its buttons
  if ('ask' in d) bot.toggle(true)
  if (d.go) { openMenu(false); goTo(screenOf(+d.go) * stage.clientHeight, { duration: 2.2 }) }
  const buy = d.buy || (!renderer && d.try) // no 3D on this device: go straight to ordering
  if (buy) {
    order.guong.value = buy; order.guong.dispatchEvent(new Event('input', { bubbles: true }))
    if (d.room) { order.phong.value = ROOMS.find(r => r.id === d.room).ten; order.led.checked = d.led === 'co'; syncOrder() }
    bot.toggle(false); goTo('#dat')
  } else if (d.try) {
    if (!prepared) prepareStudio(d.try, d.room); else { pick('guong', d.try); if (d.room) pick('phong', d.room) }
    if (d.led === 'co' && !form.led.checked) form.led.click()
    openFull()
  }
  if ('order' in t.dataset) {
    for (const k of ['guong', 'kinh']) order[k].value = $(`[name="${k}"]:checked`, form).value
    order.led.checked = form.led.checked
    const room = ROOMS.find(r => r.id === $('[name="phong"]:checked', form)?.value) // none while the visitor's own photo is up
    if (room) order.phong.value = room.ten
    syncOrder(); closeFull(() => goTo('#dat'))
  }
})

// ---------- controls: a side panel on wide screens, one tab at a time on phones and in full view ----------
const room = $('.room'), sizeBtn = $('.size'), tip = $('.tip')
let full = false, opener = null, afterClose = null
function openTab(name) {
  $$('[data-tab]').forEach(b => { b.classList.toggle('cur', b.dataset.tab === name); b.setAttribute('aria-expanded', b.dataset.tab === name) })
  $$('[data-g]').forEach(g => g.classList.toggle('cur', g.dataset.g === name))
}
$('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) openTab(b.classList.contains('cur') ? '' : b.dataset.tab) }) // tap again to fold away
openTab('guong')

function setTip() {
  const more = !full ? '' : touch ? ', chụm để ' : ', lăn chuột để '
  tip.textContent = photoOn ? 'Kéo để dời gương' + (more && more + 'đổi cỡ') : more ? 'Kéo để xoay' + more + 'phóng to' : 'Kéo để đi quanh gương'
  room.classList.remove('used')
}
function showFull(on) {
  const apply = () => {
    full = on
    document.body.classList.toggle('full', on)
    if (on) lenis?.stop(); else lenis?.start()
    sizeBtn.textContent = on ? 'Đóng' : 'Toàn màn hình'
    setTip()
    studio?.resetZoom()
    layout(); frame.draw?.()
  }
  if (calm || !document.startViewTransition) apply()
  else { const v = document.startViewTransition(apply); for (const p of [v.ready, v.finished]) p.catch(() => {}) }
}
// The room opens over the page and leaves the scroll position alone. The phone's Back button closes it.
function openFull() {
  if (full) return
  prepareStudio(); openMenu(false)
  opener = document.activeElement
  history.scrollRestoration = 'manual'
  history.pushState({ full: true }, '')
  showFull(true); sizeBtn.focus({ preventScroll: true })
}
const closeFull = then => { afterClose = then; if (full) history.back(); else then?.() }
addEventListener('popstate', () => {
  if (!full) return
  history.scrollRestoration = 'auto'
  showFull(false); opener?.focus?.({ preventScroll: true })
  const then = afterClose; afterClose = null
  if (then) setTimeout(then, 60) // once the page can scroll again
})
if (history.state?.full) history.replaceState(null, '') // reloaded while the room was open
sizeBtn.addEventListener('click', () => (full ? closeFull() : openFull()))
addEventListener('keydown', e => e.key === 'Escape' && full && closeFull())

const dragEl = $('.drag'), fingers = new Map()
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
dragEl.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); dragEl.setPointerCapture(e.pointerId); room.classList.add('used') })
dragEl.addEventListener('pointermove', e => {
  const from = fingers.get(e.pointerId)
  if (!from) return
  const before = fingers.size === 2 && spread()
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (before) { if (full) studio?.zoom(before / spread()) } else studio?.drag(e.clientX - from[0], e.clientY - from[1])
})
for (const ev of ['pointerup', 'pointercancel']) dragEl.addEventListener(ev, e => fingers.delete(e.pointerId))
dragEl.addEventListener('wheel', e => { if (full) { e.preventDefault(); studio?.zoom(Math.exp(e.deltaY * 0.0012)); room.classList.add('used') } }, { passive: false })

let quality = 1, slow = 0 // weak GPU: after about a second of slow frames, draw fewer pixels
function resize() {
  if (!renderer) return
  const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight
  const ratio = Math.min(devicePixelRatio, w < 800 ? 1.6 : 1.75) * quality
  if (c.width !== Math.floor(w * ratio) || c.height !== Math.floor(h * ratio)) { // resizing clears the picture, so only when needed
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false)
    story.resize(w, h, c.width, c.height)
  }
  layout()
}
function layout() { // tell the 3D room which part of the screen the controls leave open
  const compact = full || innerWidth <= 860
  room.classList.toggle('compact', compact)
  room.style.setProperty('--top', `${panel.offsetTop - 12}px`) // the buttons sit just above the panel
  if (!renderer) return
  const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight, side = panel.offsetWidth + 24
  const top = compact && innerWidth <= 860 ? 64 : 0 // below the header or the close button
  studio.resize(w, h, c.width, c.height, compact ? { x: 0, y: top, w, h: panel.offsetTop - top } : { x: side, y: 0, w: w - side, h: room.clientHeight })
}
const watch = new ResizeObserver(layout)
watch.observe(panel); watch.observe(room)
addEventListener('resize', resize)

const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
if (!calm) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { pointer.tx = e.clientX / innerWidth * 2 - 1; pointer.ty = 1 - e.clientY / innerHeight * 2 } })

const says = $$('.say'), chaps = $$('.chap'), nowImg = $('img', now), nowName = $('.now-name'), nowTime = $('.now-time')
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t }
let shown = -1, last = 0
function frame(ms) {
  lenis?.raf(ms)
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms
  slow = dt > 0.024 ? slow + dt : Math.max(0, slow - dt / 2)
  if (slow > 1 && quality > 0.5) { quality *= 0.8; slow = 0; resize() }
  pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05
  const H = stage.clientHeight, gap = scrollY - seen
  // a finger moves the page in uneven steps: let the scene glide after it (Lenis already smooths the wheel)
  seen = !lenis || lenis.isScrolling === 'smooth' || Math.abs(gap) > 2 * H || Math.abs(gap) < 0.3 ? scrollY : seen + gap * (1 - Math.exp(-dt * 9))
  const at = locate(seen / H)

  says.forEach(el => { const q = at.intro; el.classList.toggle('on', q !== null && q >= +el.dataset.from && q < +el.dataset.to); el.classList.toggle('past', q === null || q >= +el.dataset.to) })
  const end = at.i === MIRRORS.length - 1 ? 2 : 0.7
  const active = at.intro === null && at.p > 0.17 && at.p < end ? at.i : -1
  chaps.forEach((el, i) => { el.classList.toggle('on', i === active); el.classList.toggle('past', i < at.i || (i === at.i && at.p >= end)) })
  document.body.classList.toggle('begun', scrollY > 40)
  const y = s => $(s).getBoundingClientRect().top < H / 2
  const place = y('#dat') ? 'Đặt gương' : y('#xuong') ? 'Xưởng' : y('#phong-thu') ? 'Phòng thử' : y('#sau-tam') ? 'Cả sáu tấm' : ''
  document.body.classList.toggle('in-room', place === 'Phòng thử') // phones: the room's own buttons own the bottom corner
  const m = MIRRORS[at.i], tried = place && form.elements.guong.value
  setText(nowTime, place === 'Phòng thử' ? clock(+form.elements.gio.value) : place ? '' : clock(at.hour))
  setText(nowName, place || m.ten)
  if (nowImg.dataset.id !== (tried || m.id)) { nowImg.dataset.id = tried || m.id; nowImg.src = thumb(nowImg.dataset.id) }
  if (shown !== at.i) {
    shown = at.i
    root.style.setProperty('--chap-ink', m.ink); root.style.setProperty('--chap-wall', m.wall)
  }

  const top = studioEl.getBoundingClientRect().top, inStudio = full || top < innerHeight
  if (top < innerHeight * 3) prepareStudio()
  document.body.classList.toggle('after', $('#sau-tam').getBoundingClientRect().top < 60)
  if (renderer) {
    const below = !full && studioEl.getBoundingClientRect().bottom < 0, covered = !inStudio && $('#sau-tam').getBoundingClientRect().top <= 0
    room.classList.toggle('building', !studioReady)
    if (inStudio && !below) { if (!studioReady) return; studio.update(calm ? 0 : ms / 1000, dt); renderer.render(studio.scene, studio.camera) }
    else if (storyReady && !below && !covered) { story.update(at, calm ? 0 : ms / 1000, pointer); renderer.render(story.scene, story.camera) }
  }
}

// ---------- order ----------
order.guong.innerHTML = MIRRORS.map(m => `<option value="${m.id}">${m.ten}</option>`).join('')
order.kinh.innerHTML = Object.entries(GLASS).map(([k, g]) => `<option value="${k}">${g.ten}</option>`).join('')
const status = $('.send p'), sendBtn = $('#send')
const endpoint = SHOP.nhanDon || (import.meta.env.DEV ? '/don' : '') // while developing, vite.config.js prints the order in the terminal
if (!endpoint) sendBtn.remove()
else {
  order.sdt.required = true // the workshop needs a way to answer
  sendBtn.addEventListener('click', async () => {
    if (!order.reportValidity()) return
    sendBtn.disabled = true; status.textContent = 'Đang gửi...'
    try {
      const body = new URLSearchParams({ _subject: `Đơn gương ${order.guong.selectedOptions[0].text}`, name: order.ten.value, phone: order.sdt.value, message: $('.msg pre').textContent })
      if (!(await fetch(endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body })).ok) throw 0
      status.textContent = `Đã gửi đơn. ${SHOP.ten} sẽ liên lạc lại với bạn qua số ${order.sdt.value}.` // stays disabled until the order changes: no double orders
    } catch { sendBtn.disabled = false; status.textContent = 'Chưa gửi được. Bạn kiểm tra mạng rồi bấm lại, hoặc chép tin nhắn và gửi qua Zalo.' }
  })
}
function syncOrder() {
  const m = MIRRORS.find(x => x.id === order.guong.value), size = `${cm(m)} (cỡ mẫu)`
  order.co.options[0].textContent = size
  $('.custom').hidden = order.co.value !== 'khac'
  for (const i of $$('.custom input')) i.disabled = $('.custom').hidden // a hidden box must not block sending
  const v = Object.fromEntries(new FormData(order))
  $('.msg pre').textContent = orderMessage({ ...v, shop: SHOP.ten, guong: m.ten, coGoc: size, kinh: GLASS[v.kinh].ten, led: order.led.checked })
  status.textContent = ''; sendBtn.disabled = false
}
order.addEventListener('input', e => {
  if (e.target.name === 'guong') order.kinh.value = MIRRORS.find(m => m.id === order.guong.value).kinh
  syncOrder()
})
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('.msg pre').textContent)
    status.textContent = SHOP.zalo ? 'Đã chép. Mở Zalo rồi dán vào khung chat.' : 'Đã chép tin nhắn.'
  } catch { getSelection().selectAllChildren($('.msg pre')); status.textContent = 'Trình duyệt chặn chép tự động. Tin nhắn đã được bôi đen, bạn bấm Ctrl+C.' }
})
if (zalo) Object.assign($('#zalo'), { hidden: false, href: zalo })
const contacts = [SHOP.dienThoai && ['tel:' + SHOP.dienThoai.replace(/\s/g, ''), SHOP.dienThoai], zalo && [zalo, 'Zalo'], SHOP.email && ['mailto:' + SHOP.email, SHOP.email], SHOP.facebook && [SHOP.facebook, 'Facebook']].filter(Boolean)
$('footer address').innerHTML = contacts.length ? contacts.map(([h, t]) => `<a href="${h}">${t}</a>`).join('') : 'Thông tin liên hệ đang được cập nhật.'
syncOrder()

frame.draw = () => studioReady && full && (studio.update(calm ? 0 : last / 1000, 0), renderer.render(studio.scene, studio.camera)) // so the cross-fade ends on the room
resize()
setTip()
if (renderer) renderer.setAnimationLoop(frame)
else { document.body.classList.add('after'); $('.head p').textContent = 'Treo cạnh nhau theo đúng tỉ lệ thật. Chạm vào một tấm để đặt.' }

if (import.meta.env.DEV) Object.assign(window, { lab: { THREE, renderer, story, studio, MIRRORS, lenis, stage, screenOf } })
