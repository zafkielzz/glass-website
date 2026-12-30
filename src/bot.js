// Trợ lý theo kịch bản: vài câu bấm chọn rồi gợi ý gương. Không AI, không máy chủ.

// NỘI DUNG GIẢ LẬP: chờ chủ xưởng xác nhận từng câu. Không ghi giá hay số ngày giao ở đây.
export const FAQ = [
  ['Giá bao nhiêu, bao lâu thì có?', 'Giá và ngày giao tuỳ mẫu, cỡ và màu kính. Bạn gửi đơn, xưởng báo lại cụ thể trước khi bắt tay làm.'],
  ['Đặt cỡ khác mẫu được không?', 'Được. Mẫu nào cũng phóng to hay thu nhỏ được. Bạn ghi cỡ mong muốn, xưởng vẽ lại bản đúng cỡ cho bạn xem trước.'],
  ['Treo lên tường thế nào?', 'Lưng gương có sẵn móc treo. Tường gạch hay bê tông thì dùng vít nở, xưởng gửi kèm hướng dẫn.'],
  ['Lau chùi ra sao?', 'Dùng khăn mềm hơi ẩm. Tránh chất tẩy mạnh và đừng xịt nước thẳng vào đường chì.'],
  ['Treo trong phòng tắm được không?', 'Được, ở chỗ nước không tạt thẳng vào. Phòng tắm kín nên có quạt hút để gương bền.'],
  ['Đèn LED lắp thế nào?', 'Dải đèn nằm sau lưng gương, cắm điện bằng một dây nhỏ. Bạn cần một ổ điện gần chỗ treo.'],
]

const ASK = [
  ['noi', 'Bạn định treo gương ở đâu?'], // answers: the rooms of the try-on room
  ['tong', 'Bạn thích tông màu nào?', { am: 'Ấm, rực', mat: 'Mát, tươi', diu: 'Dịu, nhạt' }],
  ['den', 'Buổi tối bạn có muốn gương tự sáng bằng đèn LED không?', { co: 'Có', khong: 'Không' }],
]
const TONE = { am: ['hophach', 'do'], mat: ['song', 'la'], diu: ['hong', 'tro'] } // glass colours
const ROOM = { khach: ['nang', 'la', 'song'], ngu: ['suong', 'hoadang', 'mua'], tam: ['song', 'mua', 'suong'], cafe: ['hoadang', 'nang', 'la'] } // mirrors

// The two mirrors that fit best: colour counts most, then the room, then the light.
export function suggest(mirrors, a) {
  const score = m => 2 * TONE[a.tong].includes(m.kinh) + ROOM[a.noi].includes(m.id) + (a.den === 'co' && !!m.led)
  return [...mirrors].sort((x, y) => score(y) - score(x)).slice(0, 2)
}

// card(mirror, answers) and contact are HTML from the page, so the bot's buttons work like the page's own.
export function createBot(el, opener, { shop, mirrors, rooms, card, contact }) {
  const log = el.querySelector('.bot-log'), opts = el.querySelector('.bot-opts')
  let a = {}, onPick = null
  const say = (html, mine) => {
    const b = document.createElement('div')
    if (mine) b.className = 'me'
    b.innerHTML = html
    log.append(b); log.scrollTop = log.scrollHeight
  }
  const choose = (list, then) => {
    opts.innerHTML = list.map(([k, label]) => `<button type="button" data-k="${k}">${label}</button>`).join('') + contact
    onPick = then
  }
  opts.addEventListener('click', e => {
    const b = e.target.closest('[data-k]')
    if (!b) return
    say(b.textContent, true); onPick(b.dataset.k)
    opts.querySelector('button')?.focus({ preventScroll: true })
  })

  const home = () => choose([['goi', 'Gợi ý gương cho tôi'], ['hoi', 'Câu hỏi thường gặp']], k => (k === 'goi' ? ask(0) : faq()))
  function ask(i) {
    if (i === 0) a = {}
    if (i === ASK.length) {
      say('Hai tấm hợp với bạn nhất:' + suggest(mirrors, a).map(m => card(m, a)).join(''))
      return choose([['goi', 'Chọn lại'], ['hoi', 'Câu hỏi thường gặp']], k => (k === 'goi' ? ask(0) : faq()))
    }
    const [key, question, answers] = ASK[i]
    say(question)
    choose(Object.entries(answers || Object.fromEntries(rooms.map(r => [r.id, r.ten]))), k => { a[key] = k; ask(i + 1) })
  }
  function faq() {
    say('Bạn muốn hỏi gì?')
    choose([...FAQ.map(([q], i) => [i, q]), ['goi', 'Gợi ý gương cho tôi']], k => (k === 'goi' ? ask(0) : say(FAQ[k][1])))
  }

  function toggle(on) {
    el.hidden = !on; opener.setAttribute('aria-expanded', on)
    if (on && !log.children.length) { say(`Chào bạn, mình là trợ lý tự động của ${shop}. Trả lời ba câu, mình gợi ý tấm gương hợp với nhà bạn.`); home() }
    if (on) opts.querySelector('button').focus({ preventScroll: true }); else if (el.contains(document.activeElement)) opener.focus({ preventScroll: true })
  }
  opener.addEventListener('click', () => toggle(true))
  el.querySelector('.bot-x').addEventListener('click', () => toggle(false))
  el.addEventListener('keydown', e => e.key === 'Escape' && toggle(false))
  return { toggle }
}
