import { addDays, makeKey, todayKey, uid } from './date'
import type { AppData, ChatMessage, ChatSession } from './types'
import { DATA_VERSION } from './migration'

/** 예시 일정(12월 말 ~ 1월 중순)의 기준 연도. 상반기에 접속하면 직전 연말 기준 */
export function planYears() {
  const now = new Date()
  const dec = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1
  return { dec, jan: dec + 1 }
}

export const WELCOME_TEXT =
  '안녕! 나는 짜줘 비서야. 해야 할 일이나 목표, 마감일을 생각나는 대로 말해줘. 지금 있는 일정을 보고 무리하지 않는 계획을 같이 짜볼게.'

export function welcomeMessage(): ChatMessage {
  return { id: uid('m'), role: 'ai', text: WELCOME_TEXT, createdAt: Date.now() }
}

export function newSession(date: string): ChatSession {
  return {
    id: uid('s'),
    date,
    title: '새 대화',
    step: 0,
    messages: [welcomeMessage()],
  }
}

export function createSeed(): AppData {
  const { dec, jan } = planYears()
  const today = todayKey()
  const D = (d: number) => makeKey(dec, 11, d)
  const J = (d: number) => makeKey(jan, 0, d)

  const tasks = [
    { id: uid('t'), date: today, title: '토익 단어 50개 외우기', done: false },
    { id: uid('t'), date: today, title: 'Part 5 문제 20개 풀기', done: false },
    { id: uid('t'), date: today, title: '프로젝트 기획서 완성하기', done: false },
    { id: uid('t'), date: today, title: '운동하기', done: true },
  ]

  const pastSession: ChatSession = {
    id: uid('s'),
    date: addDays(today, -2),
    title: '개발자 과정 준비',
    step: 9,
    messages: [
      {
        id: uid('m'),
        role: 'user',
        text: '다음 주에 개발자 과정 시작하는데 미리 뭘 해두면 좋을까?',
        createdAt: Date.now() - 172800000,
      },
      {
        id: uid('m'),
        role: 'ai',
        text: '과정 전날까지 노트북 개발 환경(Node, Git)만 세팅해두면 충분해. 첫날은 적응 기간이니까 저녁 일정은 비워두는 걸 추천할게. 준비물은 데일리 플래너에 적어둘까?',
        createdAt: Date.now() - 172790000,
      },
      {
        id: uid('m'),
        role: 'user',
        text: '응 좋아, 그렇게 해줘.',
        createdAt: Date.now() - 172780000,
      },
      {
        id: uid('m'),
        role: 'ai',
        text: '좋아! 노트북과 충전기 챙기기를 준비물에 넣어뒀어. 과정 잘 시작하길 바랄게.',
        createdAt: Date.now() - 172770000,
      },
    ],
  }

  const current = newSession(today)

  return {
    version: DATA_VERSION,
    theme: 'navy',
    events: [
      { id: uid('e'), title: '개발자 과정', category: 'work', start: D(28), end: D(30), details: '오프라인 부트캠프 집중 과정' },
      { id: uid('e'), title: '친구와 약속', category: 'personal', start: D(31), end: J(1), details: '연말·새해 여행' },
      { id: uid('e'), title: '아르바이트', category: 'job', start: J(2), end: J(3), details: '카페 오픈 근무' },
      { id: uid('e'), title: '토익 공부', category: 'study', start: J(7), end: J(15) },
      { id: uid('e'), title: '토익 시험', category: 'exam', start: J(16), end: J(16), details: '09:20까지 입실' },
      { id: uid('e'), title: '개발자 과정 오전 세션', category: 'work', start: today, end: today, startTime: '09:30', endTime: '12:30', details: 'React 상태 관리 강의 및 실습' },
      { id: uid('e'), title: '점심 및 휴식', category: 'personal', start: today, end: today, startTime: '12:30', endTime: '13:30' },
      { id: uid('e'), title: '팀 프로젝트 실습', category: 'work', start: today, end: today, startTime: '13:30', endTime: '16:00', details: '와이어프레임 리뷰, 역할 분담' },
      { id: uid('e'), title: '멘토 미팅', category: 'work', start: today, end: today, startTime: '16:20', endTime: '17:00', details: '3층 세미나실 · 포트폴리오 피드백' },
      { id: uid('e'), title: '하체 운동', category: 'health', start: today, end: today, startTime: '19:00', endTime: '19:50', details: '스쿼트 4세트, 런지 3세트', taskId: tasks[3].id },
    ],
    tasks,
    preps: [
      { id: uid('p'), date: today, text: '노트북과 충전기 챙기기', done: false, source: 'user' },
      { id: uid('p'), date: today, text: '미팅 시작 10분 전 도착하기', done: false, source: 'user' },
      { id: uid('p'), date: today, text: '시험 접수 확인하기', done: true, source: 'user' },
      { id: uid('p'), date: J(16), text: '신분증 · 수험표 챙기기', done: false, source: 'user' },
      { id: uid('p'), date: J(16), text: '09:20까지 고사장 입실', done: false, source: 'user' },
    ],
    memos: {
      [today]: '기획서는 목차부터 잡고, 멘토님께 질문할 내용 3가지 정리해두기.',
    },
    sessions: [current, pastSession],
    activeSessionId: current.id,
  }
}
