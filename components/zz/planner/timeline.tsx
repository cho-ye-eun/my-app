'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pin } from 'lucide-react'
import { timeKindOf } from '@/lib/zz/calendar'
import { cn } from '@/lib/utils'
import { CATEGORIES } from '@/lib/zz/categories'
import { minToTime, timeToMin, todayKey } from '@/lib/zz/date'
import { eventsOn, isTimed } from '@/lib/zz/selectors'
import { useAppData } from '@/lib/zz/store'
import type { CalEvent } from '@/lib/zz/types'
import { useUi } from '../ui-context'

/** 10분 블록 1칸의 높이(px). 1시간 = 6블록, 하루 = 144블록 */
const BLOCK = 16
const PX_PER_MIN = BLOCK / 10
const HOURS = Array.from({ length: 24 }, (_, i) => i)

interface Placed {
  event: CalEvent
  top: number
  height: number
  col: number
  cols: number
}

function layout(timed: CalEvent[]): Placed[] {
  const sorted = [...timed].sort((a, b) => (a.startTime as string).localeCompare(b.startTime as string))
  const out: Placed[] = []
  let cluster: Placed[] = []
  let clusterEnd = -1
  const colEnds: number[] = []

  const flush = () => {
    const cols = Math.max(1, ...cluster.map((p) => p.col + 1))
    cluster.forEach((p) => (p.cols = cols))
    out.push(...cluster)
    cluster = []
    colEnds.length = 0
  }

  for (const e of sorted) {
    const s = timeToMin(e.startTime as string)
    const en = timeToMin(e.endTime as string)
    if (s >= clusterEnd && cluster.length) flush()
    let col = colEnds.findIndex((end) => end <= s)
    if (col === -1) {
      col = colEnds.length
      colEnds.push(en)
    } else colEnds[col] = en
    clusterEnd = Math.max(clusterEnd, en)
    cluster.push({ event: e, top: s * PX_PER_MIN, height: Math.max((en - s) * PX_PER_MIN, BLOCK), col, cols: 1 })
  }
  if (cluster.length) flush()
  return out
}

function nowMinutes() {
  const n = new Date()
  return n.getHours() * 60 + n.getMinutes()
}

export function Timeline() {
  const { selectedDate, openEvent, openNewEvent } = useUi()
  const { events, tasks } = useAppData()
  const scrollRef = useRef<HTMLDivElement>(null)
  const isToday = selectedDate === todayKey()
  const [now, setNow] = useState(nowMinutes)

  const dayEvents = eventsOn(events, selectedDate)
  const allDay = dayEvents.filter((e) => timeKindOf(e) === 'allDay')
  const unscheduled = dayEvents.filter((e) => timeKindOf(e) === 'unscheduled')
  const timed = useMemo(() => dayEvents.filter(isTimed), [dayEvents])
  const placed = useMemo(() => layout(timed), [timed])
  const doneTask = new Set(tasks.filter((t) => t.done).map((t) => t.id))

  useEffect(() => {
    if (!isToday) return
    const t = setInterval(() => setNow(nowMinutes()), 60_000)
    return () => clearInterval(t)
  }, [isToday])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const first = timed.map((e) => timeToMin(e.startTime as string)).sort((a, b) => a - b)[0]
    const target = isToday ? nowMinutes() - 60 : (first ?? 8 * 60) - 30
    el.scrollTop = Math.max(0, target * PX_PER_MIN)
    // 날짜가 바뀔 때(컴포넌트 key 변경) 한 번만 위치를 맞춘다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section aria-labelledby="timeline-title" className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h2 id="timeline-title" className="text-sm font-semibold">
          하루 타임라인
        </h2>
        <p className="text-xs text-muted-foreground">빈 칸을 누르면 일정 추가 · 10분 단위</p>
      </div>

      {[{ label: '종일 일정', items: allDay }, { label: '시간 미정 약속', items: unscheduled }].map(({ label, items }) => items.length > 0 && (
        <ul key={label} className="flex flex-wrap gap-1.5 border-b px-4 py-2.5" aria-label={label}>
          <li className="mr-1 self-center text-xs text-muted-foreground">{label}</li>
          {items.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => openEvent(e)} className={cn('flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium', CATEGORIES[e.category].chip, e.done && 'line-through opacity-60')}>
                {e.fixed && <Pin className="size-3" aria-label="고정" />}
                {e.title}
              </button>
            </li>
          ))}
        </ul>
      ))}

      <div ref={scrollRef} className="h-[70dvh] overflow-y-auto overscroll-contain lg:h-[calc(100dvh-13rem)]">
        <div className="relative flex" style={{ height: 24 * 6 * BLOCK + BLOCK }}>
          <div className="w-14 shrink-0 select-none" aria-hidden>
            {HOURS.map((h) => (
              <div key={h} className="relative text-right" style={{ height: 6 * BLOCK }}>
                <span className="absolute -top-2 right-2 text-[11px] text-muted-foreground tabular-nums">{String(h).padStart(2, '0')}:00</span>
              </div>
            ))}
            <div className="relative">
              <span className="absolute -top-2 right-2 text-[11px] text-muted-foreground tabular-nums">24:00</span>
            </div>
          </div>

          <div className="relative mr-3 flex-1">
            <div className="absolute inset-x-0 top-0 flex flex-col">
              {Array.from({ length: 144 }, (_, i) => {
                const min = i * 10
                return (
                  <button
                    key={i}
                    type="button"
                    tabIndex={-1}
                    onClick={() =>
                      openNewEvent({
                        start: selectedDate,
                        end: selectedDate,
                        startTime: minToTime(min),
                        endTime: minToTime(Math.min(min + 60, 24 * 60)),
                      })
                    }
                    aria-label={`${minToTime(min)} 일정 추가`}
                    className={cn(
                      'w-full shrink-0 border-t hover:bg-accent/80',
                      i % 6 === 0 ? 'border-border' : 'border-border/40 border-dashed',
                    )}
                    style={{ height: BLOCK }}
                  />
                )
              })}
              <div className="border-t" />
            </div>

            {placed.map(({ event, top, height, col, cols }) => {
              const cat = CATEGORIES[event.category]
              const done = event.taskId ? doneTask.has(event.taskId) : Boolean(event.done)
              const compact = height < 3 * BLOCK
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => openEvent(event)}
                  className={cn(
                    'absolute flex flex-col overflow-hidden rounded-md border px-2.5 text-left transition-shadow hover:shadow-sm focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-ring',
                    cat.block,
                    compact ? 'flex-row items-center gap-2 py-0' : 'gap-0.5 py-1.5',
                    done && 'opacity-60',
                  )}
                  style={{
                    top: top + 1,
                    height: height - 2,
                    left: `calc(${(col / cols) * 100}% + 2px)`,
                    width: `calc(${100 / cols}% - 4px)`,
                  }}
                >
                  <span className={cn('flex min-w-0 items-center gap-1 text-sm font-semibold', done && 'line-through')}>
                    {done && <Check className="size-3.5 shrink-0" aria-label="완료" />}
                    {event.fixed && <Pin className="size-3 shrink-0" aria-label="고정" />}
                    <span className="truncate">{event.title}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums opacity-80">
                    {event.startTime}~{event.endTime}
                  </span>
                  {!compact && event.details && height >= 5 * BLOCK && (
                    <span className="line-clamp-2 text-xs leading-relaxed opacity-80">{event.details}</span>
                  )}
                </button>
              )
            })}

            {isToday && (
              <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: now * PX_PER_MIN }} aria-hidden>
                <span className="-ml-1 size-2 rounded-full bg-destructive" />
                <span className="h-px flex-1 bg-destructive" />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
