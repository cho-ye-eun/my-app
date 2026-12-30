'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LIST } from '@/lib/zz/categories'
import { formatMonthDay, fromKey, monthMatrix, todayKey, weekdayOf, WEEKDAYS } from '@/lib/zz/date'
import { eventsOn, isTimed, sortEvents } from '@/lib/zz/selectors'
import { useAppData } from '@/lib/zz/store'
import type { CalEvent, DateKey } from '@/lib/zz/types'
import { useUi } from '../ui-context'

const MAX_LANES = 3
const MAX_ROWS = 4

interface Bar {
  event: CalEvent
  lane: number
  from: number
  to: number
  startsHere: boolean
  endsHere: boolean
}

function layoutWeek(week: DateKey[], events: CalEvent[]) {
  const ws = week[0]
  const we = week[6]
  const spans = events
    .filter((e) => !isTimed(e) && e.start <= we && e.end >= ws)
    .sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
  const laneEnds: number[] = []
  const bars: Bar[] = spans.map((event) => {
    const from = event.start < ws ? 0 : week.indexOf(event.start)
    const to = event.end > we ? 6 : week.indexOf(event.end)
    let lane = laneEnds.findIndex((end) => end < from)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(to)
    } else laneEnds[lane] = to
    return { event, lane, from, to, startsHere: event.start >= ws, endsHere: event.end <= we }
  })
  return { bars, laneCount: laneEnds.length }
}

export function MonthView() {
  const { selectedDate, openDay, openNewEvent } = useUi()
  const { events } = useAppData()
  const sel = fromKey(selectedDate)
  const [cursor, setCursor] = useState({ y: sel.getFullYear(), m: sel.getMonth() })
  const today = todayKey()

  const weeks = useMemo(() => monthMatrix(cursor.y, cursor.m), [cursor])
  const moveMonth = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
  }
  const goToday = () => {
    const d = new Date()
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
  }

  const monthAgenda = useMemo(() => {
    const days = weeks.flat().filter((k) => fromKey(k).getMonth() === cursor.m)
    return days
      .map((k) => ({ key: k, list: sortEvents(eventsOn(events, k)) }))
      .filter((d) => d.list.length > 0)
  }, [weeks, events, cursor.m])

  return (
    <section aria-labelledby="month-title" className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 px-3 py-4 md:h-[calc(100dvh-3.5rem)] md:px-6 md:py-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="month-title" className="text-2xl font-bold tracking-tight tabular-nums md:text-3xl">
          {cursor.y}년 {cursor.m + 1}월
        </h1>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => moveMonth(-1)} aria-label="이전 달">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" onClick={() => moveMonth(1)} aria-label="다음 달">
            <ChevronRight />
          </Button>
          <Button variant="outline" onClick={goToday} className="ml-1">
            오늘
          </Button>
        </div>
        <ul className="hidden items-center gap-3 lg:ml-4 lg:flex" aria-label="카테고리 색상">
          {CATEGORY_LIST.map((c) => (
            <li key={c.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn('size-2.5 rounded-full', c.dot)} aria-hidden />
              {c.label}
            </li>
          ))}
        </ul>
        <Button className="ml-auto" onClick={() => openNewEvent({ start: selectedDate, end: selectedDate })}>
          <Plus aria-hidden /> 일정 추가
        </Button>
      </div>

      <div className="flex min-h-[28rem] flex-1 flex-col overflow-hidden rounded-xl border bg-surface md:min-h-0">
        <div className="grid grid-cols-7 border-b bg-muted/60">
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className={cn(
                'py-2 text-center text-xs font-medium text-muted-foreground',
                i === 0 && 'text-destructive/80',
              )}
            >
              {w}
            </div>
          ))}
        </div>
        <div className="flex flex-1 flex-col">
          {weeks.map((week) => (
            <WeekRow
              key={week[0]}
              week={week}
              month={cursor.m}
              events={events}
              today={today}
              selected={selectedDate}
              onOpen={openDay}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 md:hidden">
        <h2 className="text-sm font-semibold">이번 달 일정</h2>
        {monthAgenda.length === 0 && <p className="text-sm text-muted-foreground">등록된 일정이 없어요.</p>}
        <ul className="flex flex-col gap-2">
          {monthAgenda.map((d) => (
            <li key={d.key}>
              <button
                type="button"
                onClick={() => openDay(d.key)}
                className="flex w-full gap-3 rounded-lg border bg-surface p-3 text-left"
              >
                <span className="w-14 shrink-0 text-sm font-semibold tabular-nums">
                  {formatMonthDay(d.key).replace('월 ', '/').replace('일', '')}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">{weekdayOf(d.key)}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  {d.list.slice(0, 3).map((e) => (
                    <span key={e.id} className="flex items-center gap-2 text-sm">
                      <span className={cn('size-2 shrink-0 rounded-full', CATEGORIES[e.category].dot)} aria-hidden />
                      <span className={cn('truncate', e.done && 'line-through opacity-60')}>{e.fixed && '고정 · '}{e.title}</span>
                    </span>
                  ))}
                  {d.list.length > 3 && <span className="text-xs text-muted-foreground">외 {d.list.length - 3}개</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function WeekRow({
  week,
  month,
  events,
  today,
  selected,
  onOpen,
}: {
  week: DateKey[]
  month: number
  events: CalEvent[]
  today: DateKey
  selected: DateKey
  onOpen: (d: DateKey) => void
}) {
  const { bars, laneCount } = useMemo(() => layoutWeek(week, events), [week, events])
  const visibleLanes = Math.min(laneCount, MAX_LANES)
  const timedByDay = week.map((k) =>
    sortEvents(eventsOn(events, k).filter(isTimed)),
  )

  return (
    <div className="relative min-h-20 flex-1 border-b last:border-b-0 md:min-h-0">
      <div className="absolute inset-0 grid grid-cols-7">
        {week.map((k, i) => {
          const d = fromKey(k)
          const count = eventsOn(events, k).length
          return (
            <button
              key={k}
              type="button"
              onClick={() => onOpen(k)}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${weekdayOf(k)}요일, 일정 ${count}개. 데일리 플래너 열기`}
              className={cn(
                'border-r transition-colors last:border-r-0 hover:bg-accent/70 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                d.getMonth() !== month && 'bg-muted/40',
                k === selected && 'bg-highlight/50',
                i === 0 && '',
              )}
            />
          )
        })}
      </div>

      <div
        className="pointer-events-none relative grid grid-cols-7 gap-y-0.5 pb-1"
        style={{ gridTemplateRows: `auto repeat(${visibleLanes}, auto) auto` }}
      >
        {week.map((k, i) => {
          const d = fromKey(k)
          const isToday = k === today
          return (
            <div key={k} className="flex justify-start px-1.5 pt-1.5 md:px-2" style={{ gridColumn: i + 1, gridRow: 1 }}>
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums md:size-7 md:text-sm',
                  d.getMonth() !== month && 'text-muted-foreground/60',
                  i === 0 && d.getMonth() === month && 'text-destructive/80',
                  isToday && 'bg-primary font-bold text-primary-foreground',
                )}
              >
                {d.getDate()}
              </span>
              {isToday && <span className="sr-only">오늘</span>}
            </div>
          )
        })}

        {bars
          .filter((b) => b.lane < MAX_LANES)
          .map((b) => {
            const cat = CATEGORIES[b.event.category]
            return (
              <div
                key={b.event.id}
                className={cn(
                  'mx-0.5 flex h-1.5 min-w-0 items-center overflow-hidden md:h-6 md:px-2',
                  cat.bar,
                  b.startsHere ? 'rounded-l-md' : 'ml-0',
                  b.endsHere ? 'rounded-r-md' : 'mr-0',
                )}
                style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 2 }}
              >
                <span className={cn('hidden truncate text-xs font-medium md:inline', b.event.done && 'line-through opacity-60')}>
                  {b.startsHere || b.from === 0 ? b.event.title : ''}
                </span>
              </div>
            )
          })}

        {week.map((k, i) => {
          const timed = timedByDay[i]
          const spanHere = bars.filter((b) => b.from <= i && b.to >= i)
          const hiddenSpans = spanHere.filter((b) => b.lane >= MAX_LANES).length
          const room = Math.max(1, MAX_ROWS - visibleLanes)
          const shown = timed.slice(0, room)
          const more = timed.length - shown.length + hiddenSpans
          return (
            <div
              key={k}
              className="flex min-w-0 flex-col gap-0.5 px-0.5 md:px-1"
              style={{ gridColumn: i + 1, gridRow: visibleLanes + 2 }}
            >
              <div className="flex flex-wrap gap-0.5 px-1 md:hidden">
                {timed.slice(0, 4).map((e) => (
                  <span key={e.id} className={cn('size-1.5 rounded-full', CATEGORIES[e.category].dot)} aria-hidden />
                ))}
              </div>
              {shown.map((e) => (
                <div key={e.id} className="hidden min-w-0 items-center gap-1.5 rounded px-1 text-xs md:flex">
                  <span className={cn('size-1.5 shrink-0 rounded-full', CATEGORIES[e.category].dot)} aria-hidden />
                  <span className={cn('truncate', e.done && 'line-through opacity-60')}>{e.fixed && '고정 · '}{e.title}</span>
                </div>
              ))}
              {more > 0 && (
                <span className="hidden px-1 text-xs text-muted-foreground md:block">+{more}개</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
