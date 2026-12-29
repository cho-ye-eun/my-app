'use client'

import { useState } from 'react'
import { CloudSun, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { addPrep, deletePrep, updatePrep, useAppData } from '@/lib/zz/store'
import type { PrepItem } from '@/lib/zz/types'
import { useUi } from '../ui-context'
import { InlineAdd, InlineEdit } from './inline-fields'

/** 추후 날씨·지도 API가 PrepItem(source: 'weather' | 'map')을 생성해 이 목록에 합쳐진다 */
const SOURCE_ICON: Record<PrepItem['source'], typeof CloudSun | null> = {
  user: null,
  weather: CloudSun,
  map: MapPin,
}

export function PrepList() {
  const { selectedDate } = useUi()
  const { preps } = useAppData()
  const list = preps.filter((p) => p.date === selectedDate)
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <section aria-labelledby="prep-title" className="rounded-xl border bg-surface">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 id="prep-title" className="text-sm font-semibold">
          준비물 · 주의사항
        </h2>
        <span className="flex items-center gap-1 text-xs text-muted-foreground" title="날씨·이동 정보 자동 추천은 추후 지원 예정">
          <CloudSun className="size-3.5" aria-hidden />
          <MapPin className="size-3.5" aria-hidden />
          자동 추천 준비 중
        </span>
      </div>
      <ul className="flex flex-col px-2 py-2">
        {list.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">챙길 물건이나 주의할 점을 적어두세요.</li>}
        {list.map((p) => {
          const Icon = SOURCE_ICON[p.source]
          if (editingId === p.id) {
            return (
              <li key={p.id} className="px-2 py-1.5">
                <InlineEdit
                  initial={p.text}
                  label="준비물 수정"
                  onSave={(v) => {
                    updatePrep(p.id, { text: v })
                    setEditingId(null)
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            )
          }
          return (
            <li key={p.id} className="group flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-muted/60">
              <Checkbox checked={p.done} onCheckedChange={() => updatePrep(p.id, { done: !p.done })} aria-label={`${p.text} 확인`} />
              {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
              <span className={cn('min-w-0 flex-1 text-sm', p.done && 'text-muted-foreground line-through')}>{p.text}</span>
              <div className="flex shrink-0 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                <button type="button" onClick={() => setEditingId(p.id)} aria-label={`${p.text} 수정`} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
                  <Pencil className="size-3.5" />
                </button>
                <button type="button" onClick={() => deletePrep(p.id)} aria-label={`${p.text} 삭제`} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="border-t px-4 py-3">
        <InlineAdd placeholder="준비물 · 주의사항 추가" icon={<Plus className="size-4" aria-hidden />} onAdd={(v) => addPrep(selectedDate, v)} />
      </div>
    </section>
  )
}
