'use client'

import { createContext, useContext } from 'react'
import type { CalEvent, DateKey, View } from '@/lib/zz/types'

export interface UiApi {
  view: View
  setView: (v: View) => void
  selectedDate: DateKey
  setSelectedDate: (d: DateKey) => void
  openDay: (d: DateKey) => void
  openEvent: (e: CalEvent) => void
  openNewEvent: (draft?: Partial<CalEvent>) => void
}

export const UiContext = createContext<UiApi | null>(null)

export function useUi() {
  const ctx = useContext(UiContext)
  if (!ctx) throw new Error('useUi must be used inside UiContext')
  return ctx
}
