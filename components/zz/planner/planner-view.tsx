'use client'

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addDays, fromKey, todayKey, weekdayOf } from '@/lib/zz/date'
import { useUi } from '../ui-context'
import { Timeline } from './timeline'
import { Checklist } from './checklist'
import { PrepList } from './prep-list'
import { MemoBox } from './memo-box'

export function PlannerView() {
  const { selectedDate, setSelectedDate, openNewEvent } = useUi()
  const d = fromKey(selectedDate)
  const isToday = selectedDate === todayKey()

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 px-3 py-4 md:px-6 md:py-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
          <span className="text-2xl font-bold tracking-tight md:text-3xl">
            {d.getMonth() + 1}월 {d.getDate()}일 {weekdayOf(selectedDate)}요일
          </span>
          <span className="text-sm text-muted-foreground">{d.getFullYear()}년</span>
          {isToday && <span className="rounded-full bg-highlight px-2 py-0.5 text-xs font-medium text-highlight-foreground">오늘</span>}
        </h1>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="이전 날짜">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="다음 날짜">
            <ChevronRight />
          </Button>
          <Button variant="outline" className="ml-1" onClick={() => setSelectedDate(todayKey())} disabled={isToday}>
            오늘
          </Button>
        </div>
        <Button className="ml-auto" onClick={() => openNewEvent({ start: selectedDate, end: selectedDate, startTime: '09:00', endTime: '10:00' })}>
          <Plus aria-hidden /> 일정 추가
        </Button>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Timeline key={selectedDate} />
        <div className="flex flex-col gap-4">
          <Checklist />
          <PrepList />
          <MemoBox key={selectedDate} />
        </div>
      </div>
    </div>
  )
}
