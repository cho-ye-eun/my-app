'use client'

import { useEffect, useState } from 'react'
import { setMemo, useAppData, useStoreStatus } from '@/lib/zz/store'
import { useUi } from '../ui-context'

export function MemoBox() {
  const { selectedDate } = useUi()
  const { memos } = useAppData()
  const status = useStoreStatus()
  const saved = memos[selectedDate] ?? ''
  const [draft, setDraft] = useState(saved)
  useEffect(() => { if (status.kind === 'ready') setDraft(saved) }, [saved, status])

  return (
    <section aria-labelledby="memo-title" className="flex flex-col rounded-xl border bg-surface">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 id="memo-title" className="text-sm font-semibold">
          메모
        </h2>
        <span className="text-xs text-muted-foreground">자동 저장</span>
      </div>
      <label htmlFor="day-memo" className="sr-only">
        오늘의 메모
      </label>
      <textarea
        id="day-memo"
        value={draft}
        readOnly={status.kind === 'blocked' || status.retryable}
        onChange={(e) => {
          setDraft(e.target.value)
          setMemo(selectedDate, e.target.value)
        }}
        placeholder="떠오르는 생각을 자유롭게 적어두세요."
        rows={4}
        maxLength={1000}
        className="min-h-28 resize-y bg-transparent px-4 py-3 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
      />
    </section>
  )
}
