'use client'

import { useSyncExternalStore } from 'react'
import { createPlannerStore } from './planner-store'
import { createSeed } from './seed'
import { migrateAppData } from './migration'
import type { StoreStatus } from './data-store'

const planner = createPlannerStore(() => window.localStorage, createSeed)
let serverSnapshot: ReturnType<typeof createSeed> | undefined
function getServerState() { return serverSnapshot ??= migrateAppData(createSeed()) }
const serverStatus: StoreStatus = { kind: 'ready', message: '', retryable: false }

export function useAppData() {
  return useSyncExternalStore(planner.subscribe, planner.getState, getServerState)
}
export function useStoreStatus() {
  return useSyncExternalStore(planner.subscribe, planner.getStatus, () => serverStatus)
}
export const {
  addEvent, updateEvent, deleteEvent, setEventDone,
  addTask, updateTask, toggleTask, deleteTask,
  addPrep, updatePrep, deletePrep, setMemo,
  startSession, openSession, deleteSession, appendMessage,
  selectPlanOption, savePlanItems, registerPlan,
  setTheme, resetAll,
  retry: retrySave, getStatus: getStoreStatus, getRecoveryData, discardPending,
  getState: getAppSnapshot,
} = planner
