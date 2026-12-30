
import { todayKey, uid } from './date'
import type { AppData, ChatMessage, ChatSession } from './types'
import { DATA_VERSION } from './migration'

export function planYears() {
  const now = new Date()
  const dec = now.getMonth() >= 6
    ? now.getFullYear()
    : now.getFullYear() - 1
  return { dec, jan: dec + 1 }
}

export const WELCOME_TEXT =
  '안녕! 나는 짜줘 비서야. 해야 할 일이나 목표, 마감일을 생각나는 대로 말해줘. 지금 있는 일정을 보고 무리하지 않는 계획을 같이 짜볼게.'

export function welcomeMessage(): ChatMessage {
  return {
    id: uid('m'),
    role: 'ai',
    text: WELCOME_TEXT,
    createdAt: Date.now(),
  }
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
  const today = todayKey()
  const current = newSession(today)

  return {
    version: DATA_VERSION,
    theme: 'navy',
    events: [],
    tasks: [],
    preps: [],
    memos: {},
    sessions: [current],
    activeSessionId: current.id,
  }
}
