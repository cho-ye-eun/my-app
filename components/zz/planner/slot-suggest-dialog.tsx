'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { inferCategory } from '@/lib/zz/categories'
import { eventsOn, isTimed, suggestSlots } from '@/lib/zz/selectors'
import { addEvent, useAppData } from '@/lib/zz/store'
import type { Task } from '@/lib/zz/types'

const DURATIONS = [30, 60, 90, 120]

export function SlotSuggestDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(task)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{task && <SlotPicker key={task.id} task={task} onClose={onClose} />}</DialogContent>
    </Dialog>
  )
}

function SlotPicker({ task, onClose }: { task: Task; onClose: () => void }) {
  const { events } = useAppData()
  const [duration, setDuration] = useState(60)
  const timed = eventsOn(events, task.date).filter(isTimed)
  const slots = suggestSlots(timed, duration)
  const [picked, setPicked] = useState(0)
  const slot = slots[Math.min(picked, slots.length - 1)]

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg">
          <Sparkles className="size-5 text-primary" aria-hidden /> AI 추천 시간대
        </DialogTitle>
        <DialogDescription>
          &lsquo;{task.title}&rsquo;을(를) 기존 일정 사이 빈 시간에 넣어볼게요. 앞뒤로 10분 여유를 두었어요. (시연용 추천)
        </DialogDescription>
      </DialogHeader>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">예상 소요 시간</legend>
        <div className="flex gap-1.5">
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={duration === d}
              onClick={() => {
                setDuration(d)
                setPicked(0)
              }}
              className={cn(
                'flex-1 rounded-lg border py-1.5 text-sm tabular-nums',
                duration === d ? 'border-primary bg-highlight font-medium text-highlight-foreground' : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {d < 60 ? `${d}분` : `${d / 60}시간${d % 60 ? ' 반' : ''}`}
            </button>
          ))}
        </div>
      </fieldset>

      <div role="radiogroup" aria-label="추천 시간대" className="flex flex-col gap-2">
        {slots.length === 0 && <p className="text-sm text-muted-foreground">이 날은 넣을 만한 빈 시간이 없어요. 소요 시간을 줄여보세요.</p>}
        {slots.map((s, i) => (
          <button
            key={s.start}
            type="button"
            role="radio"
            aria-checked={i === picked}
            onClick={() => setPicked(i)}
            className={cn(
              'flex items-center justify-between rounded-xl border px-4 py-3 text-left',
              i === picked ? 'border-primary ring-2 ring-primary/20' : 'hover:bg-accent',
            )}
          >
            <span className="text-base font-semibold tabular-nums">
              {s.start} ~ {s.end}
            </span>
            <span className="text-xs text-muted-foreground">{s.label}</span>
          </button>
        ))}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          취소
        </Button>
        <Button
          disabled={!slot}
          onClick={() => {
            if (!slot) return
            const saved = addEvent({
              title: task.title,
              category: inferCategory(task.title),
              start: task.date,
              end: task.date,
              startTime: slot.start,
              endTime: slot.end,
              taskId: task.id,
              details: '체크리스트에서 추가됨',
            })
            if (saved) onClose()
          }}
        >
          타임라인에 추가
        </Button>
      </DialogFooter>
    </>
  )
}
