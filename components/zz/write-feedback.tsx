'use client'

import { Button } from '@/components/ui/button'
import { conflictLabel } from '@/lib/zz/presentation'
import type { Conflict } from '@/lib/zz/calendar'

export function WriteFeedback({ error, conflicts, waiting, onEdit, onAllow, allowLabel = '중복 허용 후 저장' }: {
  error: string; conflicts: Conflict[]; waiting: boolean
  onEdit?: () => void; onAllow?: () => void; allowLabel?: string
}) {
  if (waiting) return <p role="status" className="text-sm text-muted-foreground">변경 내용을 보관 중이에요. 상단에서 다시 저장하거나 보관한 변경을 취소할 수 있어요.</p>
  if (!error) return null
  return (
    <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-muted/40 p-3 text-sm">
      <p>{error}</p>
      {conflicts.length > 0 && <>
        <ul aria-label="충돌 일정과 시간" className="max-h-40 space-y-1 overflow-y-auto text-xs">
          {conflicts.map((conflict, index) => <li key={index}>{conflictLabel(conflict)}</li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          {onEdit && <Button type="button" variant="outline" size="sm" onClick={onEdit}>시간 변경</Button>}
          {onAllow && <Button type="button" size="sm" onClick={onAllow}>{allowLabel}</Button>}
        </div>
      </>}
    </div>
  )
}
