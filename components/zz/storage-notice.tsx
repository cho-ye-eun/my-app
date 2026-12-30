'use client'

import { discardPending, getRecoveryData, retrySave, useStoreStatus } from '@/lib/zz/store'

export function StorageNotice() {
  const status = useStoreStatus()
  if (status.kind === 'ready' || (status.kind === 'error' && !status.retryable)) return null

  function downloadRecovery() {
    const url = URL.createObjectURL(new Blob([getRecoveryData()], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'zzajwo-recovery.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <aside role="alert" className="flex flex-wrap items-center gap-3 border-b border-destructive/30 bg-surface px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">{status.message}</p>
      {status.retryable && <button type="button" onClick={retrySave} className="rounded-md border px-3 py-1.5 font-medium">다시 저장</button>}
      {status.retryable && <button type="button" onClick={discardPending} className="rounded-md border px-3 py-1.5">보관한 변경 취소</button>}
      <button type="button" onClick={downloadRecovery} className="rounded-md border px-3 py-1.5">기록 내보내기</button>
    </aside>
  )
}
