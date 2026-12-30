export type CategoryId = 'study' | 'work' | 'job' | 'personal' | 'health' | 'exam'

export type DateKey = string // YYYY-MM-DD
export type TimeStr = string // HH:MM (00:00 ~ 24:00)
export type TimeKind = 'timed' | 'allDay' | 'unscheduled'

export interface CalEvent {
  id: string
  title: string
  category: CategoryId
  start: DateKey
  end: DateKey
  startTime?: TimeStr
  endTime?: TimeStr
  details?: string
  taskId?: string
  planKey?: string
  /** Optional at input boundaries for compatibility; persistence fills these fields. */
  timeKind?: TimeKind
  fixed?: boolean
  done?: boolean
}

export interface Task {
  id: string
  date: DateKey
  title: string
  done: boolean
}

/** 준비물·주의사항. source 는 추후 날씨·지도 API 연동 시 자동 생성 항목을 구분하기 위한 필드 */
export interface PrepItem {
  id: string
  date: DateKey
  text: string
  done: boolean
  source: 'user' | 'weather' | 'map'
}

export interface PlanItem {
  id: string
  date: DateKey
  startTime?: TimeStr
  endTime?: TimeStr
  title: string
  details: string
  category: CategoryId
  endDate?: DateKey
  /** Optional for v1/v2 compatibility; omitted means 'timed'. */
  timeKind?: TimeKind
  /** Existing CalEvent ID when rescheduling an incomplete, non-fixed event in place. */
  sourceEventId?: string
}

export interface PlanContinuation {
  nextStartDate: DateKey
  endDate: DateKey
  label: string
}

export interface PlanOption {
  id: string
  label: string
  name: string
  reason: string
  items: PlanItem[]
}

export interface PlanCard {
  id: string
  options: PlanOption[]
  selectedId: string
  registeredOptionId?: string
  continuation?: PlanContinuation
}

export type AiIntent = 'advice' | 'question' | 'draft' | 'plan' | 'reschedule'

export interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  plan?: PlanCard
  createdAt: number
  /** Optional for v1/v2 compatibility; marks real AI vs prepared demo replies. */
  source?: 'live' | 'demo'
  intent?: AiIntent
}

export interface ChatSession {
  id: string
  date: DateKey
  title: string
  step: number
  messages: ChatMessage[]
}

export type ThemeId = 'navy' | 'mint' | 'charcoal'

export interface AppData {
  version: number
  events: CalEvent[]
  tasks: Task[]
  preps: PrepItem[]
  memos: Record<DateKey, string>
  sessions: ChatSession[]
  activeSessionId: string
  theme: ThemeId
}

export type View = 'assistant' | 'calendar' | 'planner'
