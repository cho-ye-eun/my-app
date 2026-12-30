'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { inferCategory } from '@/lib/zz/categories'
import { eventsOn, suggestSlots } from '@/lib/zz/selectors'
import { addEvent, useAppData } from '@/lib/zz/store'
import type { Task } from '@/lib/zz/types'
import { useWriteFeedback } from '../use-write-feedback'
import { WriteFeedback } from '../write-feedback'

const DURATIONS = [30, 60, 90, 120]
type Slot = { start: string; end: string; label: string }

export function SlotSuggestDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  return <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">{task && <SlotPicker key={task.id} task={task} onClose={onClose} />}</DialogContent>
  </Dialog>
}

function SlotPicker({ task, onClose }: { task: Task; onClose: () => void }) {
  const { events } = useAppData()
  const [duration, setDuration] = useState(60)
  const [picked, setPicked] = useState<Slot | null>(null)
  const feedback = useWriteFeedback()
  const slots = suggestSlots(eventsOn(events, task.date), duration)
  const slot = picked ?? slots[0]
  function save(allowOverlap = false) {
    if (!slot) return
    if (!picked) setPicked(slot)
    feedback.run((options) => Boolean(addEvent({
      title: task.title, category: inferCategory(task.title), start: task.date, end: task.date,
      startTime: slot.start, endTime: slot.end, timeKind: 'timed', taskId: task.id, details: '체크리스트에서 추가됨',
    }, options)), onClose, allowOverlap)
  }
  return <>
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2 text-lg"><Sparkles className="size-5 text-primary" aria-hidden />AI 추천 시간대</DialogTitle>
      <DialogDescription>&lsquo;{task.title}&rsquo;을(를) 기존 일정 사이 빈 시간에 넣어볼게요. 앞뒤로 10분 여유를 두었어요. (시연용 추천)</DialogDescription>
    </DialogHeader>
    <fieldset disabled={feedback.blocked}>
      <legend className="mb-2 text-sm font-medium">예상 소요 시간</legend>
      <div className="flex gap-1.5">{DURATIONS.map((minutes) => <button key={minutes} type="button" aria-pressed={duration === minutes} onClick={() => { feedback.clear(); setDuration(minutes); setPicked(null) }} className={cn('flex-1 rounded-lg border py-1.5 text-sm tabular-nums', duration === minutes ? 'border-primary bg-highlight font-medium text-highlight-foreground' : 'text-muted-foreground hover:bg-accent')}>
        {minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간${minutes % 60 ? ' 반' : ''}`}
      </button>)}</div>
    </fieldset>
    <div role="radiogroup" aria-label="추천 시간대" className="flex flex-col gap-2">
      {slots.length === 0 && <p className="text-sm text-muted-foreground">이 날은 넣을 만한 빈 시간이 없어요. 종일 일정과 소요 시간을 확인해 주세요.</p>}
      {slots.map((suggestion) => <button key={suggestion.start} disabled={feedback.blocked} type="button" role="radio" aria-checked={slot?.start === suggestion.start} onClick={() => { feedback.clear(); setPicked(suggestion) }} className={cn('flex items-center justify-between rounded-xl border px-4 py-3 text-left', slot?.start === suggestion.start ? 'border-primary ring-2 ring-primary/20' : 'hover:bg-accent')}>
        <span className="text-base font-semibold tabular-nums">{suggestion.start} ~ {suggestion.end}</span><span className="text-xs text-muted-foreground">{suggestion.label}</span>
      </button>)}
    </div>
    {slot && <p className="text-xs text-muted-foreground">선택한 시간: {slot.start}~{slot.end}. 저장 직전에 최신 일정을 다시 확인해요.</p>}
    <WriteFeedback {...feedback} onEdit={() => { feedback.clear(); setPicked(null) }} onAllow={() => save(true)} allowLabel="중복 허용 후 시간표에 추가" />
    <DialogFooter><Button variant="outline" onClick={onClose}>취소</Button><Button disabled={!slot || feedback.blocked} onClick={() => save()}>타임라인에 추가</Button></DialogFooter>
  </>
}
