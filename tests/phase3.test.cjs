require('./component-alias.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const {
  buildAiContext,
  buildDraftPlanCard,
  MAX_AI_HISTORY_MESSAGES,
  validateAiPayload,
  validateAiRequest,
} = require('../.test-build/lib/zz/ai-contract.js')
const {
  AiServerError,
  callGemini,
  DEFAULT_GEMINI_MODEL,
  getAiStatus,
} = require('../.test-build/lib/zz/gemini-server.js')
const { migrateAppData } = require('../.test-build/lib/zz/migration.js')
const { timeKindOf } = require('../.test-build/lib/zz/calendar.js')
const { eventsOn } = require('../.test-build/lib/zz/selectors.js')
const { GET: getChatRoute, POST: postChatRoute } = require('../.test-build/app/api/chat/route.js')
const { ChatMessageItem, TypingBubble } = require('../.test-build/components/zz/assistant/chat-message.js')
const { PlanCardView } = require('../.test-build/components/zz/assistant/plan-card.js')
const { UiContext } = require('../.test-build/components/zz/ui-context.js')
const { emptyData, event, setup, withPlan } = require('./helpers.cjs')

const h = React.createElement
const noop = () => {}

function makeSeqId() {
  let n = 0
  return (prefix) => `${prefix}_${++n}`
}

test('P3 buildAiContext는 관련 기간 일정과 최근 대화만 추려서 전달한다', () => {
  const events = [
    event({ id: 'old', title: '옛날 일정', start: '2026-10-01', end: '2026-10-01' }),
    event({ id: 'near', title: '가까운 일정', start: '2026-12-30', end: '2026-12-30', fixed: true }),
    event({ id: 'unsched', title: '시간 미정 약속', start: '2027-01-01', end: '2027-01-01', timeKind: 'unscheduled', startTime: undefined, endTime: undefined }),
    event({ id: 'far', title: '먼 미래 일정', start: '2028-05-01', end: '2028-05-01' }),
  ]
  const messages = Array.from({ length: 15 }, (_, i) => ({
    id: `m_${i}`,
    role: i % 2 === 0 ? 'user' : 'ai',
    text: `메시지 ${i}`,
    createdAt: i,
  }))
  const ctx = buildAiContext({
    baseDate: '2026-12-30',
    today: '2026-12-30',
    message: '일정 확인해줘',
    events,
    messages,
  })
  assert.deepEqual(ctx.events.map((e) => e.title), ['가까운 일정', '시간 미정 약속'])
  assert.equal(ctx.events[0].fixed, true)
  assert.equal(ctx.events[1].timeKind, 'unscheduled')
  assert.equal(ctx.events[1].startTime, undefined)
  assert.equal(ctx.history.length, MAX_AI_HISTORY_MESSAGES)
  assert.equal(ctx.history[0].text, '메시지 5')
})

test('P3 validateAiRequest는 빈 메시지·길이 초과·잘못된 날짜를 거부한다', () => {
  assert.throws(() => validateAiRequest({ message: '   ', baseDate: '2026-12-30' }), /메시지/)
  assert.throws(() => validateAiRequest({ message: '가'.repeat(501), baseDate: '2026-12-30' }), /500자/)
  assert.throws(() => validateAiRequest({ message: '안녕', baseDate: '2026-13-99' }), /기준 날짜/)
  const ok = validateAiRequest({
    message: '안녕',
    baseDate: '2026-12-30',
    today: '2026-12-30',
    events: [{ title: '미팅', start: '2026-12-30', end: '2026-12-30', timeKind: 'timed', startTime: '10:00', endTime: '11:00', category: 'work' }],
    history: [{ role: 'user', text: '이전 질문' }],
  })
  assert.equal(ok.events.length, 1)
  assert.equal(ok.history.length, 1)
})

test('P3 V10 다중 날짜·연도 경계·시간 미정 추출 초안을 검증하고 확정 시에만 저장한다', () => {
  const raw = {
    intent: 'draft',
    reply: '일정 5개를 초안으로 정리해 봤어. 확인하고 캘린더에 추가 버튼을 눌러줘!',
    items: [
      { title: '기발자 과정', date: '2026-12-28', timeKind: 'timed', startTime: '13:00', endTime: '18:00', category: 'work' },
      { title: '기발자 과정', date: '2026-12-29', timeKind: 'timed', startTime: '13:00', endTime: '18:00', category: 'work' },
      { title: '기발자 과정', date: '2026-12-30', timeKind: 'timed', startTime: '13:00', endTime: '18:00', category: 'work' },
      { title: '약속', date: '2026-12-31', timeKind: 'unscheduled', category: 'personal' },
      { title: '약속', date: '2027-01-01', timeKind: 'unscheduled', category: 'personal' },
    ],
  }
  const validated = validateAiPayload(raw, [], makeSeqId())
  assert.equal(validated.intent, 'draft')
  assert.equal(validated.items.length, 5)
  assert.equal(validated.items[0].startTime, '13:00')
  assert.equal(validated.items[3].timeKind, 'unscheduled')
  assert.equal(validated.items[3].startTime, undefined)
  assert.equal(validated.items[4].date, '2027-01-01')

  const card = buildDraftPlanCard(validated.items, validated.reply, validated.warnings, makeSeqId())
  const data = emptyData()
  data.sessions = [{
    id: 'session-1',
    date: '2026-12-30',
    title: '다중 일정 테스트',
    step: 0,
    messages: [{ id: 'message-1', role: 'ai', text: validated.reply, plan: card, createdAt: 1, source: 'live', intent: 'draft' }],
  }]
  data.activeSessionId = 'session-1'
  const { store } = setup(data)
  assert.equal(store.getState().events.length, 0)
  assert.equal(store.registerPlan('session-1', 'message-1'), 5)
  assert.equal(store.registerPlan('session-1', 'message-1'), 0)
  const dec31 = eventsOn(store.getState().events, '2026-12-31')
  const jan01 = eventsOn(store.getState().events, '2027-01-01')
  assert.equal(dec31.length, 1)
  assert.equal(timeKindOf(dec31[0]), 'unscheduled')
  assert.equal(jan01.length, 1)
  assert.equal(timeKindOf(jan01[0]), 'unscheduled')
})

test('P3 V11 상담과 추가 질문은 모델이 items를 반환해도 초안 카드로 만들지 않는다', () => {
  const advice = validateAiPayload({
    intent: 'advice',
    reply: '따뜻한 국물 요리 어때? 오늘 많이 바빴잖아.',
    items: [{ title: '저녁 먹고 갈까?', date: '2026-12-30', timeKind: 'unscheduled', category: 'personal' }],
  })
  assert.equal(advice.intent, 'advice')
  assert.equal(advice.items.length, 0)

  const question = validateAiPayload({
    intent: 'question',
    reply: '어느 날짜의 오전 6시인지 오후 6시인지 알려줄래? 끝나는 시간도 말해 줘!',
    items: [{ title: '미팅', date: '2026-12-30', timeKind: 'timed', startTime: '18:00', endTime: '19:00', category: 'work' }],
  })
  assert.equal(question.intent, 'question')
  assert.equal(question.items.length, 0)
})

test('P3 반올림 규칙·잘못된 시간 수렴·중복 경고 검증이 공통 규칙과 일치한다', () => {
  const rounded = validateAiPayload({
    intent: 'draft',
    reply: '초안이야',
    items: [{ title: '스터디', date: '2026-12-30', timeKind: 'timed', startTime: '09:05', endTime: '10:35', category: 'study' }],
  }, [{ title: '기존 회의', start: '2026-12-30', end: '2026-12-30', timeKind: 'timed', startTime: '10:00', endTime: '11:00', category: 'work' }])
  assert.equal(rounded.intent, 'draft')
  assert.equal(rounded.items[0].startTime, '09:10')
  assert.equal(rounded.items[0].endTime, '10:40')
  assert.equal(rounded.warnings.length, 1)
  assert.match(rounded.warnings[0], /기존 회의/)

  const collapsed = validateAiPayload({
    intent: 'draft',
    reply: '초안이야',
    items: [{ title: '짧은 일', date: '2026-12-30', timeKind: 'timed', startTime: '09:01', endTime: '09:04', category: 'personal' }],
  })
  assert.equal(collapsed.intent, 'question')
  assert.equal(collapsed.items.length, 0)
  assert.match(collapsed.reply, /종료 시각/)

  const missingEnd = validateAiPayload({
    intent: 'draft',
    reply: '초안이야',
    items: [{ title: '미팅', date: '2026-12-30', timeKind: 'timed', startTime: '18:00', category: 'work' }],
  })
  assert.equal(missingEnd.intent, 'question')
  assert.equal(missingEnd.items.length, 0)
})

test('P3 migration은 기존 v2 timed PlanItem과 새 unscheduled/allDay PlanItem을 모두 검증한다', () => {
  const base = withPlan()
  const migrated = migrateAppData(base)
  assert.equal(migrated.sessions[0].messages[0].plan.options[0].items[0].startTime, '10:00')

  base.sessions[0].messages[0].plan.options[0].items.push({
    id: 'unsched_1',
    date: '2026-12-31',
    title: '연말 약속',
    details: '',
    category: 'personal',
    timeKind: 'unscheduled',
  })
  base.sessions[0].messages[0].plan.options[0].items.push({
    id: 'allday_1',
    date: '2027-01-01',
    title: '신정',
    details: '',
    category: 'personal',
    timeKind: 'allDay',
  })
  const withKinds = migrateAppData(base)
  assert.equal(withKinds.sessions[0].messages[0].plan.options[0].items.length, 3)

  base.sessions[0].messages[0].plan.options[0].items[1].startTime = '10:00'
  assert.throws(() => migrateAppData(base), /item\.timeKind\/time/)
})

test('P3 callGemini는 헤더로만 API 키를 보내고 오류·한도 초과·키 누출 방지를 처리한다', async () => {
  const req = validateAiRequest({ message: '안녕', baseDate: '2026-12-30', today: '2026-12-30' })

  await assert.rejects(
    () => callGemini(req, { env: {} }),
    (err) => err instanceof AiServerError && err.code === 'MISSING_API_KEY' && err.status === 503 && !err.retryable,
  )

  const secret = 'SUPER_SECRET_TEST_KEY_123'
  let seenUrl = ''
  let seenHeader = ''
  const okRes = await callGemini(req, {
    env: { GEMINI_API_KEY: secret, GEMINI_MODEL: 'gemini-3.5-flash-lite' },
    fetchImpl: async (url, init) => {
      seenUrl = String(url)
      seenHeader = init.headers['x-goog-api-key']
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '```json\n{"intent":"advice","reply":"안녕!","items":[]}\n```' }] } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    },
  })
  assert.ok(!seenUrl.includes(secret))
  assert.ok(!seenUrl.includes('key='))
  assert.equal(seenHeader, secret)
  assert.equal(okRes.payload.intent, 'advice')

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret, GEMINI_MODEL: 'gemini-2.5-flash' },
      fetchImpl: async () => new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 }),
    }),
    (err) => err instanceof AiServerError && err.status === 502 && !err.retryable && err.message.includes('NOT_FOUND') && err.message.includes('gemini-3.5-flash-lite'),
  )

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret },
      fetchImpl: async () => new Response(JSON.stringify({ error: { status: 'UNAVAILABLE' } }), { status: 503 }),
    }),
    (err) => err instanceof AiServerError && err.status === 503 && err.retryable,
  )

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret },
      fetchImpl: async () => new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }), { status: 429 }),
    }),
    (err) => err instanceof AiServerError && err.code === 'RATE_LIMIT' && err.status === 429 && err.retryable,
  )

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret },
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: `bad ${secret}` } }), { status: 403 }),
    }),
    (err) => err instanceof AiServerError && err.code === 'AUTH_ERROR' && !err.message.includes(secret),
  )

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret },
      fetchImpl: async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e },
    }),
    (err) => err instanceof AiServerError && err.code === 'TIMEOUT' && err.status === 504 && err.retryable,
  )

  await assert.rejects(
    () => callGemini(req, {
      env: { GEMINI_API_KEY: secret },
      fetchImpl: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not-json' }] } }] }), { status: 200 }),
    }),
    (err) => err instanceof AiServerError && err.code === 'INVALID_RESPONSE' && err.status === 502 && err.retryable,
  )
})

test('P3 getAiStatus는 안전하지 않은 모델명을 기본값으로 대체하고 키를 노출하지 않는다', () => {
  const status = getAiStatus({ GEMINI_API_KEY: 'secret-value', GEMINI_MODEL: '../evil/path' })
  assert.equal(status.configured, true)
  assert.equal(status.model, DEFAULT_GEMINI_MODEL)
  assert.ok(!JSON.stringify(status).includes('secret-value'))
})

test('P3 /api/chat route는 GET 상태와 POST 입력 오류·키 미설정을 안전하게 응답한다', async () => {
  const prevKey = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  try {
    const getRes = await getChatRoute()
    const status = await getRes.json()
    assert.equal(status.configured, false)
    assert.equal(status.provider, 'gemini')

    const badJsonRes = await postChatRoute(new Request('http://127.0.0.1/api/chat', { method: 'POST', body: '{bad' }))
    assert.equal(badJsonRes.status, 400)

    const missingKeyRes = await postChatRoute(new Request('http://127.0.0.1/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '6시에 미팅', baseDate: '2026-12-30', today: '2026-12-30' }),
    }))
    assert.equal(missingKeyRes.status, 503)
    const body = await missingKeyRes.json()
    assert.equal(body.ok, false)
    assert.equal(body.code, 'MISSING_API_KEY')
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey
  }
})

test('P3 화면 렌더링은 실제 AI/시연 배지, 대기 문구, 시간 미정 초안 카드를 구분 표시한다', () => {
  const liveHtml = renderToStaticMarkup(h(ChatMessageItem, {
    sessionId: 's',
    message: { id: 'm1', role: 'ai', text: '오늘 저녁 어때?', createdAt: 1, source: 'live', intent: 'advice' },
  }))
  assert.ok(liveHtml.includes('AI 응답 · 상담'))
  assert.ok(!liveHtml.includes('시연용 답변'))

  const demoHtml = renderToStaticMarkup(h(ChatMessageItem, {
    sessionId: 's',
    message: { id: 'm2', role: 'ai', text: '데모 답변', createdAt: 1, source: 'demo' },
  }))
  assert.ok(demoHtml.includes('시연용 답변'))

  const typingHtml = renderToStaticMarkup(h(TypingBubble))
  assert.ok(typingHtml.includes('일정을 확인하고 있어요.'))

  const card = buildDraftPlanCard([
    { id: 'pi_1', date: '2026-12-31', title: '연말 약속', details: '', category: 'personal', timeKind: 'unscheduled' },
    { id: 'pi_2', date: '2027-01-01', title: '신정', details: '', category: 'personal', timeKind: 'allDay' },
  ], '일정 초안을 만들었어.')
  const ui = { view: 'assistant', selectedDate: '2026-12-30', setView: noop, setSelectedDate: noop, openDay: noop, openEvent: noop, openNewEvent: noop }
  const cardHtml = renderToStaticMarkup(h(UiContext.Provider, { value: ui }, h(PlanCardView, { plan: card, sessionId: 's', messageId: 'm' })))
  assert.ok(cardHtml.includes('시간 미정'))
  assert.ok(cardHtml.includes('종일'))
  assert.ok(cardHtml.includes('초안 캘린더에 추가'))
})
