'use client'

import { ChevronDown, MessageSquarePlus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES } from '@/lib/zz/categories'
import { formatMonthDay, weekdayOf } from '@/lib/zz/date'
import { eventsOn, sortEvents, timeLabel } from '@/lib/zz/selectors'
import { sessionRecordedDate } from '@/lib/zz/presentation'
import { deleteSession, openSession, startSession, useAppData } from '@/lib/zz/store'
import { MiniCalendar } from '../mini-calendar'
import { useUi } from '../ui-context'

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group border-b px-4 py-3 md:open:pb-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold tracking-wide text-muted-foreground md:pointer-events-none">
        {title}
        <ChevronDown className="size-4 transition-transform group-open:rotate-180 md:hidden" aria-hidden />
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  )
}

export function AssistantSidebar({ mobile }: { mobile?: boolean }) {
  const { selectedDate, setSelectedDate, openEvent } = useUi()
  const { events, sessions, activeSessionId } = useAppData()
  const dayEvents = sortEvents(eventsOn(events, selectedDate))
  const sorted = [...sessions].sort((a, b) => sessionRecordedDate(b).localeCompare(sessionRecordedDate(a)) || (b.messages.at(-1)?.createdAt ?? 0) - (a.messages.at(-1)?.createdAt ?? 0))

  return (
    <div className="flex flex-col">
      <Section title="날짜 선택" defaultOpen={!mobile}>
        <MiniCalendar value={selectedDate} onChange={setSelectedDate} />
      </Section>

      <Section title={`${formatMonthDay(selectedDate)} (${weekdayOf(selectedDate)}) 일정`} defaultOpen={!mobile}>
        {dayEvents.length === 0 ? (
          <p className="text-sm text-muted-foreground">비어 있는 날이에요. 계획을 같이 세워볼까요?</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {dayEvents.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => openEvent(e)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
                  <span className={cn('size-2 shrink-0 rounded-full', CATEGORIES[e.category].dot)} aria-hidden />
                  <span className={cn('min-w-0 flex-1 truncate', e.done && 'line-through opacity-60')}>{e.fixed && '고정 · '}{e.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeLabel(e)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="대화 기록" defaultOpen={!mobile}>
        <button
          type="button"
          onClick={() => startSession(selectedDate)}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground hover:border-primary hover:text-primary"
        >
          <MessageSquarePlus className="size-4" aria-hidden />
          {formatMonthDay(selectedDate)} 기준 새 대화 시작
        </button>
        <ul className="flex flex-col gap-1">
          {sorted.map((s) => {
            const active = s.id === activeSessionId
            return (
              <li key={s.id} className="group/item relative">
                <button
                  type="button"
                  onClick={() => openSession(s.id)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex w-full flex-col gap-0.5 rounded-md px-2.5 py-2 pr-9 text-left',
                    active ? 'bg-highlight text-highlight-foreground' : 'hover:bg-accent',
                  )}
                >
                  <span className="truncate text-sm font-medium">{s.title}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    기록 {formatMonthDay(sessionRecordedDate(s))} · 기준 {formatMonthDay(s.date)} · 메시지 {s.messages.length}개
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteSession(s.id)}
                  aria-label={`${s.title} 대화 삭제`}
                  className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover/item:opacity-100 hover:bg-surface hover:text-destructive focus-visible:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            )
          })}
        </ul>
      </Section>
    </div>
  )
}
