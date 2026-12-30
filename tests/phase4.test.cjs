require('./component-alias.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const {
  buildAiContext,
  buildPlanCardFromAi,
  validateAiPayload,
} = require('../.test-build/lib/zz/ai-contract.js')
const { migrateAppData } = require('../.test-build/lib/zz/migration.js')
const { ChatMessageItem } = require('../.test-build/components/zz/assistant/chat-message.js')
const { PlanCardView } = require('../.test-build/components/zz/assistant/plan-card.js')
const { UiContext } = require('../.test-build/components/zz/ui-context.js')
const { emptyData, event, setup } = require('./helpers.cjs')

const h = React.createElement
const noop = () => {}

function makeSeqId() {
  let n = 0
  return (prefix) => `${prefix}_${++n}`
}

test('P4 A/B 계획 추천·continuation 검증 및 선택안 단일 등록이 동작한다', () => {
  const raw = {
    intent: 'plan',
    reply: '집중형과 균형형 두 가지를 준비했어!',
    items: [],
    options: [
      {
        label: 'A안',
        name: '집중형',
        reason: '오전 집중으로 빠르게 끝내는 안',
        items: [{ title: '토익 단어 50개', date: '2026-12-31', timeKind: 'timed', startTime: '09:00', endTime: '10:00', category: 'study', details: 'Day 1 암기' }],
      },
      {
        label: 'B안',
        name: '균형형',
        reason: '휴식과 운동을 함께 넣은 안',
        items: [{ title: '가벼운 복습', date: '2026-12-31', timeKind: 'timed', startTime: '10:00', endTime: '11:00', category: 'study', details: 'Day 1 단어 30개' }],
      },
    ],
    continuation: {
      nextStartDate: '2027-01-06',
      endDate: '2027-01-15',
      label: '1월 6일~1월 15일 이어서 생성',
    },
  }
  const validated = validateAiPayload(raw, [], makeSeqId())
  assert.equal(validated.intent, 'plan')
  assert.equal(validated.options.length, 2)
  assert.equal(validated.continuation.nextStartDate, '2027-01-06')

  const card = buildPlanCardFromAi(validated, makeSeqId())
  const data = emptyData()
  data.sessions = [{
    id: 'session-1',
    date: '2026-12-30',
    title: '장기 계획',
    step: 0,
    messages: [{ id: 'message-1', role: 'ai', text: validated.reply, plan: card, createdAt: 1, source: 'live', intent: 'plan' }],
  }]
  data.activeSessionId = 'session-1'
  const { store } = setup(data)

  assert.equal(store.getState().events.length, 0)
  assert.equal(store.selectPlanOption('session-1', 'message-1', 'B'), true)
  assert.equal(store.registerPlan('session-1', 'message-1'), 1)
  assert.deepEqual(store.getState().events.map((e) => e.title), ['가벼운 복습'])
  assert.equal(store.registerPlan('session-1', 'message-1'), 0)
})

test('P4 buildAiContext는 직전 미확정 추천안 요약과 기존 일정 ID를 함께 전달한다', () => {
  const ctx = buildAiContext({
    baseDate: '2026-12-30',
    today: '2026-12-30',
    message: '30일 저녁은 빼고 다음 날로 옮겨줘',
    events: [event({ id: 'ev_1', title: '고정 수업', fixed: true })],
    messages: [],
    activePlan: {
      id: 'A',
      label: 'A안',
      name: '집중형',
      reason: '이유',
      items: [{ id: 'pi_1', title: '토익 문법', date: '2026-12-30', timeKind: 'timed', startTime: '19:00', endTime: '20:00', category: 'study', details: 'Part 5' }],
    },
  })
  assert.equal(ctx.events[0].id, 'ev_1')
  assert.equal(ctx.events[0].fixed, true)
  assert.equal(ctx.activePlan.name, '집중형')
  assert.equal(ctx.activePlan.items[0].title, '토익 문법')
})

test('P4 재배치는 고정·완료 일정을 거부하고 미완료 비고정 일정만 복제 없이 이동한다', () => {
  const existingEvents = [
    event({ id: 'todo_ev', title: '미완료 공부', start: '2026-12-30', end: '2026-12-30', startTime: '14:00', endTime: '15:00' }),
    event({ id: 'fixed_ev', title: '고정 약속', start: '2026-12-30', end: '2026-12-30', startTime: '16:00', endTime: '17:00', fixed: true }),
    event({ id: 'done_ev', title: '끝난 공부', start: '2026-12-30', end: '2026-12-30', startTime: '09:00', endTime: '10:00', done: true }),
  ]

  const fixedAttempt = validateAiPayload({
    intent: 'reschedule',
    reply: '고정 일정을 옮겼어',
    items: [{ title: '고정 약속', date: '2026-12-31', timeKind: 'timed', startTime: '16:00', endTime: '17:00', category: 'personal', sourceEventId: 'fixed_ev' }],
  }, existingEvents, makeSeqId())
  assert.equal(fixedAttempt.intent, 'question')
  assert.equal(fixedAttempt.items.length, 0)

  const doneAttempt = validateAiPayload({
    intent: 'reschedule',
    reply: '완료 일정을 옮겼어',
    items: [{ title: '끝난 공부', date: '2026-12-31', timeKind: 'timed', startTime: '09:00', endTime: '10:00', category: 'study', sourceEventId: 'done_ev' }],
  }, existingEvents, makeSeqId())
  assert.equal(doneAttempt.intent, 'question')
  assert.equal(doneAttempt.items.length, 0)

  const valid = validateAiPayload({
    intent: 'reschedule',
    reply: '미완료 일정만 내일 오전으로 옮기는 재배치안이야.',
    items: [{ title: '미완료 공부', date: '2026-12-31', timeKind: 'timed', startTime: '10:00', endTime: '11:00', category: 'study', details: '이월', sourceEventId: 'todo_ev' }],
  }, existingEvents, makeSeqId())
  assert.equal(valid.intent, 'reschedule')
  assert.equal(valid.items[0].sourceEventId, 'todo_ev')

  const data = emptyData()
  data.tasks = [{ id: 'task_1', date: '2026-12-30', title: '미완료 공부', done: false }]
  data.events = [{ ...existingEvents[0], taskId: 'task_1' }, existingEvents[1], existingEvents[2]]
  const card = buildPlanCardFromAi(valid, makeSeqId())
  data.sessions = [{
    id: 'session-1',
    date: '2026-12-30',
    title: '재배치',
    step: 0,
    messages: [{ id: 'message-1', role: 'ai', text: valid.reply, plan: card, createdAt: 1, source: 'live', intent: 'reschedule' }],
  }]
  data.activeSessionId = 'session-1'
  const { store } = setup(data)

  assert.equal(store.getState().events.find((e) => e.id === 'todo_ev').start, '2026-12-30')
  assert.equal(store.registerPlan('session-1', 'message-1'), 1)
  assert.equal(store.getState().events.length, 3)
  assert.equal(store.getState().events.find((e) => e.id === 'todo_ev').start, '2026-12-31')
  assert.equal(store.getState().events.find((e) => e.id === 'todo_ev').startTime, '10:00')
  assert.equal(store.getState().tasks[0].date, '2026-12-31')
})

test('P4 migration과 UI 렌더링은 plan/reschedule 배지·기존 일정 이동·이어서 생성 버튼을 지원한다', () => {
  const card = buildPlanCardFromAi(validateAiPayload({
    intent: 'plan',
    reply: '계획이야',
    items: [],
    options: [{
      label: 'A안',
      name: '장기 계획',
      reason: '단계별 진행',
      items: [{ title: '단어 암기', date: '2026-12-31', timeKind: 'timed', startTime: '09:00', endTime: '10:00', category: 'study' }],
    }],
    continuation: { nextStartDate: '2027-01-06', endDate: '2027-01-12', label: '1월 6일~1월 12일 이어서 생성' },
  }, [], makeSeqId()), makeSeqId())

  const data = emptyData()
  data.sessions = [{
    id: 's1',
    date: '2026-12-30',
    title: '계획',
    step: 0,
    messages: [{ id: 'm1', role: 'ai', text: '계획이야', plan: card, createdAt: 1, source: 'live', intent: 'plan' }],
  }]
  data.activeSessionId = 's1'
  assert.equal(migrateAppData(data).sessions[0].messages[0].plan.continuation.nextStartDate, '2027-01-06')

  const msgHtml = renderToStaticMarkup(h(ChatMessageItem, {
    sessionId: 's1',
    message: { id: 'm2', role: 'ai', text: '재배치안이야', createdAt: 1, source: 'live', intent: 'reschedule' },
  }))
  assert.ok(msgHtml.includes('AI 응답 · 재배치안'))

  const ui = { view: 'assistant', selectedDate: '2026-12-30', setView: noop, setSelectedDate: noop, openDay: noop, openEvent: noop, openNewEvent: noop }
  const cardWithMove = {
    ...card,
    options: [{ ...card.options[0], items: [{ ...card.options[0].items[0], sourceEventId: 'todo_ev' }] }],
  }
  const cardHtml = renderToStaticMarkup(h(UiContext.Provider, { value: ui }, h(PlanCardView, { plan: cardWithMove, sessionId: 's1', messageId: 'm1', onContinuePlan: noop })))
  assert.ok(cardHtml.includes('기존 일정 이동'))
  assert.ok(cardHtml.includes('1월 6일~1월 12일 이어서 생성'))
})
