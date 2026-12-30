import { CalendarError } from './calendar'
import { DATA_VERSION, migrateAppData } from './migration'
import type { AppData } from './types'

// Keep the existing key so v1 clients' records remain discoverable. The schema version lives inside the payload.
export const STORAGE_KEY = 'zzajwo:data:v1'
export const LEGACY_BACKUP_KEY = 'zzajwo:backup:v1'
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
export interface StoreStatus {
  kind: 'ready' | 'error' | 'blocked'
  message: string
  retryable: boolean
  conflicts?: CalendarError['conflicts']
  operationId?: number
}
const READY: StoreStatus = { kind: 'ready', message: '', retryable: false }

export function createDataStore(storage: () => StorageLike, initial: () => AppData) {
  let data: AppData | undefined
  let status: StoreStatus = READY
  let raw: string | null = null
  let legacyRaw: string | null = null
  let pending: AppData | null = null
  let blocked = false
  let operationId = 0
  let pendingId: number | undefined
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((listener) => listener())

  function initialize() {
    if (data) return
    try {
      raw = storage().getItem(STORAGE_KEY)
      if (raw === null) data = migrateAppData(initial())
      else {
        const parsed: unknown = JSON.parse(raw)
        data = migrateAppData(parsed)
        if ((parsed as { version: number }).version === 1) legacyRaw = raw
      }
    } catch (error) {
      // Render a temporary seed without overwriting the unavailable/invalid original.
      data = migrateAppData(initial())
      blocked = true
      status = { kind: 'blocked', message: error instanceof Error ? error.message : '저장 기록을 읽지 못했어요.', retryable: false }
    }
  }

  function commit(next: AppData, id: number): boolean {
    try {
      const target = storage()
      if (target.getItem(STORAGE_KEY) !== raw) {
        status = { kind: 'blocked', message: '다른 창에서 저장 기록이 변경됐어요. 현재 변경은 보관 중이에요. 기존 기록을 내보내고 새로고침해 주세요.', retryable: false }
        blocked = true
        pending = next
        pendingId = id
        emit()
        return false
      }
      const payload = JSON.stringify(next)
      if (legacyRaw !== null && target.getItem(LEGACY_BACKUP_KEY) === null) target.setItem(LEGACY_BACKUP_KEY, legacyRaw)
      target.setItem(STORAGE_KEY, payload)
      raw = payload
      legacyRaw = null
      data = next
      pending = null
      pendingId = undefined
      status = { ...READY, operationId: id }
      emit()
      return true
    } catch {
      pending = next
      pendingId = id
      status = { kind: 'error', message: '변경을 저장하지 못했어요. 기존 기록은 유지했고 변경 내용은 보관 중이에요. 저장 공간과 브라우저 설정을 확인하고 다시 저장해 주세요.', retryable: true, operationId: id }
      emit()
      return false
    }
  }

  return {
    getState() { initialize(); return data! },
    getStatus() { initialize(); return status },
    getRecoveryData() {
      initialize()
      return JSON.stringify({ original: raw, pending, displayed: data }, null, 2)
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    update(transform: (state: AppData) => AppData): boolean {
      initialize()
      if (blocked || pending) return false
      try {
        const transformed = transform(data!)
        if (transformed === data) return true
        const next = migrateAppData({ ...transformed, version: DATA_VERSION })
        return commit(next, ++operationId)
      } catch (error) {
        status = {
          kind: 'error', retryable: false,
          message: error instanceof Error ? error.message : '변경 내용을 확인해 주세요.',
          conflicts: error instanceof CalendarError ? error.conflicts : undefined,
        }
        emit()
        return false
      }
    },
    retry() { initialize(); return !blocked && pending !== null && pendingId !== undefined ? commit(pending, pendingId) : false },
    discardPending() {
      initialize()
      if (blocked || !pending) return false
      pending = null
      pendingId = undefined
      status = READY
      emit()
      return true
    },
  }
}
