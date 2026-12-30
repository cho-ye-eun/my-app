import { addDays, diffDays, formatMonthDay, makeKey, minToTime, timeToMin, uid } from './date'
import { planYears } from './seed'
import type { CategoryId, ChatSession, PlanCard, PlanItem, PlanOption } from './types'

/**
 * 시연용 AI. 실제 AI API 대신 미리 준비된 시나리오로 응답한다.
 * 추후 실제 모델을 연결할 때는 getDemoReply 와 같은 시그니처의 서버 함수로 교체하면 된다.
 */

export const DEMO_PROMPTS = [
  '나 토익도 해야 하고 알바도 해야 하고 운동도 하고 싶은데 1월 16일에 토익 시험이 있어. 뭐부터 해야 할까?',
  '아니야, 그날은 오후에 약속도 있어서 오전에만 공부할 수 있을 것 같아.',
]

type Slot = [string, string, string, string, CategoryId]

const item = (date: string, [s, e, title, details, category]: Slot): PlanItem => ({
  id: uid('pi'),
  date,
  startTime: s,
  endTime: e,
  title,
  details,
  category,
})

function studyRange() {
  const { jan } = planYears()
  const start = makeKey(jan, 0, 7)
  const end = makeKey(jan, 0, 15)
  const days: string[] = []
  for (let i = 0; i <= diffDays(start, end); i++) days.push(addDays(start, i))
  return { days, jan }
}

function buildFocusPlan(): PlanOption {
  const { days } = studyRange()
  const items: PlanItem[] = []
  days.forEach((date, i) => {
    const day = i + 1
    if (i === days.length - 1) {
      items.push(
        item(date, ['09:00', '11:00', '실전 모의고사', 'LC+RC 200문항, 실제 시험 시간에 맞춰 풀기', 'exam']),
        item(date, ['11:00', '12:00', '오답 정리', '틀린 유형만 빠르게 다시 보기', 'study']),
        item(date, ['12:00', '13:00', '점심 및 휴식', '가볍게 먹고 산책', 'personal']),
        item(date, ['14:00', '15:00', '최종 단어 점검', '헷갈린 단어장 1회독', 'study']),
      )
      return
    }
    items.push(
      item(date, ['09:00', '10:00', '토익 단어 암기', `Day ${day} 단어 50개 + 전날 단어 복습`, 'study']),
      item(date, ['10:00', '11:30', 'RC 기출문제 풀이', day % 2 ? 'Part 5·6 실전 1회분' : 'Part 7 단일·이중 지문', 'study']),
      item(date, ['11:30', '12:00', '오답 정리', '틀린 문제 이유 한 줄씩 적기', 'study']),
      item(date, ['12:00', '13:00', '점심 및 휴식', '', 'personal']),
      item(date, ['14:00', '15:30', 'LC 파트별 듣기', day % 2 ? 'Part 2·3 듣기 + 받아쓰기' : 'Part 4 담화 + 쉐도잉', 'study']),
    )
  })
  return {
    id: 'A',
    label: 'A안',
    name: '학습 집중형',
    reason: '시험까지 9일이 남았고 그 기간엔 다른 일정이 없어. 오전엔 RC, 오후엔 LC로 하루 약 4시간을 확보해서 점수를 빠르게 끌어올리는 계획이야.',
    items,
  }
}

function buildBalancedPlan(): PlanOption {
  const { days } = studyRange()
  const items: PlanItem[] = []
  days.forEach((date, i) => {
    const day = i + 1
    if (i === days.length - 1) {
      items.push(
        item(date, ['10:00', '12:00', '실전 모의고사', '시험 시간 감각 익히기', 'exam']),
        item(date, ['12:00', '13:00', '점심 및 휴식', '', 'personal']),
        item(date, ['18:30', '19:10', '가벼운 산책', '긴장 풀기, 무리한 운동은 쉬기', 'health']),
        item(date, ['21:00', '21:30', '준비물 챙기고 일찍 자기', '신분증 · 수험표 · 시계', 'personal']),
      )
      return
    }
    items.push(
      item(date, ['09:30', '10:30', '토익 단어 암기', `Day ${day} 단어 40개`, 'study']),
      item(date, ['10:30', '12:00', day % 2 ? 'RC 기출문제 풀이' : 'LC 파트별 듣기', day % 2 ? 'Part 5·6 위주' : 'Part 2·3 위주', 'study']),
      item(date, ['12:00', '13:00', '점심 및 휴식', '', 'personal']),
    )
    if (day % 2) items.push(item(date, ['18:30', '19:30', '운동', '헬스 또는 러닝 40분 + 스트레칭', 'health']))
    items.push(item(date, ['21:00', '21:30', '오늘 공부 복습', '오답 노트 훑어보기', 'study']))
  })
  return {
    id: 'B',
    label: 'B안',
    name: '일상 균형형',
    reason: '하루 2~3시간만 공부하고 이틀에 한 번 운동을 넣었어. 컨디션을 지키면서 꾸준히 가는 게 목표야. 시험 전날은 실전 감각만 점검해.',
    items,
  }
}

function buildRevisedPlan(base: PlanOption): PlanOption {
  const { jan } = planYears()
  const target = makeKey(jan, 0, 8)
  const next = makeKey(jan, 0, 9)
  const moved = base.items.filter(
    (it) => it.date === target && it.startTime !== undefined && timeToMin(it.startTime) >= 13 * 60 && it.category !== 'personal',
  )
  const kept = base.items.filter((it) => !moved.includes(it)).map((it) => ({ ...it, id: uid('pi') }))

  kept.push({
    id: uid('pi'),
    date: target,
    startTime: '13:30',
    endTime: '18:00',
    title: '오후 약속',
    details: '공부 일정 없음',
    category: 'personal',
  })

  let cursor = 19 * 60
  moved.forEach((it) => {
    if (!it.startTime || !it.endTime) return
    const len = timeToMin(it.endTime) - timeToMin(it.startTime)
    kept.push({
      ...it,
      id: uid('pi'),
      date: next,
      startTime: minToTime(cursor),
      endTime: minToTime(cursor + len),
      details: `${formatMonthDay(target)}에서 옮긴 분량${it.details ? ` · ${it.details}` : ''}`,
    })
    cursor += len + 10
  })

  kept.sort((a, b) => (a.date === b.date ? (a.startTime ?? '').localeCompare(b.startTime ?? '') : a.date.localeCompare(b.date)))

  return {
    id: `${base.id}-rev`,
    label: '수정안',
    name: `${base.name} · 오전 집중`,
    reason: `${formatMonthDay(target)}은 오전에만 공부하고, 오후에 하려던 분량은 다음 날 저녁으로 옮겼어. 하루에 몰리지 않도록 옮긴 분량은 짧게 나눴어.`,
    items: kept,
  }
}

export interface DemoReply {
  text: string
  plan?: PlanCard
  nextStep: number
  title?: string
}

function latestPlan(session: ChatSession) {
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const p = session.messages[i].plan
    if (p) return p
  }
  return undefined
}

export function getDemoReply(session: ChatSession, text: string): DemoReply {
  const t = text.trim()

  if (session.step === 0) {
    if (t.length < 6) {
      return {
        text: '좋아, 같이 짜보자! 어떤 목표가 있는지, 마감일이나 꼭 지켜야 하는 일정이 있는지 조금만 더 알려줄래?',
        nextStep: 0,
      }
    }
    const a = buildFocusPlan()
    const b = buildBalancedPlan()
    return {
      text: '시험까지 남은 기간과 기존 일정을 보니, 1월 2~3일 알바가 끝난 뒤 7일부터 공부 시간을 조금씩 나눠서 확보하는 게 좋겠어. 두 가지 계획을 추천해 줄게! 마음에 드는 쪽을 고르고 자유롭게 고쳐도 돼.',
      plan: { id: uid('plan'), options: [a, b], selectedId: 'A' },
      nextStep: 1,
      title: '토익 시험 대비 계획',
    }
  }

  if (session.step === 1 && /약속|오전|오후|아니|안 ?돼|못|바빠/.test(t)) {
    const prev = latestPlan(session)
    const base = prev?.options.find((o) => o.id === prev.selectedId) ?? buildFocusPlan()
    const revised = buildRevisedPlan(base)
    return {
      text: '그러면 오전에 집중적으로 공부하고 나머지 분량을 다음 날로 옮기는 게 좋겠어. "그날"은 1월 8일로 생각하고 바꿔봤는데, 다른 날이면 말해줘!',
      plan: { id: uid('plan'), options: [revised], selectedId: revised.id },
      nextStep: 2,
    }
  }

  if (/고마|좋아|완벽|괜찮/.test(t)) {
    return {
      text: '다행이다! 마음에 드는 계획을 "캘린더에 추가"로 등록해두면 데일리 플래너에서 하루 시간표로 볼 수 있어. 너무 빡빡하다 싶으면 언제든 다시 말해줘.',
      nextStep: session.step,
    }
  }

  return {
    text: '알겠어. 지금은 시연 모드라서 준비된 시나리오 안에서만 답할 수 있어. 계획을 다시 짜고 싶으면 상황(가능한 시간대, 피하고 싶은 날)을 알려주거나 아래 추천 문장을 눌러봐.',
    nextStep: session.step,
  }
}
