import { normalizeEvent, planItemTimeKind, timeKindOf, type Conflict } from './calendar'
import { addDays } from './date'
import { toKey } from './date'
import type { CalEvent, CategoryId, ChatSession, PlanItem, TimeKind } from './types'

export interface EventFields {
  title: string
  category: CategoryId
  timeKind: TimeKind
  start: string
  end: string
  startTime: string
  endTime: string
  details: string
  fixed: boolean
  done: boolean
}

export function editableEvent(base: Partial<CalEvent>): EventFields {
  const kind = base.timeKind ?? (base.startTime && base.endTime ? 'timed' : 'allDay')
  const midnight = kind === 'timed' && base.endTime === '24:00'
  return {
    title: base.title ?? '', category: base.category ?? 'personal', timeKind: kind,
    start: base.start ?? '', end: midnight && base.end ? addDays(base.end, 1) : base.end ?? base.start ?? '',
    startTime: base.startTime ?? '09:00', endTime: midnight ? '00:00' : base.endTime ?? '10:00',
    details: base.details ?? '', fixed: base.fixed ?? false, done: base.done ?? false,
  }
}

export function eventFormPayload(fields: EventFields, original?: CalEvent): Omit<CalEvent, 'id'> {
  const normalized = normalizeEvent({
    id: original?.id ?? 'draft', title: fields.title, category: fields.category,
    start: fields.start, end: fields.end, timeKind: fields.timeKind,
    startTime: fields.timeKind === 'timed' ? fields.startTime : undefined,
    endTime: fields.timeKind === 'timed' ? fields.endTime : undefined,
    details: fields.details.trim() || undefined, fixed: fields.fixed, done: fields.done,
    taskId: original?.taskId, planKey: original?.planKey,
  })
  const { id: _id, ...payload } = normalized
  return payload
}

export function eventWhen(event: CalEvent): string {
  const kind = timeKindOf(event)
  if (kind !== 'timed') {
    const range = event.start === event.end ? event.start : `${event.start} ~ ${event.end}`
    return `${range} · ${kind === 'unscheduled' ? '시간 미정' : '종일'}`
  }
  return event.start === event.end
    ? `${event.start} ${event.startTime}~${event.endTime}`
    : `${event.start} ${event.startTime} ~ ${event.end} ${event.endTime}`
}

function minuteLabel(minute: number) {
  return new Date(minute * 60_000).toISOString().slice(0, 16).replace('T', ' ')
}
export function conflictLabel(conflict: Conflict): string {
  return `“${conflict.title}” ↔ “${conflict.otherTitle}” · ${minuteLabel(conflict.start)} ~ ${minuteLabel(conflict.end)}`
}

export function editablePlanItem(item: PlanItem): PlanItem {
  const kind = planItemTimeKind(item)
  if (kind !== 'timed') {
    return {
      ...item,
      timeKind: kind,
      endDate: item.endDate ?? item.date,
      startTime: undefined,
      endTime: undefined,
    }
  }
  const fields = editableEvent({ ...item, start: item.date, end: item.endDate ?? item.date, timeKind: 'timed' })
  return { ...item, timeKind: 'timed', date: fields.start, endDate: fields.end, startTime: fields.startTime, endTime: fields.endTime }
}

export function planItemTimeLabel(item: PlanItem): string {
  const kind = planItemTimeKind(item)
  if (kind === 'unscheduled') return '시간 미정'
  if (kind === 'allDay') return '종일'
  return `${item.startTime}~${item.endTime}`
}

export function sessionRecordedDate(session: ChatSession): string {
  const timestamp = session.messages[0]?.createdAt
  return timestamp === undefined ? session.date : toKey(new Date(timestamp))
}
