import shapes from './mirrors.json'

// Glass colours: [deep, body, light]
export const GLASS = {
  hong: { ten: 'Hồng sương', c: ['#b86a93', '#eaa9c4', '#fdeef4'] },
  la: { ten: 'Xanh lá', c: ['#0d5a3a', '#2f9d62', '#c9efb4'] },
  song: { ten: 'Xanh sông', c: ['#0a4c9c', '#1f8fdc', '#b5e6ff'] },
  tro: { ten: 'Tro mưa', c: ['#3d4f5e', '#8298a5', '#e6eef1'] },
  hophach: { ten: 'Hổ phách', c: ['#a3480a', '#ec9320', '#ffe0a0'] },
  do: { ten: 'Đỏ đèn', c: ['#8f0d1c', '#e5282b', '#ff9a5e'] },
}

// One mirror = one hour of the day = one chapter.
// wall/ink: wall paint and text colour. sun: colour, strength. at: where the light patch starts and ends.
const chapters = [
  { id: 'suong', ten: 'Sương Mai', gio: 5.66, kinh: 'hong', wall: '#ecdbe2', ink: '#43203c', sun: ['#ffc9b0', 0.32], at: [-95, -55], amb: 0.93,
    ke: 'Giờ này nhà còn ngủ. Gương giữ hộ bạn mảng trời hồng đầu tiên, trước khi đèn bếp bật lên.' },
  { id: 'la', ten: 'Lá Bàng', gio: 8.25, kinh: 'la', wall: '#dfe9d8', ink: '#123c2a', sun: ['#fff0c4', 0.62], at: [-75, -30], amb: 0.86,
    ke: 'Nắng lọt qua tán bàng đầu ngõ rồi rơi vào gương. Soi thêm một lần, thấy tóc mình có màu lá.' },
  { id: 'song', ten: 'Châu Thổ', gio: 12, kinh: 'song', wall: '#f1f3f1', ink: '#0b2f63', sun: ['#fffaf0', 0.5], at: [-20, 25], amb: 0.86,
    ke: 'Con sông tẽ nhánh trước khi ra biển. Mây đi ngang từng khoang gương, từ nhánh này sang nhánh kia.' },
  { id: 'mua', ten: 'Chưa Rơi', gio: 15.5, kinh: 'tro', wall: '#a9b7bd', ink: '#14272f', sun: ['#dfe9ee', 0.1], at: [10, 30], amb: 0.86, rain: 1,
    ke: 'Trời nặng mà chưa mưa hẳn. Tấm gương này giữ lại đúng lúc giọt nước còn ngập ngừng.' },
  { id: 'nang', ten: 'Cửa Tây', gio: 17.83, kinh: 'hophach', wall: '#eaa56c', ink: '#431804', sun: ['#ffb45a', 0.75], at: [40, 85], amb: 0.78,
    ke: 'Nắng cuối ngày đi vào bằng cửa hướng tây, rồi ở lại trong kính hổ phách lâu hơn ngoài trời một chút.' },
  { id: 'hoadang', ten: 'Hoa Đăng', gio: 21, kinh: 'do', wall: '#2a1a26', ink: '#ffe1d3', sun: ['#6f7fd0', 0.05], at: [60, 70], amb: 0.55, led: 1,
    ke: 'Đêm xuống, gương hết trời để mượn. Nó tự thắp đèn, và trả màu lại cho cả căn phòng.' },
]
export const MIRRORS = chapters.map(c => ({ ...shapes.find(s => s.id === c.id), ...c }))

export const ROOMS = [
  { id: 'khach', ten: 'Phòng khách', wall: '#3d5b4b', floor: 'herringbone_parquet', yaw: 1.9 },
  { id: 'ngu', ten: 'Phòng ngủ', wall: '#cfc0b0', floor: 'laminate_floor_02', yaw: 2.05 },
  { id: 'tam', ten: 'Phòng tắm', wall: '#c9d3d3', floor: 'concrete_tiles_02', yaw: 2.1, tile: 1 },
  { id: 'cafe', ten: 'Quán cà phê', wall: '#c98f6b', floor: 'terrazzo_tiles', yaw: 2.4 },
]

export const clock = h => {
  const m = Math.round(h * 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const cm = m => `${m.size[1]} × ${m.size[0]} cm`
