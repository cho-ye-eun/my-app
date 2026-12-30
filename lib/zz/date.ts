import type { DateKey, TimeStr } from './types'

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): DateKey {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(0)
  date.setFullYear(y, m - 1, d)
  date.setHours(0, 0, 0, 0)
  return date
}

export function todayKey(): DateKey {
  return toKey(new Date())
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

export function makeKey(y: number, m: number, d: number): DateKey {
  return toKey(new Date(y, m, d))
}

export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86400000)
}

export function weekdayOf(key: DateKey) {
  return WEEKDAYS[fromKey(key).getDay()]
}

export function formatMonthDay(key: DateKey) {
  const d = fromKey(key)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function formatFull(key: DateKey) {
  const d = fromKey(key)
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`
}

/** 해당 월을 일요일 시작 주 단위로 채운 날짜 키 배열 */
export function monthMatrix(year: number, month: number): DateKey[][] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const last = new Date(year, month + 1, 0)
  const totalDays = first.getDay() + last.getDate()
  const weeks = Math.ceil(totalDays / 7)
  const rows: DateKey[][] = []
  for (let w = 0; w < weeks; w++) {
    const row: DateKey[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + w * 7 + i)
      row.push(toKey(d))
    }
    rows.push(row)
  }
  return rows
}

export function timeToMin(t: TimeStr): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function minToTime(min: number): TimeStr {
  const clamped = Math.max(0, Math.min(1440, min))
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
}
