import { CalendarError, findConflicts, isDateKey, normalizeEvent, planItemTimeKind, timeKindOf } from './calendar'
import { CATEGORIES, inferCategory } from './categories'
import { addDays, uid } from './date'
import { conflictLabel } from './presentation'
import type {
  AiIntent,
  CalEvent,
  CategoryId,
  ChatMessage,
  DateKey,
  PlanCard,
  PlanContinuation,
  PlanItem,
  PlanOption,
  TimeKind,
  TimeStr,
} from './types'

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
export const MAX_AI_CONTEXT_EVENTS = 80
export const MAX_AI_DRAFT_ITEMS = 50
export const MAX_AI_PLAN_OPTIONS = 2
export const AI_CONTEXT_DAYS_BEFORE = 7
export const AI_CONTEXT_DAYS_AFTER = 60

const VALID_INTENTS: readonly AiIntent[] = ['advice', 'question', 'draft', 'plan', 'reschedule']
const VALID_TIME_KINDS: readonly TimeKind[] = ['timed', 'allDay', 'unscheduled']
const VALID_CATEGORIES = Object.keys(CATEGORIES) as CategoryId[]

export interface AiContextEvent {
  id?: string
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

export interface AiActivePlanSummary {
  name: string
  items: Array<{
    title: string
    date: DateKey
    endDate?: DateKey
    timeKind: TimeKind
    startTime?: TimeStr
    endTime?: TimeStr
    category: CategoryId
    details?: string
    sourceEventId?: string
  }>
}

export interface AiChatRequest {
  message: string
  baseDate: DateKey
  today: DateKey
  events: AiContextEvent[]
  history: AiHistoryMessage[]
  activePlan?: AiActivePlanSummary
}

export interface ValidatedPlanOption {
  id: string
  label: string
  name: string
  reason: string
  items: PlanItem[]
  warnings: string[]
}

export interface ValidatedAiReply {
  intent: AiIntent
  reply: string
  items: PlanItem[]
  options: ValidatedPlanOption[]
  warnings: string[]
  continuation?: PlanContinuation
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
 * Selects only events within the context window around baseDate, recent chat text,
 * and the latest unregistered plan summary so unrelated history is not sent externally.
 */
export function buildAiContext(input: {
  baseDate: DateKey
  today: DateKey
  message: string
  events: CalEvent[]
  messages: ChatMessage[]
  activePlan?: PlanOption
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
        id: event.id,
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

  const activePlan: AiActivePlanSummary | undefined = input.activePlan
    ? {
        name: input.activePlan.name.slice(0, 60),
        items: input.activePlan.items.slice(0, MAX_AI_DRAFT_ITEMS).map((item) => {
          const kind = planItemTimeKind(item)
          return {
            title: item.title.slice(0, 60),
            date: item.date,
            ...(item.endDate && item.endDate !== item.date ? { endDate: item.endDate } : {}),
            timeKind: kind,
            ...(kind === 'timed' && item.startTime && item.endTime
              ? { startTime: item.startTime, endTime: item.endTime }
              : {}),
            category: item.category,
            ...(item.details ? { details: item.details.slice(0, 120) } : {}),
            ...(item.sourceEventId ? { sourceEventId: item.sourceEventId } : {}),
          }
        }),
      }
    : undefined

  return {
    message: input.message.trim(),
    baseDate: input.baseDate,
    today: input.today,
    events: relevantEvents,
    history,
    ...(activePlan ? { activePlan } : {}),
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
      ...(typeof raw.id === 'string' && raw.id.trim() ? { id: raw.id.trim().slice(0, 80) } : {}),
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

  let activePlan: AiActivePlanSummary | undefined
  if (isRecord(input.activePlan) && Array.isArray(input.activePlan.items)) {
    const name = typeof input.activePlan.name === 'string' ? input.activePlan.name.trim().slice(0, 60) : '이전 계획'
    const items: AiActivePlanSummary['items'] = []
    for (const raw of input.activePlan.items.slice(0, MAX_AI_DRAFT_ITEMS)) {
      if (!isRecord(raw)) continue
      const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : ''
      if (!title || !isDateKey(raw.date)) continue
      const timeKind: TimeKind = isValidTimeKind(raw.timeKind) ? raw.timeKind : 'unscheduled'
      const startTime = timeKind === 'timed' && typeof raw.startTime === 'string' ? raw.startTime : undefined
      const endTime = timeKind === 'timed' && typeof raw.endTime === 'string' ? raw.endTime : undefined
      if (timeKind === 'timed' && (!startTime || !endTime)) continue
      items.push({
        title,
        date: raw.date,
        ...(isDateKey(raw.endDate) && raw.endDate >= raw.date ? { endDate: raw.endDate } : {}),
        timeKind,
        ...(timeKind === 'timed' ? { startTime, endTime } : {}),
        category: isValidCategory(raw.category) ? raw.category : inferCategory(title),
        ...(typeof raw.details === 'string' && raw.details.trim() ? { details: raw.details.trim().slice(0, 120) } : {}),
        ...(typeof raw.sourceEventId === 'string' && raw.sourceEventId.trim() ? { sourceEventId: raw.sourceEventId.trim().slice(0, 80) } : {}),
      })
    }
    if (items.length > 0) activePlan = { name, items }
  }

  return {
    message,
    baseDate: input.baseDate,
    today,
    events,
    history,
    ...(activePlan ? { activePlan } : {}),
  }
}

function validateItems(
  rawItems: unknown[],
  intent: AiIntent,
  existingEvents: AiContextEvent[],
  idFactory: (prefix: string) => string,
): { items: PlanItem[]; warnings: string[] } {
  if (rawItems.length === 0) throw new CalendarError('추천할 일정 항목이 비어 있어. 조건을 조금 더 알려줄래?')
  if (rawItems.length > MAX_AI_DRAFT_ITEMS) {
    throw new CalendarError(`한 번에 정리할 일정이 너무 많아(${rawItems.length}개). 기간을 나눠서 생성해 줄게!`)
  }

  const eventById = new Map(existingEvents.filter((e) => e.id).map((e) => [e.id!, e]))
  const seenSourceIds = new Set<string>()
  const items: PlanItem[] = []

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

    const rawSourceId = typeof entry.sourceEventId === 'string' ? entry.sourceEventId.trim() : ''
    if (intent === 'reschedule' && rawSourceId) {
      const target = eventById.get(rawSourceId)
      if (!target) throw new CalendarError(`재배치 대상 일정(“${title}”)을 기존 일정에서 찾지 못했어. 다시 확인해 줘.`)
      if (target.fixed) throw new CalendarError(`고정 일정(“${target.title}”)은 재배치할 수 없어. 다른 일정만 옮길까?`)
      if (target.done) throw new CalendarError(`완료된 일정(“${target.title}”)은 재배치 대상에서 제외해야 해.`)
      if (seenSourceIds.has(rawSourceId)) throw new CalendarError(`같은 일정(“${target.title}”)이 중복으로 재배치됐어.`)
      seenSourceIds.add(rawSourceId)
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
      ...(intent === 'reschedule' && rawSourceId ? { sourceEventId: rawSourceId } : {}),
    })
  }

  const movedIds = new Set(items.map((item) => item.sourceEventId).filter((id): id is string => Boolean(id)))
  const candidateEvents: CalEvent[] = items.map((item) => ({
    id: item.sourceEventId ?? item.id,
    title: item.title,
    category: item.category,
    start: item.date,
    end: item.endDate ?? item.date,
    timeKind: planItemTimeKind(item),
    startTime: item.startTime,
    endTime: item.endTime,
    details: item.details || undefined,
  }))
  const existingCalEvents: CalEvent[] = existingEvents
    .filter((event) => !event.id || !movedIds.has(event.id))
    .map((event, index) => ({
      id: event.id ?? `ctx_${index}`,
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
  return { items, warnings }
}

function validateContinuation(raw: unknown): PlanContinuation | undefined {
  if (!isRecord(raw)) return undefined
  if (!isDateKey(raw.nextStartDate) || !isDateKey(raw.endDate)) return undefined
  if (raw.endDate < raw.nextStartDate) return undefined
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 80) : `${raw.nextStartDate}부터 이어서 생성`
  return { nextStartDate: raw.nextStartDate, endDate: raw.endDate, label }
}

/**
 * Validates model output strictly against PRD rules and Phase 1 calendar normalization.
 * Advice and question intents never produce cards; invalid times or forbidden reschedule targets become safe follow-up questions.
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

  if (raw.intent === 'advice' || raw.intent === 'question') {
    return { intent: raw.intent, reply, items: [], options: [], warnings: [] }
  }

  const continuation = validateContinuation(raw.continuation)

  try {
    if (raw.intent === 'plan' && Array.isArray(raw.options) && raw.options.length > 0) {
      const options: ValidatedPlanOption[] = []
      for (const [index, rawOpt] of raw.options.slice(0, MAX_AI_PLAN_OPTIONS).entries()) {
        if (!isRecord(rawOpt)) throw new CalendarError('추천 계획 형식이 올바르지 않아요.')
        const rawItems = Array.isArray(rawOpt.items) ? rawOpt.items : []
        const { items, warnings } = validateItems(rawItems, 'plan', existingEvents, idFactory)
        const fallbackLabel = index === 0 ? 'A안' : 'B안'
        options.push({
          id: index === 0 ? 'A' : 'B',
          label: typeof rawOpt.label === 'string' && rawOpt.label.trim() ? rawOpt.label.trim().slice(0, 20) : fallbackLabel,
          name: typeof rawOpt.name === 'string' && rawOpt.name.trim() ? rawOpt.name.trim().slice(0, 40) : `추천 계획 ${fallbackLabel}`,
          reason: typeof rawOpt.reason === 'string' && rawOpt.reason.trim() ? rawOpt.reason.trim().slice(0, 400) : reply,
          items,
          warnings,
        })
      }
      return {
        intent: 'plan',
        reply,
        items: options[0]?.items ?? [],
        options,
        warnings: options[0]?.warnings ?? [],
        ...(continuation ? { continuation } : {}),
      }
    }

    const rawItems = Array.isArray(raw.items) ? raw.items : []
    if (rawItems.length === 0) {
      return { intent: 'question', reply, items: [], options: [], warnings: [] }
    }
    const { items, warnings } = validateItems(rawItems, raw.intent, existingEvents, idFactory)
    return {
      intent: raw.intent,
      reply,
      items,
      options: [],
      warnings,
      ...(continuation ? { continuation } : {}),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '추출한 일정의 날짜나 시간을 다시 확인해 줘.'
    return {
      intent: 'question',
      reply: message,
      items: [],
      options: [],
      warnings: [message],
    }
  }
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

export function buildPlanCardFromAi(
  validated: ValidatedAiReply,
  idFactory: (prefix: string) => string = uid,
): PlanCard | undefined {
  if (validated.intent === 'draft' && validated.items.length > 0) {
    return buildDraftPlanCard(validated.items, validated.reply, validated.warnings, idFactory)
  }
  if (validated.intent === 'plan' && validated.options.length > 0) {
    return {
      id: idFactory('plan'),
      selectedId: validated.options[0].id,
      options: validated.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        name: opt.name,
        reason: opt.warnings.length
          ? `${opt.reason}\n주의: 기존 일정과 겹치는 항목이 있어 (${opt.warnings.length}건). 등록할 때 시간 변경 또는 중복 허용을 고를 수 있어.`
          : opt.reason,
        items: opt.items,
      })),
      ...(validated.continuation ? { continuation: validated.continuation } : {}),
    }
  }
  if (validated.items.length > 0 && (validated.intent === 'plan' || validated.intent === 'reschedule')) {
    const isReschedule = validated.intent === 'reschedule'
    const note = validated.warnings.length
      ? `\n주의: 기존 일정과 겹치는 항목이 있어 (${validated.warnings.length}건). 확정할 때 시간 변경 또는 중복 허용을 고를 수 있어.`
      : ''
    return {
      id: idFactory('plan'),
      selectedId: isReschedule ? 'reschedule' : 'A',
      options: [
        {
          id: isReschedule ? 'reschedule' : 'A',
          label: isReschedule ? '재배치안' : 'A안',
          name: isReschedule ? `미완료 일정 재배치 (${validated.items.length}개)` : `추천 계획 (${validated.items.length}개)`,
          reason: `${validated.reply}${note}`,
          items: validated.items,
        },
      ],
      ...(validated.continuation ? { continuation: validated.continuation } : {}),
    }
  }
  return undefined
}
