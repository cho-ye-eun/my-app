const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createDataStore, STORAGE_KEY, LEGACY_BACKUP_KEY } = require('../.test-build/lib/zz/data-store.js')
const { migrateAppData } = require('../.test-build/lib/zz/migration.js')
const { emptyData, event, withPlan, MemoryStorage, setup } = require('./helpers.cjs')

test('v1 그래프의 ID·대화·추천안·메모·연결·원래 시각을 보존한다', () => {
  const original = withPlan()
  original.version = 1; original.customMetadata = { keep: true }
  original.tasks = [{ id: 'task-1', date: '2026-12-30', title: '공부', done: true }]
  original.events = [event({ startTime: '09:35', endTime: '10:35', taskId: 'task-1' })]
  original.memos = { '2026-12-30': '중요 메모' }
  original.preps = [{ id: 'prep-1', date: '2026-12-30', text: '충전기', done: true, source: 'user' }]
  const before = JSON.stringify(original); const migrated = migrateAppData(original)
  assert.equal(JSON.stringify(original), before)
  assert.equal(migrated.version, 2); assert.equal(migrated.events[0].id, 'event-1')
  assert.equal(migrated.events[0].startTime, '09:35'); assert.equal(migrated.events[0].done, true)
  assert.equal(migrated.events[0].fixed, false); assert.equal(migrated.events[0].timeKind, 'timed')
  for (const key of ['tasks','sessions','preps','memos','customMetadata']) assert.deepEqual(migrated[key], original[key])
})
test('첫 v2 저장 전에 v1 원문을 한 번만 백업한다', () => {
  const original = { ...emptyData(), version: 1, events: [event({ startTime: undefined, endTime: undefined })] }
  const { storage, store } = setup(original); const raw = storage.getItem(STORAGE_KEY)
  assert.equal(store.getState().events[0].timeKind, 'allDay')
  assert.equal(storage.getItem(STORAGE_KEY), raw)
  assert.equal(store.setMemo('2026-12-30','첫 변경'), true)
  assert.equal(storage.getItem(LEGACY_BACKUP_KEY), raw)
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 2)
  store.setMemo('2026-12-30','두 번째 변경')
  assert.equal(storage.writes.filter((key) => key === LEGACY_BACKUP_KEY).length, 1)
})
test('백업 실패 시 v1 원본을 덮어쓰지 않으며 재시도 가능하다', () => {
  const { storage, store } = setup({ ...emptyData(), version: 1 })
  const original = storage.getItem(STORAGE_KEY); storage.failKey = LEGACY_BACKUP_KEY
  assert.equal(store.setMemo('2026-12-30','남길 초안'), false)
  assert.equal(storage.getItem(STORAGE_KEY), original)
  storage.failKey = null; assert.equal(store.retry(), true)
  assert.equal(storage.getItem(LEGACY_BACKUP_KEY), original)
})
test('저장 실패는 기존 상태·디스크를 유지하고 초안을 재시도로 한 번 반영한다', () => {
  const { storage, store } = setup(); const before = storage.getItem(STORAGE_KEY)
  const state = store.getState(); storage.failWrite = true
  assert.equal(store.addTask('2026-12-30','기획서 작성'), null)
  assert.equal(store.getState(), state); assert.equal(storage.getItem(STORAGE_KEY), before)
  assert.equal(store.getStatus().retryable, true)
  const recovery = JSON.parse(store.getRecoveryData())
  assert.equal(recovery.pending.tasks[0].title, '기획서 작성')
  assert.equal(store.setMemo('2026-12-30','초안을 덮어쓸 새 작업'), false)
  storage.failWrite = false; assert.equal(store.retry(), true); assert.equal(store.retry(), false)
  assert.equal(store.getState().tasks.length, 1); assert.equal(store.getStatus().kind, 'ready')
})
for (const [name, raw] of [
  ['깨진 JSON','{invalid'],
  ['알 수 없는 미래 버전',JSON.stringify({ ...emptyData(), version: 99 })],
  ['잘못된 배열 구조',JSON.stringify({ ...emptyData(), tasks: {} })],
  ['중복 일정 ID',JSON.stringify({ ...emptyData(), events: [event(), event()] })],
  ['잘못된 대화 메시지',JSON.stringify({ ...withPlan(), sessions: [{ id:'x',date:'2026-12-30',title:'x',step:0,messages:[{id:'m',role:'system',text:'x',createdAt:1}]}] })],
]) {
  test(`${name}은 원문을 보존하고 쓰기를 차단한다`, () => {
    const storage = new MemoryStorage(); storage.values.set(STORAGE_KEY, raw)
    const store = createDataStore(() => storage, emptyData)
    assert.equal(store.getStatus().kind, 'blocked')
    assert.equal(store.update((data) => ({ ...data, theme:'mint' })), false)
    assert.equal(storage.getItem(STORAGE_KEY), raw)
    assert.equal(JSON.parse(store.getRecoveryData()).original, raw)
    assert.equal(storage.writes.length, 0)
  })
}
test('저장소 읽기 권한이 없으면 시드 화면만 제공하고 저장하지 않는다', () => {
  const storage = new MemoryStorage(); storage.failRead = true
  const store = createDataStore(() => storage, emptyData)
  assert.equal(store.getState().version, 2); assert.equal(store.getStatus().kind, 'blocked')
  assert.equal(store.update((data) => ({ ...data, theme:'mint' })), false)
  assert.equal(storage.writes.length, 0)
})
test('다른 탭이 변경한 기록을 덮어쓰지 않는다', () => {
  const { storage, store } = setup(); store.getState()
  const external = JSON.stringify({ ...emptyData(), memos:{ '2026-12-30':'다른 탭 메모' } })
  storage.values.set(STORAGE_KEY, external)
  assert.equal(store.setMemo('2026-12-30','내 초안'), false)
  assert.equal(storage.getItem(STORAGE_KEY), external)
  assert.equal(store.getStatus().kind, 'blocked')
  assert.equal(JSON.parse(store.getRecoveryData()).pending.memos['2026-12-30'], '내 초안')
})
