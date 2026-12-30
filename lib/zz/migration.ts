import { eventBounds, isDateKey, parseTime, planItemTimeKind, timeKindOf } from './calendar'
import type { AppData, CalEvent, PlanItem } from './types'

export const DATA_VERSION = 2

export class DataFormatError extends Error {
  constructor(path: string) {
    super(`저장 기록의 형식을 확인할 수 없어요: ${path}. 원본을 보존했으니 내보내기 후 복구해 주세요.`)
    this.name = 'DataFormatError'
  }
}

function check(condition: unknown, path: string): asserts condition {
  if (!condition) throw new DataFormatError(path)
}
function record(value: unknown, path: string): Record<string, unknown> {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), path)
  return value as Record<string, unknown>
}
function text(value: unknown, path: string, nonempty = false) {
  check(typeof value === 'string' && (!nonempty || Boolean(value.trim())), path)
}
function date(value: unknown, path: string) { check(isDateKey(value), path) }
function list(value: unknown, path: string): Record<string, unknown>[] {
  check(Array.isArray(value), path)
  const items = value.map((item, i) => record(item, `${path}[${i}]`))
  const ids = new Set<string>()
  items.forEach((item) => {
    text(item.id, `${path}.id`, true)
    check(!ids.has(item.id as string), `${path}.duplicate-id`)
    ids.add(item.id as string)
  })
  return items
}
function category(value: unknown, path: string) {
  check(['study', 'work', 'job', 'personal', 'health', 'exam'].includes(value as string), path)
}
function optionalText(value: unknown, path: string) { if (value !== undefined) text(value, path) }
function boolean(value: unknown, path: string) { check(typeof value === 'boolean', path) }

/** Validate the whole graph before returning anything. Never discard malformed records. */
export function migrateAppData(value: unknown): AppData {
  const input = record(value, 'data')
  check(input.version === 1 || input.version === DATA_VERSION, 'version')
  check(['navy', 'mint', 'charcoal'].includes(input.theme as string), 'theme')
  const tasks = list(input.tasks, 'tasks')
  tasks.forEach((task) => {
    date(task.date, 'task.date'); text(task.title, 'task.title', true); boolean(task.done, 'task.done')
  })
  const events = list(input.events, 'events').map((event) => {
    text(event.title, 'event.title', true); category(event.category, 'event.category')
    date(event.start, 'event.start'); date(event.end, 'event.end')
    check((event.end as string) >= (event.start as string), 'event.date-range')
    for (const field of ['details', 'taskId', 'planKey', 'startTime', 'endTime']) optionalText(event[field], `event.${field}`)
    if (event.fixed !== undefined) boolean(event.fixed, 'event.fixed')
    if (event.done !== undefined) boolean(event.done, 'event.done')
    const kind = timeKindOf(event as unknown as CalEvent)
    check(['timed', 'allDay', 'unscheduled'].includes(kind), 'event.timeKind')
    if (kind === 'timed') {
      try {
        const [start, end] = eventBounds(event as unknown as CalEvent)!
        check(end > start, 'event.time-range')
      } catch { throw new DataFormatError('event.time-range') }
    } else {
      check(event.startTime === undefined && event.endTime === undefined, 'event.timeKind/time')
    }
    const linked = tasks.find((task) => task.id === event.taskId)
    return { ...event, timeKind: kind, fixed: event.fixed ?? false, done: linked?.done ?? event.done ?? false }
  })
  list(input.preps, 'preps').forEach((prep) => {
    date(prep.date, 'prep.date'); text(prep.text, 'prep.text'); boolean(prep.done, 'prep.done')
    check(['user', 'weather', 'map'].includes(prep.source as string), 'prep.source')
  })
  const memos = record(input.memos, 'memos')
  Object.entries(memos).forEach(([key, memo]) => { date(key, 'memo.date'); text(memo, 'memo.text') })
  const sessions = list(input.sessions, 'sessions')
  sessions.forEach((session) => {
    date(session.date, 'session.date'); text(session.title, 'session.title')
    check(Number.isInteger(session.step) && (session.step as number) >= 0, 'session.step')
    list(session.messages, 'messages').forEach((message) => {
      check(message.role === 'user' || message.role === 'ai', 'message.role')
      text(message.text, 'message.text')
      check(typeof message.createdAt === 'number' && Number.isFinite(message.createdAt), 'message.createdAt')
      if (message.source !== undefined) check(message.source === 'live' || message.source === 'demo', 'message.source')
      if (message.intent !== undefined) check(['advice', 'question', 'draft', 'plan', 'reschedule'].includes(message.intent as string), 'message.intent')
      if (!message.plan) return
      const plan = record(message.plan, 'plan')
      text(plan.id, 'plan.id', true)
      if (plan.continuation !== undefined) {
        const cont = record(plan.continuation, 'plan.continuation')
        date(cont.nextStartDate, 'plan.continuation.nextStartDate')
        date(cont.endDate, 'plan.continuation.endDate')
        check((cont.endDate as string) >= (cont.nextStartDate as string), 'plan.continuation.range')
        text(cont.label, 'plan.continuation.label', true)
      }
      const options = list(plan.options, 'options')
      check(options.length > 0, 'plan.options')
      text(plan.selectedId, 'plan.selectedId')
      check(options.some((option) => option.id === plan.selectedId), 'plan.selectedId')
      if (plan.registeredOptionId !== undefined) check(options.some((option) => option.id === plan.registeredOptionId), 'plan.registeredOptionId')
      options.forEach((option) => {
        for (const field of ['label', 'name', 'reason']) text(option[field], `option.${field}`)
        list(option.items, 'plan.items').forEach((item) => {
          const typed = item as unknown as PlanItem
          date(item.date, 'item.date'); text(item.title, 'item.title'); text(item.details, 'item.details'); category(item.category, 'item.category')
          optionalText(item.sourceEventId, 'item.sourceEventId')
          if (item.endDate !== undefined) {
            date(item.endDate, 'item.endDate')
            check((item.endDate as string) >= (item.date as string), 'item.date-range')
          }
          if (item.timeKind !== undefined) check(['timed', 'allDay', 'unscheduled'].includes(item.timeKind as string), 'item.timeKind')
          const itemKind = item.timeKind === undefined ? 'timed' : planItemTimeKind(typed)
          if (itemKind === 'timed') {
            try {
              parseTime(item.startTime); parseTime(item.endTime)
              const [start, end] = eventBounds({ ...typed, start: typed.date, end: typed.endDate ?? typed.date, timeKind: 'timed' })!
              check(end > start, 'item.time-range')
            } catch { throw new DataFormatError('item.time-range') }
          } else {
            check(item.startTime === undefined && item.endTime === undefined, 'item.timeKind/time')
          }
        })
      })
    })
  })
  text(input.activeSessionId, 'activeSessionId')
  check(sessions.length === 0 ? input.activeSessionId === '' : sessions.some((session) => session.id === input.activeSessionId), 'activeSessionId')
  return { ...structuredClone(input), version: DATA_VERSION, events: structuredClone(events) } as unknown as AppData
}
