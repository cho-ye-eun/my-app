'use client'

import { useState } from 'react'
import { CalendarDays, CheckCircle2, Circle, Clock, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LIST } from '@/lib/zz/categories'
import { addDays, diffDays, formatMonthDay, weekdayOf } from '@/lib/zz/date'
import { isTimed } from '@/lib/zz/selectors'
import { addEvent, deleteEvent, getStoreStatus, toggleTask, updateEvent, useAppData } from '@/lib/zz/store'
import type { CalEvent, CategoryId } from '@/lib/zz/types'

export type EventDialogState =
  | { open: false }
  | { open: true; mode: 'view' | 'edit'; eventId?: string; draft?: Partial<CalEvent> }

export function EventDialog({
  state,
  onClose,
  onEdit,
}: {
  state: EventDialogState
  onClose: () => void
  onEdit: (id: string) => void
}) {
  const { events } = useAppData()
  const event = state.open && state.eventId ? events.find((e) => e.id === state.eventId) : undefined
  const isOpen = state.open && (state.mode === 'edit' || Boolean(event))

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {state.open && state.mode === 'view' && event && (
          <EventDetail event={event} onEdit={() => onEdit(event.id)} onClose={onClose} />
        )}
        {state.open && state.mode === 'edit' && (
          <EventForm key={state.eventId ?? JSON.stringify(state.draft)} event={event} draft={state.draft} onDone={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function whenText(e: CalEvent) {
  const range =
    e.start === e.end
      ? `${formatMonthDay(e.start)} (${weekdayOf(e.start)})`
      : `${formatMonthDay(e.start)} (${weekdayOf(e.start)}) ~ ${formatMonthDay(e.end)} (${weekdayOf(e.end)})`
  return isTimed(e) ? `${range} · ${e.startTime}~${e.endTime}` : `${range} · 종일`
}

function EventDetail({ event, onEdit, onClose }: { event: CalEvent; onEdit: () => void; onClose: () => void }) {
  const { tasks } = useAppData()
  const cat = CATEGORIES[event.category]
  const task = event.taskId ? tasks.find((t) => t.id === event.taskId) : undefined

  return (
    <>
      <DialogHeader>
        <span className={cn('w-fit rounded-md px-2 py-0.5 text-xs font-medium', cat.chip)}>{cat.label}</span>
        <DialogTitle className={cn('text-lg leading-snug', task?.done && 'text-muted-foreground line-through')}>
          {event.title}
        </DialogTitle>
        <DialogDescription className="flex items-center gap-1.5">
          {isTimed(event) ? <Clock className="size-4" aria-hidden /> : <CalendarDays className="size-4" aria-hidden />}
          {whenText(event)}
        </DialogDescription>
      </DialogHeader>

      {event.details ? (
        <p className="rounded-lg bg-muted px-3 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">{event.details}</p>
      ) : (
        <p className="text-sm text-muted-foreground">등록된 세부사항이 없어요.</p>
      )}

      {event.planKey && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5" aria-hidden /> AI 비서 추천 계획에서 추가된 일정
        </p>
      )}

      {task && (
        <button
          type="button"
          onClick={() => toggleTask(task.id)}
          className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm hover:bg-accent"
        >
          {task.done ? (
            <CheckCircle2 className="size-5 text-primary" aria-hidden />
          ) : (
            <Circle className="size-5 text-muted-foreground" aria-hidden />
          )}
          <span>{task.done ? '완료됨 · 체크리스트와 함께 변경돼요' : '완료로 표시 (체크리스트와 연결됨)'}</span>
        </button>
      )}

      <DialogFooter>
        <Button
          variant="ghost"
          className="text-destructive hover:text-destructive sm:mr-auto"
          onClick={() => {
            if (deleteEvent(event.id)) onClose()
          }}
        >
          <Trash2 aria-hidden /> 삭제
        </Button>
        <Button variant="outline" onClick={onEdit}>
          <Pencil aria-hidden /> 수정
        </Button>
      </DialogFooter>
    </>
  )
}

function EventForm({ event, draft, onDone }: { event?: CalEvent; draft?: Partial<CalEvent>; onDone: () => void }) {
  const base = event ?? draft ?? {}
  const [title, setTitle] = useState(base.title ?? '')
  const [category, setCategory] = useState<CategoryId>(base.category ?? 'personal')
  const [start, setStart] = useState(base.start ?? '')
  const [end, setEnd] = useState(base.end ?? base.start ?? '')
  const [allDay, setAllDay] = useState(!(base.startTime && base.endTime))
  const [startTime, setStartTime] = useState(base.startTime ?? '09:00')
  const [endTime, setEndTime] = useState(base.endTime === '24:00' ? '23:59' : (base.endTime ?? '10:00'))
  const [details, setDetails] = useState(base.details ?? '')
  const [error, setError] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError('일정 제목을 입력해 주세요.')
    if (!start) return setError('날짜를 선택해 주세요.')
    const finalEnd = allDay ? end || start : base.start && base.end ? addDays(start, diffDays(base.start, base.end)) : start
    if (finalEnd < start) return setError('종료 날짜가 시작 날짜보다 빨라요.')

    const payload: Omit<CalEvent, 'id'> = {
      title: title.trim(),
      category,
      start,
      end: finalEnd,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      timeKind: allDay ? (base.timeKind === 'unscheduled' ? 'unscheduled' : 'allDay') : 'timed',
      fixed: event?.fixed,
      done: event?.done,
      details: details.trim() || undefined,
      taskId: event?.taskId,
      planKey: event?.planKey,
    }
    const saved = event ? updateEvent(event.id, payload) : addEvent(payload)
    if (saved) onDone()
    else setError(getStoreStatus().message)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg">{event ? '일정 수정' : '새 일정'}</DialogTitle>
        <DialogDescription>가장 가까운 10분으로 반올림해요. 5분부터 올려 저장돼요.</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ev-title">제목</Label>
        <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 토익 단어 암기" autoFocus maxLength={60} />
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">카테고리</legend>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_LIST.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors',
                category === c.id ? cn(c.chip, 'border-transparent font-medium') : 'text-muted-foreground hover:bg-accent',
              )}
            >
              <span className={cn('size-2 rounded-full', c.dot)} aria-hidden />
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(Boolean(v))} />
        종일 · 여러 날 일정
      </label>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ev-start">{allDay ? '시작 날짜' : '날짜'}</Label>
          <Input id="ev-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        {allDay ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ev-end">종료 날짜</Label>
            <Input id="ev-end" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ev-st">시작</Label>
              <Input id="ev-st" type="time" step={600} value={startTime} onChange={(e) => setStartTime(e.target.value)} className="px-2" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ev-et">종료</Label>
              <Input id="ev-et" type="time" step={600} value={endTime} onChange={(e) => setEndTime(e.target.value)} className="px-2" />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ev-details">세부사항</Label>
        <Textarea id="ev-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="장소, 준비할 것, 구체적인 할 일" rows={3} maxLength={500} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          취소
        </Button>
        <Button type="submit">{event ? '저장' : '추가'}</Button>
      </DialogFooter>
    </form>
  )
}
