import { minToTime, timeToMin } from './date'
import type { CalEvent, DateKey } from './types'
import { eventOnDate, timeKindOf } from './calendar'

export const isTimed = (e: CalEvent) => timeKindOf(e) === 'timed'

export function eventsOn(events: CalEvent[], key: DateKey) {
  return events.flatMap((event) => {
    const segment = eventOnDate(event, key)
    return segment ? [segment] : []
  })
}

export function sortEvents(list: CalEvent[]) {
  return [...list].sort((a, b) => {
    const at = isTimed(a) ? 1 : 0
    const bt = isTimed(b) ? 1 : 0
    if (at !== bt) return at - bt
    if (at) return (a.startTime as string).localeCompare(b.startTime as string)
    return a.start.localeCompare(b.start) || b.end.localeCompare(a.end)
  })
}

export function timeLabel(e: CalEvent) {
  return isTimed(e) ? `${e.startTime}~${e.endTime}` : timeKindOf(e) === 'unscheduled' ? '시간 미정' : '종일'
}

/** 기존 시간 일정 사이의 빈 시간대를 찾아 오전·오후·저녁으로 고르게 추천 */
export function suggestSlots(timed: CalEvent[], duration: number, from = 8 * 60, to = 23 * 60) {
  const busy = timed
    .filter((event) => timeKindOf(event) !== 'unscheduled')
    .map((e) => isTimed(e) ? [timeToMin(e.startTime as string), timeToMin(e.endTime as string)] as const : [0, 1440] as const)
    .sort((a, b) => a[0] - b[0])

  const free: [number, number][] = []
  for (let t = from; t + duration <= to; t += 30) {
    const s = t
    const e = t + duration
    const clash = busy.some(([bs, be]) => s < be + 10 && e > bs - 10)
    if (!clash) free.push([s, e])
  }

  const buckets: [number, number][] = [
    [0, 12 * 60],
    [12 * 60, 18 * 60],
    [18 * 60, 24 * 60],
  ]
  const picks: { start: string; end: string; label: string }[] = []
  const labels = ['오전', '오후', '저녁']
  buckets.forEach(([bs, be], i) => {
    const hit = free.find(([s]) => s >= bs && s < be)
    if (hit) picks.push({ start: minToTime(hit[0]), end: minToTime(hit[1]), label: labels[i] })
  })
  if (picks.length < 3) {
    for (const f of free) {
      if (picks.length >= 3) break
      const st = minToTime(f[0])
      if (!picks.some((p) => p.start === st)) picks.push({ start: st, end: minToTime(f[1]), label: '추천' })
    }
  }
  return picks.sort((a, b) => a.start.localeCompare(b.start))
}
