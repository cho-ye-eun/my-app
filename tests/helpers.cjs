const { createPlannerStore } = require('../.test-build/lib/zz/planner-store.js')
const { STORAGE_KEY } = require('../.test-build/lib/zz/data-store.js')

function emptyData() {
  return { version: 2, theme: 'navy', events: [], tasks: [], preps: [], memos: {}, sessions: [], activeSessionId: '' }
}
function event(patch = {}) {
  return { id: 'event-1', title: '집중 공부', category: 'study', start: '2026-12-30', end: '2026-12-30', startTime: '10:00', endTime: '11:00', ...patch }
}
function item(patch = {}) {
  return { id: 'item-1', date: '2026-12-30', startTime: '10:00', endTime: '11:00', title: '단어 50개', details: '오답 복습', category: 'study', ...patch }
}
function withPlan(patch = {}) {
  return { ...emptyData(), activeSessionId: 'session-1', sessions: [{
    id: 'session-1', date: '2026-12-30', title: '목표 계획', step: 1, messages: [{
      id: 'message-1', role: 'ai', text: '추천할게!', createdAt: 1000,
      plan: { id: 'plan-1', selectedId: 'A', options: [
        { id: 'A', label: 'A안', name: '집중', reason: '오전에 집중', items: [item()] },
        { id: 'B', label: 'B안', name: '균형', reason: '휴식 확보', items: [item({ id: 'item-2', startTime: '14:00', endTime: '15:00' })] },
      ], ...patch },
    }],
  }] }
}
class MemoryStorage {
  values = new Map()
  writes = []
  failRead = false
  failWrite = false
  failKey = null
  getItem(key) { if (this.failRead) throw Error('read denied'); return this.values.get(key) ?? null }
  setItem(key, value) {
    if (this.failWrite || this.failKey === key) throw Error('quota exceeded')
    this.writes.push(key); this.values.set(key, value)
  }
}
function setup(data = emptyData()) {
  const storage = new MemoryStorage()
  storage.values.set(STORAGE_KEY, JSON.stringify(data))
  return { storage, store: createPlannerStore(() => storage, emptyData) }
}
module.exports = { emptyData, event, item, withPlan, MemoryStorage, setup }
