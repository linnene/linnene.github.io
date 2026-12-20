import test from 'node:test'
import assert from 'node:assert/strict'
import { dates, changeDates, segments, validate } from '../../north/app/trip.mjs'
test('calendar dates in Japan across leap day and year end', () => {
  assert.deepEqual(dates('2028-02-28', '2028-03-01'), ['2028-02-28', '2028-02-29', '2028-03-01'])
  assert.equal(dates('2029-12-31', '2030-01-01').length, 2)
  assert.throws(() => dates('2028-02-30', '2028-03-01'))
  assert.throws(() => dates('2028-12-31', '2028-02-01'))
})
test('shortening keeps notes, actual order and checks', () => {
  let d = changeDates({ days: [], held: [] }, '2028-02-28', '2028-03-01', false)
  d.days[2].note = 'film'
  d.days[2].stops.push({ id: 'H47', done: true })
  const moved = changeDates(d, '2029-05-01', '2029-05-02', true)
  assert.equal(moved.held[0].note, 'film')
  assert.equal(moved.held[0].stops[0].done, true)
  assert.equal(d.days[2].date, '2028-03-01')
})
test('break lines at unknown points and city changes', () => {
  const s = [
    { c: 'S', xy: [1, 1] },
    { c: 'S', xy: [2, 2] },
    { c: 'O', xy: [4, 4] },
    { c: 'S', xy: [3, 3] },
    { c: 'S' },
    { c: 'S', xy: [5, 5] },
  ]
  assert.deepEqual(segments(s, 'S'), [
    [
      [1, 1],
      [2, 2],
    ],
  ])
})
test('invalid backup rejected', () =>
  assert.throws(() => validate({ version: 1, places: [{ id: '<b>' }] })))
