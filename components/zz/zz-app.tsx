'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { todayKey } from '@/lib/zz/date'
import { useAppData } from '@/lib/zz/store'
import type { CalEvent, DateKey, View } from '@/lib/zz/types'
import { AppHeader } from './app-header'
import { UiContext, type UiApi } from './ui-context'
import { EventDialog, type EventDialogState } from './event-dialog'
import { MonthView } from './calendar/month-view'
import { AssistantView } from './assistant/assistant-view'
import { PlannerView } from './planner/planner-view'
import { Logo } from './logo'
import { StorageNotice } from './storage-notice'

const noopSubscribe = () => () => {}

export function ZzApp() {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  )
  if (!mounted) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Logo className="text-2xl opacity-60" />
      </div>
    )
  }
  return <ZzAppInner />
}

function ZzAppInner() {
  const data = useAppData()
  const [view, setView] = useState<View>('calendar')
  const [selectedDate, setSelectedDate] = useState<DateKey>(todayKey())
  const [dialog, setDialog] = useState<EventDialogState>({ open: false })

  useEffect(() => {
    document.documentElement.dataset.theme = data.theme
  }, [data.theme])

  const openDay = useCallback((d: DateKey) => {
    setSelectedDate(d)
    setView('planner')
    window.scrollTo({ top: 0 })
  }, [])

  const openEvent = useCallback((e: CalEvent) => {
    setDialog({ open: true, mode: 'view', eventId: e.id })
  }, [])

  const openNewEvent = useCallback(
    (draft?: Partial<CalEvent>) => {
      setDialog({ open: true, mode: 'edit', draft: { start: selectedDate, end: selectedDate, ...draft } })
    },
    [selectedDate],
  )

  const changeView = useCallback((v: View) => {
    setView(v)
    window.scrollTo({ top: 0 })
  }, [])

  const api = useMemo<UiApi>(
    () => ({
      view,
      setView: changeView,
      selectedDate,
      setSelectedDate,
      openDay,
      openEvent,
      openNewEvent,
    }),
    [view, changeView, selectedDate, openDay, openEvent, openNewEvent],
  )

  return (
    <UiContext.Provider value={api}>
      <div className="flex min-h-dvh flex-col">
        <AppHeader />
        <StorageNotice />
        <main className="flex flex-1 flex-col">
          {view === 'calendar' && <MonthView />}
          {view === 'assistant' && <AssistantView />}
          {view === 'planner' && <PlannerView />}
        </main>
        <p role="note" aria-label="데이터 저장 안내" className="border-t px-4 py-2 text-center text-xs text-muted-foreground">이 브라우저에 저장돼요. 사이트 데이터를 지우면 기록이 사라지며, 다른 기기와 자동 동기화되지 않아요.</p>
      </div>
      <EventDialog state={dialog} onClose={() => setDialog({ open: false })} onEdit={(id) => setDialog({ open: true, mode: 'edit', eventId: id })} />
    </UiContext.Provider>
  )
}
