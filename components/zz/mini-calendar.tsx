'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fromKey, monthMatrix, todayKey, WEEKDAYS } from '@/lib/zz/date'
import { eventsOn } from '@/lib/zz/selectors'
import { useAppData } from '@/lib/zz/store'
import type { DateKey } from '@/lib/zz/types'

export function MiniCalendar({ value, onChange }: { value: DateKey; onChange: (d: DateKey) => void }) {
  const { events } = useAppData()
  const v = fromKey(value)
  const [cursor, setCursor] = useState({ y: v.getFullYear(), m: v.getMonth() })
  const weeks = monthMatrix(cursor.y, cursor.m)
  const today = todayKey()

  const move = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold tabular-nums" aria-live="polite">
          {cursor.y}년 {cursor.m + 1}월
        </p>
        <div className="flex">
          <button type="button" onClick={() => move(-1)} aria-label="이전 달" className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" onClick={() => move(1)} aria-label="다음 달" className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {weeks.flat().map((k) => {
          const d = fromKey(k)
          const out = d.getMonth() !== cursor.m
          const has = eventsOn(events, k).length > 0
          const sel = k === value
          return (
            <button
              key={k}
              type="button"
              onClick={() => onChange(k)}
              aria-pressed={sel}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일${has ? ', 일정 있음' : ''}`}
              className={cn(
                'relative mx-auto flex size-8 flex-col items-center justify-center rounded-full text-xs tabular-nums transition-colors',
                out && 'text-muted-foreground/50',
                !sel && 'hover:bg-accent',
                k === today && !sel && 'font-bold text-primary',
                sel && 'bg-primary font-semibold text-primary-foreground',
              )}
            >
              {d.getDate()}
              {has && (
                <span className={cn('absolute bottom-1 size-1 rounded-full', sel ? 'bg-primary-foreground' : 'bg-primary/60')} aria-hidden />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
