import test from 'node:test'
import assert from 'node:assert/strict'
import { suggest } from './bot.js'

const mirrors = [['suong', 'hong'], ['la', 'la'], ['song', 'song'], ['mua', 'tro'], ['nang', 'hophach'], ['hoadang', 'do', 1]].map(([id, kinh, led]) => ({ id, kinh, led }))
const ids = a => suggest(mirrors, a).map(m => m.id)

test('màu kính quyết định trước, rồi tới căn phòng', () => {
  assert.deepEqual(ids({ noi: 'khach', tong: 'am', den: 'khong' }), ['nang', 'hoadang'])
  assert.deepEqual(ids({ noi: 'tam', tong: 'mat', den: 'khong' }), ['song', 'la'])
})
test('muốn đèn thì tấm có đèn sẵn được cộng điểm', () => {
  assert.deepEqual(ids({ noi: 'tam', tong: 'am', den: 'khong' }), ['nang', 'hoadang'])
  assert.deepEqual(ids({ noi: 'tam', tong: 'am', den: 'co' }), ['hoadang', 'nang'])
})
test('luôn trả về hai tấm khác nhau', () => {
  for (const noi of ['khach', 'ngu', 'tam', 'cafe']) for (const tong of ['am', 'mat', 'diu']) for (const den of ['co', 'khong']) assert.equal(new Set(ids({ noi, tong, den })).size, 2)
})
