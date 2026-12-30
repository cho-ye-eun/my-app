'use client'

import { useEffect, useRef, useState } from 'react'
import { getAppSnapshot, getStoreStatus, useStoreStatus } from '@/lib/zz/store'
import type { Conflict, WriteOptions } from '@/lib/zz/calendar'

export function useWriteFeedback() {
  const status = useStoreStatus()
  const [error, setError] = useState('')
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [waitingFor, setWaitingFor] = useState<number>()
  const success = useRef<() => void>(() => {})
  const confirmedSnapshot = useRef<string>('')

  useEffect(() => {
    if (waitingFor === undefined || status.kind !== 'ready') return
    setWaitingFor(undefined)
    if (status.operationId === waitingFor) {
      setError('')
      setConflicts([])
      success.current()
    }
  }, [status, waitingFor])

  function clear() {
    setError('')
    setConflicts([])
    confirmedSnapshot.current = ''
  }

  function run(write: (options: WriteOptions) => boolean, onSuccess: () => void = () => {}, allowOverlap = false) {
    success.current = onSuccess
    const snapshot = JSON.stringify(getAppSnapshot().events)
    let saved: boolean
    try {
      saved = write({ allowOverlap: allowOverlap && confirmedSnapshot.current === snapshot })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '입력 내용을 확인해 주세요.')
      setConflicts([])
      return false
    }
    if (saved) {
      clear()
      onSuccess()
      return true
    }
    const result = getStoreStatus()
    setError(result.message)
    setConflicts(result.conflicts ?? [])
    confirmedSnapshot.current = snapshot
    if (result.retryable) setWaitingFor(result.operationId)
    return false
  }
  return { error, conflicts, waiting: waitingFor !== undefined, blocked: status.kind === 'blocked' || status.retryable, run, clear }
}
