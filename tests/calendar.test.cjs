const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalizeEvent, roundTime, eventOnDate, findConflicts, isDateKey, normalizePlanItem } = require('../.test-build/lib/zz/calendar.js')
const { eventsOn, suggestSlots } = require('../.test-build/lib/zz/selectors.js')
const { event, item } = require('./helpers.cjs')

for (const [input, expected] of [['09:03','09:00'],['09:05','09:10'],['09:24','09:20'],['09:35','09:40'],['09:58','10:00'],['23:55','24:00'],['00:00','00:00'],['24:00','24:00']]) {
  test(`최근접 반올림 ${input} -> ${expected}`, () => assert.equal(roundTime(input), expected))
}
test('동일하게 반올림된 두 끝점은 저장할 수 없다', () => {
  assert.throws(() => normalizeEvent(event({ startTime: '09:01', endTime: '09:04' })), /종료 시각/)
})
test('자정으로 반올림된 시작은 다음 연도로 이동한다', () => {
  const normalized = normalizeEvent(event({ start: '2026-12-31', end: '2027-01-01', startTime: '23:55', endTime: '00:20' }))
  assert.equal(normalized.start, '2027-01-01'); assert.equal(normalized.startTime, '00:00')
})
test('09:35의 시작과 종료에 동일 정책을 적용한다', () => {
  const normalized = normalizeEvent(event({ startTime: '09:35', endTime: '10:35' }))
  assert.equal(normalized.startTime, '09:40'); assert.equal(normalized.endTime, '10:40')
})
test('잘못된 시각과 날짜를 거부한다', () => {
  assert.throws(() => normalizeEvent(event({ endTime: undefined })), /모두 입력/)
  for (const time of ['25:00','24:01','9:00','09:99','',undefined]) assert.throws(() => roundTime(time))
  for (const date of ['2026-02-29','2026-13-01','0000-01-01','2026-1-01','not-date']) assert.equal(isDateKey(date), false)
  assert.equal(isDateKey('2028-02-29'), true)
})
test('낮은 연도와 윤년 경계에서도 다음 날 계산을 보존한다', () => {
  assert.equal(normalizeEvent(event({ start: '0099-12-31', end: '0100-01-01', startTime: '23:55', endTime: '01:00' })).start, '0100-01-01')
  assert.equal(normalizeEvent(event({ start: '2028-02-28', end: '2028-02-29', startTime: '23:55', endTime: '01:00' })).start, '2028-02-29')
})
test('자정 넘김은 같은 원본 ID를 사용해 두 날짜 구간으로만 투영된다', () => {
  const source = event({ startTime: '23:00', end: '2026-12-31', endTime: '01:00' })
  const before = JSON.stringify(source)
  const first = eventOnDate(source, '2026-12-30'); const second = eventOnDate(source, '2026-12-31')
  assert.deepEqual([first.startTime, first.endTime], ['23:00','24:00'])
  assert.deepEqual([second.startTime, second.endTime], ['00:00','01:00'])
  assert.equal(first.id, source.id); assert.equal(second.sourceId, source.id)
  assert.equal(JSON.stringify(source), before)
  assert.equal(eventOnDate(source, '2027-01-01'), null)
})
test('정확한 자정 종료는 다음 날 빈 카드를 만들지 않는다', () => {
  const source = event({ startTime: '23:00', end: '2026-12-31', endTime: '00:00' })
  assert.equal(eventsOn([source], '2026-12-31').length, 0)
})
test('종일과 시간 미정을 구분하며 종일만 충돌 구간으로 간주한다', () => {
  const allDay = normalizeEvent(event({ id: 'all-day', timeKind: 'allDay' }))
  const unknown = normalizeEvent(event({ id: 'unknown', timeKind: 'unscheduled' }))
  assert.equal(allDay.startTime, undefined); assert.equal(unknown.startTime, undefined)
  assert.equal(findConflicts([event()], [allDay]).length, 1)
  assert.equal(findConflicts([event()], [unknown]).length, 0)
})
test('인접 일정은 충돌하지 않지만 새 추천안 내부 충돌은 탐지한다', () => {
  const a = event(); const adjacent = event({ id: 'b', startTime: '11:00', endTime: '12:00' })
  assert.equal(findConflicts([a], [adjacent]).length, 0)
  assert.equal(findConflicts([a], [a]).length, 0)
  const overlap = event({ id: 'c', startTime: '10:30', endTime: '11:30' })
  const conflicts = findConflicts([a, overlap], [])
  assert.equal(conflicts.length, 1)
  assert.deepEqual([conflicts[0].eventId, conflicts[0].otherId], ['event-1', 'c'])
  assert.equal(conflicts[0].end - conflicts[0].start, 30)
})
test('자정 다음 날짜와 후보 등록 직전의 충돌도 감지한다', () => {
  const overnight = event({ startTime: '23:00', end: '2026-12-31', endTime: '01:00' })
  const nextDay = event({ id: 'next', start: '2026-12-31', end: '2026-12-31', startTime: '00:30', endTime: '01:30' })
  assert.equal(findConflicts([overnight], [nextDay]).length, 1)
})
test('추천안 편집과 일정 입력은 같은 시간 정규화를 사용한다', () => {
  const normalized = normalizePlanItem(item({ startTime: '09:35', endTime: '10:35' }))
  assert.deepEqual([normalized.startTime,normalized.endTime], ['09:40','10:40'])
})
test('빈 시간 추천은 자정 구간을 제외하고 기존 10분 여유를 유지한다', () => {
  const timed = eventsOn([event({ startTime: '23:00', end: '2026-12-31', endTime: '09:00' })], '2026-12-31')
  const slots = suggestSlots(timed, 60)
  assert.ok(slots.length > 0); assert.ok(slots.every((slot) => slot.start >= '09:10'))
})
