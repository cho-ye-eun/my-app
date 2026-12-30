require('./component-alias.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { EventForm } = require('../.test-build/components/zz/event-dialog.js')
const { Dialog } = require('../.test-build/components/ui/dialog.js')
const { WriteFeedback } = require('../.test-build/components/zz/write-feedback.js')
const { PlanCardView } = require('../.test-build/components/zz/assistant/plan-card.js')
const { UiContext } = require('../.test-build/components/zz/ui-context.js')
const { findConflicts } = require('../.test-build/lib/zz/calendar.js')
const { event, withPlan } = require('./helpers.cjs')
const h = React.createElement
const noop = () => {}
function form(draft) { return renderToStaticMarkup(h(Dialog,{open:true},h(EventForm,{draft,onDone:noop}))) }
function plan(card) {
  const ui={view:'assistant',selectedDate:'2026-12-30',setView:noop,setSelectedDate:noop,openDay:noop,openEvent:noop,openNewEvent:noop}
  return renderToStaticMarkup(h(UiContext.Provider,{value:ui},h(PlanCardView,{plan:card,sessionId:'s',messageId:'m'})))
}

test('P2 화면은 시간 유형 3종·종료 날짜·고정·완료와 저장 버튼을 제공한다', () => {
  const html=form(event())
  for (const text of ['시간 지정','종일','시간 미정 약속','종료 날짜','고정 일정','완료','추가']) assert.ok(html.includes(text))
  assert.ok(html.includes('id="ev-end"')); assert.ok(html.includes('id="ev-kind"'))
})
test('P2 시간 미정 화면에는 시각 입력이 없고 별도 약속 영역 안내를 보여준다', () => {
  const html=form(event({timeKind:'unscheduled',startTime:undefined,endTime:undefined}))
  assert.ok(!html.includes('id="ev-st"')); assert.ok(!html.includes('id="ev-et"'))
  assert.ok(html.includes('별도의 시간 미정 약속 영역'))
})
test('P2 자정 종료 입력은 다음 날짜·00:00이고 반올림 미리보기를 표시한다', () => {
  const html=form(event({startTime:'23:00',endTime:'24:00'}))
  assert.ok(html.includes('value="2026-12-31"')); assert.ok(html.includes('value="00:00"'))
  assert.ok(html.includes('저장 예정:')); assert.ok(html.includes('2026-12-31 00:00'))
})
test('P2 분 단위 입력의 저장 예정 시각을 화면에서도 확인한다', () => {
  const html=form(event({startTime:'09:35',endTime:'10:35'}))
  assert.ok(html.includes('09:40~10:40')); assert.ok(html.includes('5분부터 올려'))
})
test('P2 충돌 화면은 대상·날짜·시간 및 변경/허용 선택을 함께 렌더링한다', () => {
  const conflicts=findConflicts([event({id:'draft',title:'새 약속'})],[event({id:'existing',title:'기존 약속'})])
  const html=renderToStaticMarkup(h(WriteFeedback,{error:'시간이 겹쳐요',conflicts,waiting:false,onEdit:noop,onAllow:noop}))
  for(const text of ['새 약속','기존 약속','2026-12-30 10:00','2026-12-30 11:00','시간 변경','중복 허용 후 저장']) assert.ok(html.includes(text))
  assert.ok(html.includes('role="alert"'))
})
test('P2 저장 보관 중에는 다시 등록하도록 유도하지 않고 재저장 안내를 표시한다', () => {
  const html=renderToStaticMarkup(h(WriteFeedback,{error:'실패',conflicts:[],waiting:true,onEdit:noop,onAllow:noop}))
  assert.ok(html.includes('변경 내용을 보관 중')); assert.ok(!html.includes('중복 허용 후 저장'))
})
test('P2 이미 등록된 추천안은 추가 버튼 대신 등록 완료 상태를 표시한다', () => {
  const card=withPlan().sessions[0].messages[0].plan
  const html=plan({...card,registeredOptionId:'A'})
  assert.ok(html.includes('캘린더에 추가됨')); assert.ok(!html.includes('A안 캘린더에 추가'))
})
