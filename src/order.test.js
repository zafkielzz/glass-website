import test from 'node:test'
import assert from 'node:assert/strict'
import { orderMessage } from './order.js'

const base = { shop: 'Lưu Ly', guong: 'Lá Bàng', co: 'goc', coGoc: '85 × 45 cm', kinh: 'Xanh lá', led: false }
test('bỏ qua dòng trống', () => assert.equal(orderMessage({ ...base, ten: '  ' }), 'Chào Lưu Ly, tôi muốn đặt gương "Lá Bàng".\nCỡ: 85 × 45 cm\nMàu kính: Xanh lá\nĐèn LED sau gương: không'))
test('cỡ riêng', () => {
  assert.match(orderMessage({ ...base, co: 'khac', cao: 120, rong: 60 }), /Cỡ: 120 × 60 cm \(cỡ riêng\)/)
  assert.match(orderMessage({ ...base, co: 'khac', cao: 120 }), /Cỡ: cỡ riêng, cần tư vấn/)
})
