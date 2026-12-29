'use client'

import { useMemo, useState } from 'react'
import { CalendarCheck2, CalendarPlus, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LIST } from '@/lib/zz/categories'
import { addDays, formatMonthDay, minToTime, timeToMin, uid, weekdayOf } from '@/lib/zz/date'
import { registerPlan, savePlanItems, selectPlanOption } from '@/lib/zz/store'
import type { CategoryId, PlanCard, PlanItem } from '@/lib/zz/types'
import { useUi } from '../ui-context'

const PREVIEW_DAYS = 2

function groupByDate(items: PlanItem[]) {
  const map = new Map<string, PlanItem[]>()
  ;[...items]
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
    .forEach((it) => {
      const list = map.get(it.date) ?? []
      list.push(it)
      map.set(it.date, list)
    })
  return [...map.entries()]
}

const fieldCls =
  'h-8 rounded-md border bg-surface px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30'

export function PlanCardView({ plan, sessionId, messageId }: { plan: PlanCard; sessionId: string; messageId: string }) {
  const { setSelectedDate, setView } = useUi()
  const option = plan.options.find((o) => o.id === plan.selectedId) ?? plan.options[0]
  const registered = Boolean(plan.registeredOptionId)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<PlanItem[]>([])
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const items = editing ? draft : option.items
  const groups = useMemo(() => groupByDate(items), [items])
  const visible = showAll || editing ? groups : groups.slice(0, PREVIEW_DAYS)
  const dayCount = groups.length

  function startEdit() {
    setDraft(option.items.map((i) => ({ ...i })))
    setEditing(true)
    setError('')
  }

  function patch(id: string, p: Partial<PlanItem>) {
    setDraft((d) => d.map((i) => (i.id === id ? { ...i, ...p } : i)))
  }

  function addItem(date: string) {
    const sameDay = draft.filter((i) => i.date === date)
    const last = sameDay.reduce((m, i) => Math.max(m, timeToMin(i.endTime)), 9 * 60)
    const s = Math.min(last, 23 * 60)
    setDraft((d) => [
      ...d,
      { id: uid('pi'), date, startTime: minToTime(s), endTime: minToTime(Math.min(s + 60, 24 * 60)), title: '', details: '', category: 'study' },
    ])
  }

  function finishEdit() {
    const cleaned = draft
      .filter((i) => i.title.trim())
      .map((i) => ({
        ...i,
        title: i.title.trim(),
        startTime: minToTime(Math.floor(timeToMin(i.startTime) / 10) * 10),
        endTime: minToTime(Math.ceil(timeToMin(i.endTime) / 10) * 10),
      }))
    const bad = cleaned.find((i) => !i.date || timeToMin(i.endTime) <= timeToMin(i.startTime))
    if (bad) {
      setError(`"${bad.title}"의 종료 시간이 시작 시간보다 늦어야 해요.`)
      return
    }
    if (cleaned.length === 0) {
      setError('일정이 최소 1개는 있어야 해요.')
      return
    }
    savePlanItems(sessionId, messageId, option.id, cleaned)
    setEditing(false)
    setError('')
  }

  function register() {
    const n = registerPlan(sessionId, messageId)
    setNotice(n > 0 ? `${n}개의 일정을 캘린더에 추가했어요.` : '이미 캘린더에 추가된 계획이에요.')
  }

  return (
    <article aria-label={`추천 계획 ${option.label} ${option.name}`} className="overflow-hidden rounded-2xl border bg-surface">
      {plan.options.length > 1 && (
        <div role="radiogroup" aria-label="추천 계획 선택" className="grid grid-cols-2 gap-1 border-b bg-muted/60 p-1.5">
          {plan.options.map((o) => {
            const active = o.id === option.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={registered || editing}
                onClick={() => selectPlanOption(sessionId, messageId, o.id)}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left transition-colors disabled:cursor-not-allowed',
                  active ? 'bg-surface shadow-xs' : 'text-muted-foreground hover:bg-surface/60',
                  !active && (registered || editing) && 'opacity-50',
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className={cn('flex size-4 items-center justify-center rounded-full border', active && 'border-primary bg-primary text-primary-foreground')}>
                    {active && <Check className="size-3" aria-hidden />}
                  </span>
                  {o.label}
                </span>
                <span className="text-sm font-semibold text-foreground">{o.name}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex flex-col gap-4 p-4">
        {plan.options.length === 1 && (
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className="rounded-md bg-highlight px-2 py-0.5 text-xs text-highlight-foreground">{option.label}</span>
            {option.name}
          </p>
        )}
        <div className="rounded-xl bg-muted px-3.5 py-3">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">추천 이유</p>
          <p className="text-sm leading-relaxed">{option.reason}</p>
        </div>

        <div className="flex flex-col gap-4">
          {visible.map(([date, list]) => (
            <section key={date} aria-label={formatMonthDay(date)}>
              <h3 className="mb-1.5 flex items-baseline gap-1.5 text-sm font-semibold tabular-nums">
                {formatMonthDay(date)}
                <span className="text-xs font-normal text-muted-foreground">{weekdayOf(date)}요일</span>
              </h3>
              <ul className="flex flex-col divide-y rounded-xl border">
                {list.map((it) =>
                  editing ? (
                    <EditRow key={it.id} item={it} onChange={(p) => patch(it.id, p)} onDelete={() => setDraft((d) => d.filter((x) => x.id !== it.id))} />
                  ) : (
                    <li key={it.id} className="flex gap-3 px-3 py-2.5">
                      <span className="w-24 shrink-0 pt-px text-xs font-medium text-muted-foreground tabular-nums md:text-sm">
                        {it.startTime}~{it.endTime}
                      </span>
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', CATEGORIES[it.category].dot)} aria-hidden />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium">{it.title}</span>
                        {it.details && <span className="text-xs leading-relaxed text-muted-foreground">{it.details}</span>}
                      </span>
                    </li>
                  ),
                )}
              </ul>
              {editing && (
                <button type="button" onClick={() => addItem(date)} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                  <Plus className="size-3.5" aria-hidden /> 이 날짜에 일정 추가
                </button>
              )}
            </section>
          ))}
        </div>

        {editing && (
          <Button
            variant="outline"
            onClick={() => {
              const lastDate = groups.at(-1)?.[0]
              addItem(lastDate ? addDays(lastDate, 1) : addDays(new Date().toISOString().slice(0, 10), 1))
            }}
          >
            <Plus aria-hidden /> 새 날짜에 일정 추가
          </Button>
        )}

        {!editing && dayCount > PREVIEW_DAYS && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm font-medium text-primary hover:underline">
            {showAll ? '접기' : `전체 ${dayCount}일 일정 모두 보기`}
          </button>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-3">
        {registered ? (
          <>
            <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
              <CalendarCheck2 className="size-4" aria-hidden /> 캘린더에 추가됨
            </span>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => {
                setSelectedDate(option.items[0]?.date ?? '')
                setView('calendar')
              }}
            >
              캘린더에서 보기
            </Button>
          </>
        ) : editing ? (
          <>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              <X aria-hidden /> 취소
            </Button>
            <Button className="ml-auto" onClick={finishEdit}>
              <Check aria-hidden /> 수정 완료
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={startEdit}>
              <Pencil aria-hidden /> 계획 수정
            </Button>
            <Button className="ml-auto" onClick={register}>
              <CalendarPlus aria-hidden /> {option.label} 캘린더에 추가
            </Button>
          </>
        )}
        {notice && (
          <p role="status" className="w-full text-xs text-muted-foreground">
            {notice}
          </p>
        )}
      </div>
    </article>
  )
}

function EditRow({ item, onChange, onDelete }: { item: PlanItem; onChange: (p: Partial<PlanItem>) => void; onDelete: () => void }) {
  return (
    <li className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="date" aria-label="날짜" value={item.date} onChange={(e) => onChange({ date: e.target.value })} className={cn(fieldCls, 'w-36')} />
        <input type="time" step={600} aria-label="시작 시간" value={item.startTime} onChange={(e) => onChange({ startTime: e.target.value })} className={cn(fieldCls, 'w-26')} />
        <span className="text-muted-foreground">~</span>
        <input
          type="time"
          step={600}
          aria-label="종료 시간"
          value={item.endTime === '24:00' ? '23:59' : item.endTime}
          onChange={(e) => onChange({ endTime: e.target.value })}
          className={cn(fieldCls, 'w-26')}
        />
        <select aria-label="카테고리" value={item.category} onChange={(e) => onChange({ category: e.target.value as CategoryId })} className={cn(fieldCls, 'w-22')}>
          {CATEGORY_LIST.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={onDelete} aria-label={`${item.title || '일정'} 삭제`} className="ml-auto flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive">
          <Trash2 className="size-4" />
        </button>
      </div>
      <input aria-label="일정 제목" value={item.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="일정 제목" maxLength={60} className={cn(fieldCls, 'font-medium')} />
      <input aria-label="세부사항" value={item.details} onChange={(e) => onChange({ details: e.target.value })} placeholder="세부사항 (선택)" maxLength={200} className={fieldCls} />
    </li>
  )
}
