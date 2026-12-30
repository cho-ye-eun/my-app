import { addDays, diffDays, minToTime } from './date'
import type { CalEvent, DateKey, PlanItem, TimeKind } from './types'

export class CalendarError extends Error {
  constructor(message: string, public readonly conflicts: Conflict[] = []) {
    super(message)
    this.name = 'CalendarError'
  }
}

export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function parseTime(value: unknown): number {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(value)) {
    throw new CalendarError('올바른 시간을 입력해 주세요. (00:00~24:00)')
  }
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

/** Half up, including 23:55 -> 24:00; never use different start/end policies. */
export function roundTime(value: string): string {
  return minToTime(Math.round(parseTime(value) / 10) * 10)
}

export function timeKindOf(event: CalEvent): TimeKind {
  return event.timeKind ?? (event.startTime && event.endTime ? 'timed' : 'allDay')
}

function dayNumber(date: DateKey): number {
  if (!isDateKey(date)) throw new CalendarError('올바른 날짜를 입력해 주세요.')
  return new Date(`${date}T00:00:00.000Z`).getTime() / 86_400_000
}

export function eventBounds(event: CalEvent): [number, number] | null {
  const kind = timeKindOf(event)
  if (kind === 'unscheduled') return null
  const start = dayNumber(event.start) * 1440
  const end = dayNumber(event.end) * 1440
  return kind === 'allDay' ? [start, end + 1440] : [start + parseTime(event.startTime), end + parseTime(event.endTime)]
}

/** Used on new writes only. Existing saved times are not silently rounded in migration. */
export function normalizeEvent(event: CalEvent): CalEvent {
  if (!event.id || !event.title.trim()) throw new CalendarError('일정 제목을 입력해 주세요.')
  if (!event.timeKind && Boolean(event.startTime) !== Boolean(event.endTime)) {
    throw new CalendarError('시작 시간과 종료 시간을 모두 입력해 주세요.')
  }
  if (!isDateKey(event.start) || !isDateKey(event.end) || event.end < event.start) {
    throw new CalendarError('시작 날짜와 종료 날짜를 확인해 주세요.')
  }
  const kind = timeKindOf(event)
  if (!['timed', 'allDay', 'unscheduled'].includes(kind)) throw new CalendarError('시간 유형을 확인해 주세요.')
  const normalized: CalEvent = { ...event, title: event.title.trim(), timeKind: kind, fixed: event.fixed ?? false, done: event.done ?? false }
  if (kind !== 'timed') {
    normalized.startTime = undefined
    normalized.endTime = undefined
    return normalized
  }
  normalized.startTime = roundTime(event.startTime ?? '')
  normalized.endTime = roundTime(event.endTime ?? '')
  if (normalized.startTime === '24:00') {
    normalized.start = addDays(normalized.start, 1)
    normalized.startTime = '00:00'
    if (!isDateKey(normalized.start)) throw new CalendarError('지원 가능한 날짜 범위를 벗어났어요.')
  }
  const [start, end] = eventBounds(normalized)!
  if (end <= start) throw new CalendarError('반올림 후 종료 시각이 시작 시각보다 늦어야 해요. 시간을 수정해 주세요.')
  return normalized
}

export interface DaySegment extends CalEvent {
  sourceId: string
  segmentDate: DateKey
}

/** Derived display records keep the source identity and are never persisted as extra events. */
export function eventOnDate(event: CalEvent, date: DateKey): DaySegment | null {
  if (!isDateKey(date)) return null
  const kind = timeKindOf(event)
  if (kind !== 'timed') {
    return event.start <= date && date <= event.end ? { ...event, sourceId: event.id, segmentDate: date } : null
  }
  const [start, end] = eventBounds(event)!
  const dayStart = dayNumber(date) * 1440
  const clippedStart = Math.max(start, dayStart)
  const clippedEnd = Math.min(end, dayStart + 1440)
  if (clippedStart >= clippedEnd) return null
  return {
    ...event, sourceId: event.id, segmentDate: date,
    start: date, end: date,
    startTime: minToTime(clippedStart - dayStart), endTime: minToTime(clippedEnd - dayStart),
  }
}

export interface Conflict {
  eventId: string
  otherId: string
  title: string
  otherTitle: string
  start: number
  end: number
}

/** Half-open intervals permit touching endpoints. All-day occupies the day; unknown times do not imply occupancy. */
export function findConflicts(candidates: CalEvent[], existing: CalEvent[]): Conflict[] {
  const conflicts: Conflict[] = []
  const pairs: [CalEvent, CalEvent][] = []
  for (let i = 0; i < candidates.length; i++) {
    for (const other of existing) if (other.id !== candidates[i].id) pairs.push([candidates[i], other])
    for (let j = i + 1; j < candidates.length; j++) pairs.push([candidates[i], candidates[j]])
  }
  for (const [event, other] of pairs) {
    const a = eventBounds(event)
    const b = eventBounds(other)
    if (!a || !b) continue
    const start = Math.max(a[0], b[0])
    const end = Math.min(a[1], b[1])
    if (start < end) conflicts.push({ eventId: event.id, otherId: other.id, title: event.title, otherTitle: other.title, start, end })
  }
  return conflicts
}

export interface WriteOptions { allowOverlap?: boolean }

export function validateConflicts(candidates: CalEvent[], existing: CalEvent[], options: WriteOptions = {}) {
  const conflicts = findConflicts(candidates, existing)
  if (conflicts.length && !options.allowOverlap) {
    const first = conflicts[0]
    throw new CalendarError(`“${first.title}”과 “${first.otherTitle}”의 시간이 겹쳐요. 시간을 변경하거나 중복 허용을 확인해 주세요.`, conflicts)
  }
  return conflicts
}

export function planItemTimeKind(item: PlanItem): TimeKind {
  return item.timeKind ?? (item.startTime && item.endTime ? 'timed' : 'unscheduled')
}

export function normalizePlanItem(item: PlanItem): PlanItem {
  const kind = planItemTimeKind(item)
  const normalized = normalizeEvent({
    ...item,
    start: item.date,
    end: item.endDate ?? item.date,
    timeKind: kind,
    startTime: kind === 'timed' ? item.startTime : undefined,
    endTime: kind === 'timed' ? item.endTime : undefined,
  })
  return {
    ...item,
    title: normalized.title,
    date: normalized.start,
    endDate: normalized.end,
    timeKind: normalized.timeKind,
    startTime: normalized.timeKind === 'timed' ? normalized.startTime : undefined,
    endTime: normalized.timeKind === 'timed' ? normalized.endTime : undefined,
  }
}

export function moveEvent(event: CalEvent, date: DateKey): CalEvent {
  return { ...event, start: date, end: addDays(date, diffDays(event.start, event.end)) }
}
