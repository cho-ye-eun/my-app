'use client'

import { useState } from 'react'
import { Clock, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { addTask, deleteTask, toggleTask, updateTask, useAppData } from '@/lib/zz/store'
import type { Task } from '@/lib/zz/types'
import { useUi } from '../ui-context'
import { SlotSuggestDialog } from './slot-suggest-dialog'
import { InlineAdd, InlineEdit } from './inline-fields'

export function Checklist() {
  const { selectedDate } = useUi()
  const { tasks, events } = useAppData()
  const list = tasks.filter((t) => t.date === selectedDate)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [suggestFor, setSuggestFor] = useState<Task | null>(null)
  const doneCount = list.filter((t) => t.done).length

  return (
    <section aria-labelledby="check-title" className="rounded-xl border bg-surface">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 id="check-title" className="text-sm font-semibold">
          체크리스트
        </h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {doneCount}/{list.length} 완료
        </span>
      </div>
      <ul className="flex flex-col px-2 py-2">
        {list.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">시간이 정해지지 않은 할 일을 적어두세요.</li>}
        {list.map((t) => {
          const linked = events.find((e) => e.taskId === t.id)
          if (editingId === t.id) {
            return (
              <li key={t.id} className="px-2 py-1.5">
                <InlineEdit
                  initial={t.title}
                  label="할 일 수정"
                  onSave={(v) => {
                    updateTask(t.id, { title: v })
                    setEditingId(null)
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            )
          }
          return (
            <li key={t.id} className="group flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-muted/60">
              <Checkbox checked={t.done} onCheckedChange={() => toggleTask(t.id)} aria-label={`${t.title} 완료`} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('text-sm', t.done && 'text-muted-foreground line-through')}>{t.title}</span>
                {linked?.startTime && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Clock className="size-3" aria-hidden /> {linked.startTime}~{linked.endTime} 타임라인에 연결됨
                  </span>
                )}
              </span>
              {!linked && !t.done && (
                <button
                  type="button"
                  onClick={() => setSuggestFor(t)}
                  className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-highlight"
                  aria-label={`${t.title} AI 추천 일정으로 추가하기`}
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">AI 추천 시간</span>
                </button>
              )}
              <div className="flex shrink-0 opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                <button type="button" onClick={() => setEditingId(t.id)} aria-label={`${t.title} 수정`} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
                  <Pencil className="size-3.5" />
                </button>
                <button type="button" onClick={() => deleteTask(t.id)} aria-label={`${t.title} 삭제`} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="border-t px-4 py-3">
        <InlineAdd placeholder="할 일 추가" icon={<Plus className="size-4" aria-hidden />} onAdd={(v) => addTask(selectedDate, v)} />
      </div>
      <SlotSuggestDialog task={suggestFor} onClose={() => setSuggestFor(null)} />
    </section>
  )
}
