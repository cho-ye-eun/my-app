import { CalendarError, findConflicts, isDateKey, normalizeEvent, planItemTimeKind, timeKindOf } from './calendar'
import { CATEGORIES, inferCategory } from './categories'
import { addDays, uid } from './date'
import { conflictLabel } from './presentation'
import type { AiIntent, CalEvent, CategoryId, ChatMessage, DateKey, PlanCard, PlanItem, TimeKind, TimeStr } from './types'

export type AiErrorCode =
  | 'MISSING_API_KEY'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'INVALID_REQUEST'
  | 'INVALID_RESPONSE'
  | 'AUTH_ERROR'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR'

export const MAX_AI_MESSAGE_LENGTH = 500
export const MAX_AI_HISTORY_MESSAGES = 10
export const MAX_AI_CONTEXT_EVENTS = 50
export const MAX_AI_DRAFT_ITEMS = 30
export const AI_CONTEXT_DAYS_BEFORE = 7
export const AI_CONTEXT_DAYS_AFTER = 45

const VALID_INTENTS: readonly AiIntent[] = ['advice', 'question', 'draft']
const VALID_TIME_KINDS: readonly TimeKind[] = ['timed', 'allDay', 'unscheduled']
const VALID_CATEGORIES = Object.keys(CATEGORIES) as CategoryId[]

export interface AiContextEvent {
  title: string
  start: DateKey
  end: DateKey
  timeKind: TimeKind
  startTime?: TimeStr
  endTime?: TimeStr
  category: CategoryId
  fixed?: boolean
  done?: boolean
}

export interface AiHistoryMessage {
  role: 'user' | 'ai'
  text: string
}

export interface AiChatRequest {
  message: string
  baseDate: DateKey
  today: DateKey
  events: AiContextEvent[]
  history: AiHistoryMessage[]
}

export interface ValidatedAiReply {
  intent: AiIntent
  reply: string
  items: PlanItem[]
  warnings: string[]
}

export interface AiStatusResponse {
  configured: boolean
  provider: 'gemini'
  model: string
}

export interface AiChatSuccessResponse extends ValidatedAiReply {
  ok: true
  mode: 'live'
  model: string
}

export interface AiChatErrorResponse {
  ok: false
  code: AiErrorCode
  message: string
  retryable: boolean
}

export type AiChatResponse = AiChatSuccessResponse | AiChatErrorResponse

/**
 * Selects only events within the context window around baseDate and recent chat text
 * so unrelated history is not sent to the external AI provider.
 */
export function buildAiContext(input: {
  baseDate: DateKey
  today: DateKey
  message: string
  events: CalEvent[]
  messages: ChatMessage[]
}): AiChatRequest {
  const windowStart = addDays(input.baseDate, -AI_CONTEXT_DAYS_BEFORE)
  const windowEnd = addDays(input.baseDate, AI_CONTEXT_DAYS_AFTER)

  const relevantEvents = input.events
    .filter((event) => event.end >= windowStart && event.start <= windowEnd)
    .sort((a, b) => a.start.localeCompare(b.start) || (a.startTime ?? '').localeCompare(b.startTime ?? ''))
    .slice(0, MAX_AI_CONTEXT_EVENTS)
    .map<AiContextEvent>((event) => {
      const kind = timeKindOf(event)
      return {
        title: event.title.slice(0, 60),
        start: event.start,
        end: event.end,
        timeKind: kind,
        ...(kind === 'timed' && event.startTime && event.endTime
          ? { startTime: event.startTime, endTime: event.endTime }
          : {}),
        category: event.category,
        ...(event.fixed ? { fixed: true } : {}),
        ...(event.done ? { done: true } : {}),
      }
    })

  const history = input.messages
    .slice(-MAX_AI_HISTORY_MESSAGES)
    .map<AiHistoryMessage>((msg) => ({
      role: msg.role,
      text: msg.text.trim().slice(0, MAX_AI_MESSAGE_LENGTH),
    }))
    .filter((msg) => msg.text.length > 0)

  return {
    message: input.message.trim(),
    baseDate: input.baseDate,
    today: input.today,
    events: relevantEvents,
    history,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidCategory(value: unknown): value is CategoryId {
  return typeof value === 'string' && VALID_CATEGORIES.includes(value as CategoryId)
}

function isValidTimeKind(value: unknown): value is TimeKind {
  return typeof value === 'string' && VALID_TIME_KINDS.includes(value as TimeKind)
}

function isValidIntent(value: unknown): value is AiIntent {
  return typeof value === 'string' && VALID_INTENTS.includes(value as AiIntent)
}

export function validateAiRequest(input: unknown): AiChatRequest {
  if (!isRecord(input)) throw new CalendarError('요청 형식이 올바르지 않아요.')
  const message = typeof input.message === 'string' ? input.message.trim() : ''
  if (!message) throw new CalendarError('메시지를 입력해 주세요.')
  if (message.length > MAX_AI_MESSAGE_LENGTH) {
    throw new CalendarError(`메시지는 ${MAX_AI_MESSAGE_LENGTH}자 이하로 입력해 주세요.`)
  }
  if (!isDateKey(input.baseDate)) throw new CalendarError('기준 날짜 형식이 올바르지 않아요.')
  const today = isDateKey(input.today) ? input.today : input.baseDate

  const rawEvents = Array.isArray(input.events) ? input.events.slice(0, MAX_AI_CONTEXT_EVENTS) : []
  const events: AiContextEvent[] = []
  for (const raw of rawEvents) {
    if (!isRecord(raw)) continue
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : ''
    if (!title || !isDateKey(raw.start) || !isDateKey(raw.end) || raw.end < raw.start) continue
    const timeKind: TimeKind = isValidTimeKind(raw.timeKind)
      ? raw.timeKind
      : typeof raw.startTime === 'string' && typeof raw.endTime === 'string'
        ? 'timed'
        : 'allDay'
    const startTime = timeKind === 'timed' && typeof raw.startTime === 'string' ? raw.startTime : undefined
    const endTime = timeKind === 'timed' && typeof raw.endTime === 'string' ? raw.endTime : undefined
    if (timeKind === 'timed' && (!startTime || !endTime)) continue
    events.push({
      title,
      start: raw.start,
      end: raw.end,
      timeKind,
      ...(timeKind === 'timed' ? { startTime, endTime } : {}),
      category: isValidCategory(raw.category) ? raw.category : inferCategory(title),
      ...(raw.fixed === true ? { fixed: true } : {}),
      ...(raw.done === true ? { done: true } : {}),
    })
  }

  const rawHistory = Array.isArray(input.history) ? input.history.slice(-MAX_AI_HISTORY_MESSAGES) : []
  const history: AiHistoryMessage[] = []
  for (const raw of rawHistory) {
    if (!isRecord(raw)) continue
    if (raw.role !== 'user' && raw.role !== 'ai') continue
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, MAX_AI_MESSAGE_LENGTH) : ''
    if (!text) continue
    history.push({ role: raw.role, text })
  }

  return { message, baseDate: input.baseDate, today, events, history }
}

/**
 * Validates model output strictly against PRD rules and Phase 1 calendar normalization.
 * Advice and question intents never produce draft items, and invalid times become a safe follow-up question.
 */
export function validateAiPayload(
  raw: unknown,
  existingEvents: AiContextEvent[] = [],
  idFactory: (prefix: string) => string = uid,
): ValidatedAiReply {
  if (!isRecord(raw)) throw new CalendarError('AI 응답 형식을 읽지 못했어요.')
  if (!isValidIntent(raw.intent)) throw new CalendarError('AI 응답의 요청 유형을 확인하지 못했어요.')
  const reply = typeof raw.reply === 'string' ? raw.reply.trim().slice(0, 1500) : ''
  if (!reply) throw new CalendarError('AI 답변 내용이 비어 있어요.')

  // Advice and follow-up questions must never turn into schedule cards or auto-registered events.
  if (raw.intent !== 'draft') {
    return { intent: raw.intent, reply, items: [], warnings: [] }
  }

  const rawItems = Array.isArray(raw.items) ? raw.items : []
  if (rawItems.length === 0) {
    return { intent: 'question', reply, items: [], warnings: [] }
  }
  if (rawItems.length > MAX_AI_DRAFT_ITEMS) {
    return {
      intent: 'question',
      reply: `한 번에 정리할 일정이 너무 많아(${rawItems.length}개). ${MAX_AI_DRAFT_ITEMS}개 이하로 나눠서 알려줄래?`,
      items: [],
      warnings: [`일정 개수가 최대 ${MAX_AI_DRAFT_ITEMS}개를 초과했어요.`],
    }
  }

  const items: PlanItem[] = []
  try {
    for (const entry of rawItems) {
      if (!isRecord(entry)) throw new CalendarError('추출된 일정 형식이 올바르지 않아요.')
      const title = typeof entry.title === 'string' ? entry.title.trim().slice(0, 60) : ''
      if (!title) throw new CalendarError('일정 제목이 비어 있어서 다시 확인이 필요해.')
      if (!isDateKey(entry.date)) throw new CalendarError(`“${title}”의 날짜를 정확히 확인하지 못했어. 정확한 날짜를 알려줄래?`)
      const endDate =
        entry.endDate === undefined || entry.endDate === null || entry.endDate === ''
          ? entry.date
          : entry.endDate
      if (!isDateKey(endDate) || endDate < entry.date) {
        throw new CalendarError(`“${title}”의 종료 날짜를 확인해 줘.`)
      }

      const rawKind = entry.timeKind
      const hasStart = typeof entry.startTime === 'string' && entry.startTime.trim().length > 0
      const hasEnd = typeof entry.endTime === 'string' && entry.endTime.trim().length > 0
      const timeKind: TimeKind = isValidTimeKind(rawKind)
        ? rawKind
        : hasStart || hasEnd
          ? 'timed'
          : 'unscheduled'

      if (timeKind === 'timed' && (!hasStart || !hasEnd)) {
        throw new CalendarError(`“${title}”의 시작·종료 시간을 모두 알려줄래? 시간이 아직 없으면 시간 미정으로 넣어달라고 말해줘!`)
      }

      const category: CategoryId = isValidCategory(entry.category) ? entry.category : inferCategory(title)
      const details = typeof entry.details === 'string' ? entry.details.trim().slice(0, 200) : ''
      const itemId = idFactory('pi')

      const normalized = normalizeEvent({
        id: itemId,
        title,
        category,
        start: entry.date,
        end: endDate,
        timeKind,
        startTime: timeKind === 'timed' ? (entry.startTime as string).trim() : undefined,
        endTime: timeKind === 'timed' ? (entry.endTime as string).trim() : undefined,
        details: details || undefined,
      })

      items.push({
        id: itemId,
        date: normalized.start,
        endDate: normalized.end,
        title: normalized.title,
        details: normalized.details ?? '',
        category: normalized.category,
        timeKind: normalized.timeKind,
        ...(normalized.timeKind === 'timed'
          ? { startTime: normalized.startTime, endTime: normalized.endTime }
          : {}),
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '추출한 일정의 날짜나 시간을 다시 확인해 줘.'
    return {
      intent: 'question',
      reply: message,
      items: [],
      warnings: [message],
    }
  }

  const candidateEvents: CalEvent[] = items.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    start: item.date,
    end: item.endDate ?? item.date,
    timeKind: planItemTimeKind(item),
    startTime: item.startTime,
    endTime: item.endTime,
    details: item.details || undefined,
  }))
  const existingCalEvents: CalEvent[] = existingEvents.map((event, index) => ({
    id: `ctx_${index}`,
    title: event.title,
    category: event.category,
    start: event.start,
    end: event.end,
    timeKind: event.timeKind,
    startTime: event.startTime,
    endTime: event.endTime,
    fixed: event.fixed,
    done: event.done,
  }))

  const conflicts = findConflicts(candidateEvents, existingCalEvents)
  const warnings = conflicts.slice(0, 5).map(conflictLabel)

  return { intent: 'draft', reply, items, warnings }
}

export function buildDraftPlanCard(
  items: PlanItem[],
  reason: string,
  warnings: string[] = [],
  idFactory: (prefix: string) => string = uid,
): PlanCard {
  const note = warnings.length
    ? `\n주의: 기존 일정과 겹치는 항목이 있어 (${warnings.length}건). 등록할 때 시간 변경 또는 중복 허용을 고를 수 있어.`
    : ''
  return {
    id: idFactory('plan'),
    selectedId: 'draft',
    options: [
      {
        id: 'draft',
        label: '초안',
        name: items.length === 1 ? items[0].title : `일정 초안 ${items.length}개`,
        reason: `${reason}${note}`,
        items,
      },
    ],
  }
}
