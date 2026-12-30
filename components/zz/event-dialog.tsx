'use client'

import { useState } from 'react'
import { CalendarDays, CheckCircle2, Circle, Clock, Pencil, Pin, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LIST } from '@/lib/zz/categories'
import { isTimed } from '@/lib/zz/selectors'
import { editableEvent, eventFormPayload, eventWhen, type EventFields } from '@/lib/zz/presentation'
import { addEvent, deleteEvent, setEventDone, updateEvent, useAppData } from '@/lib/zz/store'
import type { CalEvent, TimeKind } from '@/lib/zz/types'
import { useWriteFeedback } from './use-write-feedback'
import { WriteFeedback } from './write-feedback'

export type EventDialogState =
  | { open: false }
  | { open: true; mode: 'view' | 'edit'; eventId?: string; draft?: Partial<CalEvent> }

export function EventDialog({ state, onClose, onEdit }: {
  state: EventDialogState; onClose: () => void; onEdit: (id: string) => void
}) {
  const { events } = useAppData()
  const event = state.open && state.eventId ? events.find((e) => e.id === state.eventId) : undefined
  const isOpen = state.open && (state.mode === 'edit' || Boolean(event))
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {state.open && state.mode === 'view' && event && <EventDetail event={event} onEdit={() => onEdit(event.id)} onClose={onClose} />}
        {state.open && state.mode === 'edit' && <EventForm key={state.eventId ?? JSON.stringify(state.draft)} event={event} draft={state.draft} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function EventDetail({ event, onEdit, onClose }: { event: CalEvent; onEdit: () => void; onClose: () => void }) {
  const { tasks } = useAppData()
  const feedback = useWriteFeedback()
  const cat = CATEGORIES[event.category]
  const task = event.taskId ? tasks.find((t) => t.id === event.taskId) : undefined
  const done = task?.done ?? event.done ?? false
  return (
    <>
      <DialogHeader>
        <span className={cn('w-fit rounded-md px-2 py-0.5 text-xs font-medium', cat.chip)}>{cat.label}</span>
        <DialogTitle className={cn('text-lg leading-snug', done && 'text-muted-foreground line-through')}>{event.title}</DialogTitle>
        <DialogDescription className="flex items-start gap-1.5">
          {isTimed(event) ? <Clock className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {eventWhen(event)}
        </DialogDescription>
      </DialogHeader>
      <p className="rounded-lg bg-muted px-3 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">{event.details || '등록된 세부사항이 없어요.'}</p>
      {event.planKey && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Sparkles className="size-3.5" aria-hidden />AI 비서 추천 계획에서 추가된 일정</p>}
      <button type="button" disabled={feedback.blocked} onClick={() => feedback.run(() => setEventDone(event.id, !done))} className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm disabled:opacity-50">
        {done ? <CheckCircle2 className="size-5 text-primary" aria-hidden /> : <Circle className="size-5 text-muted-foreground" aria-hidden />}
        <span>{done ? '완료됨 · 미완료로 변경' : '완료로 표시'}{task && ' (체크리스트와 연결)'}</span>
      </button>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={Boolean(event.fixed)} disabled={feedback.blocked} onCheckedChange={(value) => feedback.run(() => updateEvent(event.id, { fixed: Boolean(value) }))} />
        <Pin className="size-3.5" aria-hidden />고정 일정 · 재배치에서 제외
      </label>
      <WriteFeedback {...feedback} />
      <DialogFooter>
        <Button variant="ghost" disabled={feedback.blocked} className="text-destructive hover:text-destructive sm:mr-auto" onClick={() => feedback.run(() => deleteEvent(event.id), onClose)}><Trash2 aria-hidden />삭제</Button>
        <Button variant="outline" disabled={feedback.blocked} onClick={onEdit}><Pencil aria-hidden />수정</Button>
      </DialogFooter>
    </>
  )
}

export function EventForm({ event, draft, onDone }: { event?: CalEvent; draft?: Partial<CalEvent>; onDone: () => void }) {
  const [fields, setFields] = useState(() => editableEvent(event ?? draft ?? {}))
  const feedback = useWriteFeedback()
  function patch<K extends keyof EventFields>(key: K, value: EventFields[K]) {
    feedback.clear()
    setFields((current) => ({ ...current, [key]: value, ...(key === 'start' && current.end < String(value) ? { end: String(value) } : {}) }))
  }
  let preview = ''
  try {
    if (fields.start && fields.end && fields.timeKind === 'timed') {
      preview = eventWhen({ id: 'preview', ...eventFormPayload({ ...fields, title: fields.title || '새 일정' }, event) })
    }
  } catch { /* Validation is displayed on submit; retain the user's input while editing. */ }
  function save(allowOverlap = false) {
    feedback.run((options) => {
      const payload = eventFormPayload(fields, event)
      return Boolean(event ? updateEvent(event.id, payload, options) : addEvent(payload, options))
    }, onDone, allowOverlap)
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); save() }} className="flex flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg">{event ? '일정 수정' : '새 일정'}</DialogTitle>
        <DialogDescription>가장 가까운 10분으로 반올림해요. 5분부터 올려 저장돼요.</DialogDescription>
      </DialogHeader>
      <fieldset disabled={feedback.blocked} className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ev-title">제목</Label>
          <Input id="ev-title" value={fields.title} onChange={(e) => patch('title', e.target.value)} placeholder="예: 토익 단어 암기" autoFocus maxLength={60} />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">카테고리</legend>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_LIST.map((category) => <button key={category.id} type="button" aria-pressed={fields.category === category.id} onClick={() => patch('category', category.id)} className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors', fields.category === category.id ? cn(category.chip, 'border-transparent font-medium') : 'text-muted-foreground hover:bg-accent')}><span className={cn('size-2 rounded-full', category.dot)} aria-hidden />{category.label}</button>)}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ev-kind">시간 유형</Label>
          <select id="ev-kind" value={fields.timeKind} onChange={(e) => patch('timeKind', e.target.value as TimeKind)} className="h-9 rounded-md border bg-surface px-3 text-sm">
            <option value="timed">시간 지정</option><option value="allDay">종일</option><option value="unscheduled">시간 미정 약속</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0 flex-col gap-1.5"><Label htmlFor="ev-start">시작 날짜</Label><Input id="ev-start" type="date" value={fields.start} onChange={(e) => patch('start', e.target.value)} /></div>
          <div className="flex min-w-0 flex-col gap-1.5"><Label htmlFor="ev-end">종료 날짜</Label><Input id="ev-end" type="date" value={fields.end} min={fields.start} onChange={(e) => patch('end', e.target.value)} /></div>
        </div>
        {fields.timeKind === 'timed' && <>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5"><Label htmlFor="ev-st">시작 시간</Label><Input id="ev-st" type="time" step={60} value={fields.startTime} onChange={(e) => patch('startTime', e.target.value)} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="ev-et">종료 시간</Label><Input id="ev-et" type="time" step={60} value={fields.endTime} onChange={(e) => patch('endTime', e.target.value)} /></div>
          </div>
          <p className="text-xs text-muted-foreground">자정 이후 끝나면 종료 날짜를 다음 날로 선택해 주세요.</p>
          {preview && <p role="status" className="rounded-lg bg-muted px-3 py-2 text-xs tabular-nums">저장 예정: {preview}</p>}
        </>}
        {fields.timeKind === 'unscheduled' && <p className="text-xs text-muted-foreground">시간표에 넣지 않고 별도의 시간 미정 약속 영역에 표시해요.</p>}
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={fields.fixed} onCheckedChange={(value) => patch('fixed', Boolean(value))} />고정 일정</label>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={fields.done} onCheckedChange={(value) => patch('done', Boolean(value))} />완료{event?.taskId && ' (체크리스트와 함께 변경)'}</label>
        <div className="flex flex-col gap-1.5"><Label htmlFor="ev-details">세부사항</Label><Textarea id="ev-details" value={fields.details} onChange={(e) => patch('details', e.target.value)} placeholder="장소, 준비할 것, 구체적인 할 일" rows={3} maxLength={500} /></div>
      </fieldset>
      <WriteFeedback {...feedback} onEdit={() => { feedback.clear(); (document.getElementById('ev-st') ?? document.getElementById('ev-start'))?.focus() }} onAllow={() => save(true)} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{feedback.waiting ? '닫기 (변경 보관 중)' : '취소'}</Button>
        <Button type="submit" disabled={feedback.blocked}>{event ? '저장' : '추가'}</Button>
      </DialogFooter>
    </form>
  )
}
