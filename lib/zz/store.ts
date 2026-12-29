'use client'

import { useSyncExternalStore } from 'react'
import { uid } from './date'
import { createSeed, newSession } from './seed'
import type {
  AppData,
  CalEvent,
  ChatMessage,
  PlanItem,
  PrepItem,
  Task,
  ThemeId,
} from './types'

const STORAGE_KEY = 'zzajwo:data:v1'

let state: AppData | null = null
let serverSnapshot: AppData | null = null
const listeners = new Set<() => void>()

function load(): AppData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppData
      if (parsed?.version === 1) return parsed
    }
  } catch {
    // 손상된 저장 데이터는 무시하고 초기 데이터로 시작
  }
  const seed = createSeed()
  persist(seed)
  return seed
}

function persist(data: AppData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // 저장 공간 부족 등은 무시 (메모리 상태는 유지)
  }
}

function getState(): AppData {
  if (!state) state = load()
  return state
}

function getServerState(): AppData {
  if (!serverSnapshot) serverSnapshot = createSeed()
  return serverSnapshot
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function update(fn: (s: AppData) => AppData) {
  state = fn(getState())
  persist(state)
  listeners.forEach((l) => l())
}

export function useAppData() {
  return useSyncExternalStore(subscribe, getState, getServerState)
}

/* ---------- 일정 ---------- */

export function addEvent(e: Omit<CalEvent, 'id'>) {
  const ev = { ...e, id: uid('e') }
  update((s) => ({ ...s, events: [...s.events, ev] }))
  return ev
}

export function updateEvent(id: string, patch: Partial<CalEvent>) {
  update((s) => ({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
}

export function deleteEvent(id: string) {
  update((s) => ({ ...s, events: s.events.filter((e) => e.id !== id) }))
}

/* ---------- 체크리스트 (타임라인 일정과 taskId 로 연결) ---------- */

export function addTask(date: string, title: string) {
  const t: Task = { id: uid('t'), date, title, done: false }
  update((s) => ({ ...s, tasks: [...s.tasks, t] }))
  return t
}

export function updateTask(id: string, patch: Partial<Task>) {
  update((s) => {
    const tasks = s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t))
    const events =
      patch.title !== undefined
        ? s.events.map((e) => (e.taskId === id ? { ...e, title: patch.title as string } : e))
        : s.events
    return { ...s, tasks, events }
  })
}

export function toggleTask(id: string) {
  update((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }))
}

export function deleteTask(id: string) {
  update((s) => ({
    ...s,
    tasks: s.tasks.filter((t) => t.id !== id),
    events: s.events.map((e) => (e.taskId === id ? { ...e, taskId: undefined } : e)),
  }))
}

/* ---------- 준비물 · 메모 ---------- */

export function addPrep(date: string, text: string) {
  const p: PrepItem = { id: uid('p'), date, text, done: false, source: 'user' }
  update((s) => ({ ...s, preps: [...s.preps, p] }))
}

export function updatePrep(id: string, patch: Partial<PrepItem>) {
  update((s) => ({ ...s, preps: s.preps.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
}

export function deletePrep(id: string) {
  update((s) => ({ ...s, preps: s.preps.filter((p) => p.id !== id) }))
}

export function setMemo(date: string, text: string) {
  update((s) => ({ ...s, memos: { ...s.memos, [date]: text } }))
}

/* ---------- AI 대화 ---------- */

export function startSession(date: string) {
  const session = newSession(date)
  update((s) => ({ ...s, sessions: [session, ...s.sessions], activeSessionId: session.id }))
  return session
}

export function openSession(id: string) {
  update((s) => ({ ...s, activeSessionId: id }))
}

export function deleteSession(id: string) {
  update((s) => {
    const sessions = s.sessions.filter((x) => x.id !== id)
    if (sessions.length === 0) {
      const fresh = newSession(s.sessions.find((x) => x.id === id)?.date ?? '')
      return { ...s, sessions: [fresh], activeSessionId: fresh.id }
    }
    return {
      ...s,
      sessions,
      activeSessionId: s.activeSessionId === id ? sessions[0].id : s.activeSessionId,
    }
  })
}

export function appendMessage(
  sessionId: string,
  msg: Omit<ChatMessage, 'id' | 'createdAt'>,
  patch?: { step?: number; title?: string },
) {
  const m: ChatMessage = { ...msg, id: uid('m'), createdAt: Date.now() }
  update((s) => ({
    ...s,
    sessions: s.sessions.map((x) =>
      x.id === sessionId
        ? {
            ...x,
            messages: [...x.messages, m],
            step: patch?.step ?? x.step,
            title:
              patch?.title ??
              (x.title === '새 대화' && msg.role === 'user' ? msg.text.slice(0, 18) : x.title),
          }
        : x,
    ),
  }))
}

function mapPlan(
  sessionId: string,
  messageId: string,
  fn: (plan: NonNullable<ChatMessage['plan']>) => NonNullable<ChatMessage['plan']>,
) {
  update((s) => ({
    ...s,
    sessions: s.sessions.map((x) =>
      x.id !== sessionId
        ? x
        : {
            ...x,
            messages: x.messages.map((m) => (m.id === messageId && m.plan ? { ...m, plan: fn(m.plan) } : m)),
          },
    ),
  }))
}

export function selectPlanOption(sessionId: string, messageId: string, optionId: string) {
  mapPlan(sessionId, messageId, (p) => (p.registeredOptionId ? p : { ...p, selectedId: optionId }))
}

export function savePlanItems(sessionId: string, messageId: string, optionId: string, items: PlanItem[]) {
  mapPlan(sessionId, messageId, (p) =>
    p.registeredOptionId
      ? p
      : { ...p, options: p.options.map((o) => (o.id === optionId ? { ...o, items } : o)) },
  )
}

/** 선택한 계획을 캘린더에 반영. 이미 등록된 카드는 다시 등록하지 않는다. */
export function registerPlan(sessionId: string, messageId: string): number {
  const s = getState()
  const msg = s.sessions.find((x) => x.id === sessionId)?.messages.find((m) => m.id === messageId)
  const plan = msg?.plan
  if (!plan || plan.registeredOptionId) return 0
  const option = plan.options.find((o) => o.id === plan.selectedId)
  if (!option) return 0
  const planKey = `${plan.id}:${option.id}`
  if (s.events.some((e) => e.planKey === planKey)) return 0

  const newEvents: CalEvent[] = option.items
    .filter((it) => it.title.trim() && it.startTime < it.endTime)
    .map((it) => ({
      id: uid('e'),
      title: it.title.trim(),
      category: it.category,
      start: it.date,
      end: it.date,
      startTime: it.startTime,
      endTime: it.endTime,
      details: it.details,
      planKey,
    }))

  update((st) => ({ ...st, events: [...st.events, ...newEvents] }))
  mapPlan(sessionId, messageId, (p) => ({ ...p, registeredOptionId: option.id }))
  return newEvents.length
}

/* ---------- 설정 ---------- */

export function setTheme(theme: ThemeId) {
  update((s) => ({ ...s, theme }))
}

export function resetAll() {
  update(() => createSeed())
}
