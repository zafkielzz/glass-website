// Soạn tin nhắn đặt gương. Dòng nào khách bỏ trống thì không ghi.
export function orderMessage(o) {
  const size = o.co === 'khac' ? (o.cao && o.rong ? `${o.cao} × ${o.rong} cm (cỡ riêng)` : 'cỡ riêng, cần tư vấn') : o.coGoc
  return [
    `Chào ${o.shop}, tôi muốn đặt gương "${o.guong}".`,
    `Cỡ: ${size}`,
    `Màu kính: ${o.kinh}`,
    `Đèn LED sau gương: ${o.led ? 'có' : 'không'}`,
    o.phong && `Treo ở: ${o.phong}`,
    o.ghiChu?.trim() && `Ghi chú: ${o.ghiChu.trim()}`,
    o.ten?.trim() && `Tên: ${o.ten.trim()}`,
    o.sdt?.trim() && `Số điện thoại: ${o.sdt.trim()}`,
  ].filter(Boolean).join('\n')
}
