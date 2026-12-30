import { CalendarError, moveEvent, normalizeEvent, normalizePlanItem, planItemTimeKind, validateConflicts, type WriteOptions } from './calendar'
import { createDataStore, type StorageLike } from './data-store'
import { todayKey, uid } from './date'
import { newSession } from './seed'
import type { AppData, CalEvent, ChatMessage, PlanCard, PlanItem, PrepItem, Task, ThemeId } from './types'

export function createPlannerStore(storage: () => StorageLike, initial: () => AppData) {
  const base = createDataStore(storage, initial)
  const update = base.update

  function setTaskDone(state: AppData, id: string, done: boolean): AppData {
    return { ...state, tasks: state.tasks.map((task) => task.id === id ? { ...task, done } : task), events: state.events.map((event) => event.taskId === id ? { ...event, done } : event) }
  }
  function mapPlan(state: AppData, sessionId: string, messageId: string, transform: (plan: PlanCard) => PlanCard): AppData {
    return { ...state, sessions: state.sessions.map((session) => session.id !== sessionId ? session : {
      ...session, messages: session.messages.map((message) => message.id === messageId && message.plan ? { ...message, plan: transform(message.plan) } : message),
    }) }
  }

  return {
    ...base,
    addEvent(input: Omit<CalEvent, 'id'>, options: WriteOptions = {}): CalEvent | null {
      let event: CalEvent | null = null
      const saved = update((state) => {
        event = normalizeEvent({ ...input, id: uid('e') })
        if (event.taskId) {
          const task = state.tasks.find((item) => item.id === event!.taskId)
          if (!task) throw new CalendarError('연결할 할 일을 찾지 못했어요.')
          if (state.events.some((item) => item.taskId === event!.taskId)) throw new CalendarError('이미 시간표에 연결된 할 일이에요.')
          event.done = task.done
        }
        validateConflicts([event], state.events, options)
        return { ...state, events: [...state.events, event] }
      })
      return saved ? event : null
    },
    updateEvent(id: string, patch: Partial<CalEvent>, options: WriteOptions = {}): boolean {
      return update((state) => {
        const original = state.events.find((event) => event.id === id)
        if (!original) throw new CalendarError('수정할 일정을 찾지 못했어요.')
        const scheduleChanged = (['start', 'end', 'startTime', 'endTime', 'timeKind'] as const).some((key) => key in patch && patch[key] !== original[key])
        const event = scheduleChanged ? normalizeEvent({ ...original, ...patch, id }) : { ...original, ...patch, id }
        if (!event.title.trim()) throw new CalendarError('일정 제목을 입력해 주세요.')
        if (scheduleChanged) validateConflicts([event], state.events.filter((item) => item.id !== id), options)
        let next = { ...state, events: state.events.map((item) => item.id === id ? event : item) }
        if (event.taskId) {
          const task = state.tasks.find((item) => item.id === event.taskId)
          if (!task) throw new CalendarError('연결할 할 일을 찾지 못했어요.')
          next = setTaskDone(next, task.id, patch.done ?? task.done)
          next.tasks = next.tasks.map((item) => item.id === task.id ? { ...item, title: event.title, date: event.start } : item)
        }
        return next
      })
    },
    deleteEvent(id: string) { return update((state) => ({ ...state, events: state.events.filter((event) => event.id !== id) })) },
    setEventDone(id: string, done: boolean) {
      return update((state) => {
        const event = state.events.find((item) => item.id === id)
        if (!event) throw new CalendarError('완료 처리할 일정을 찾지 못했어요.')
        return event.taskId ? setTaskDone(state, event.taskId, done) : { ...state, events: state.events.map((item) => item.id === id ? { ...item, done } : item) }
      })
    },
    addTask(date: string, title: string): Task | null {
      const task = { id: uid('t'), date, title: title.trim(), done: false }
      return update((state) => ({ ...state, tasks: [...state.tasks, task] })) ? task : null
    },
    updateTask(id: string, patch: Partial<Task>, options: WriteOptions = {}) {
      return update((state) => {
        const original = state.tasks.find((task) => task.id === id)
        if (!original) throw new CalendarError('수정할 할 일을 찾지 못했어요.')
        const task = { ...original, ...patch, id }
        const events = state.events.map((event) => {
          if (event.taskId !== id) return event
          const moved = patch.date === undefined ? event : moveEvent(event, task.date)
          return { ...moved, title: task.title, done: task.done }
        })
        if (patch.date !== undefined) validateConflicts(events.filter((event) => event.taskId === id), events.filter((event) => event.taskId !== id), options)
        return { ...state, tasks: state.tasks.map((item) => item.id === id ? task : item), events }
      })
    },
    toggleTask(id: string) {
      return update((state) => {
        const task = state.tasks.find((item) => item.id === id)
        if (!task) throw new CalendarError('완료 처리할 할 일을 찾지 못했어요.')
        return setTaskDone(state, id, !task.done)
      })
    },
    deleteTask(id: string) {
      return update((state) => ({ ...state, tasks: state.tasks.filter((task) => task.id !== id), events: state.events.map((event) => event.taskId === id ? { ...event, taskId: undefined } : event) }))
    },
    addPrep(date: string, text: string) {
      const prep: PrepItem = { id: uid('p'), date, text, done: false, source: 'user' }
      return update((state) => ({ ...state, preps: [...state.preps, prep] }))
    },
    updatePrep(id: string, patch: Partial<PrepItem>) { return update((state) => ({ ...state, preps: state.preps.map((prep) => prep.id === id ? { ...prep, ...patch, id } : prep) })) },
    deletePrep(id: string) { return update((state) => ({ ...state, preps: state.preps.filter((prep) => prep.id !== id) })) },
    setMemo(date: string, text: string) { return update((state) => ({ ...state, memos: { ...state.memos, [date]: text } })) },
    startSession(date: string) {
      const session = newSession(date)
      return update((state) => ({ ...state, sessions: [session, ...state.sessions], activeSessionId: session.id })) ? session : null
    },
    openSession(id: string) { return update((state) => ({ ...state, activeSessionId: id })) },
    deleteSession(id: string) {
      return update((state) => {
        let sessions = state.sessions.filter((session) => session.id !== id)
        if (!sessions.length) sessions = [newSession(state.sessions.find((session) => session.id === id)?.date ?? todayKey())]
        return { ...state, sessions, activeSessionId: state.activeSessionId === id ? sessions[0].id : state.activeSessionId }
      })
    },
    appendMessage(sessionId: string, input: Omit<ChatMessage, 'id' | 'createdAt'>, patch?: { step?: number; title?: string }) {
      const message = { ...input, id: uid('m'), createdAt: Date.now() }
      return update((state) => ({ ...state, sessions: state.sessions.map((session) => session.id !== sessionId ? session : {
        ...session, messages: [...session.messages, message], step: patch?.step ?? session.step,
        title: patch?.title ?? (session.title === '새 대화' && input.role === 'user' ? input.text.slice(0, 18) : session.title),
      }) }))
    },
    selectPlanOption(sessionId: string, messageId: string, optionId: string) {
      return update((state) => mapPlan(state, sessionId, messageId, (plan) => plan.registeredOptionId ? plan : { ...plan, selectedId: optionId }))
    },
    savePlanItems(sessionId: string, messageId: string, optionId: string, items: PlanItem[]) {
      return update((state) => {
        if (!items.length) throw new CalendarError('일정이 최소 1개는 있어야 해요.')
        const normalized = items.map(normalizePlanItem)
        return mapPlan(state, sessionId, messageId, (plan) => plan.registeredOptionId ? plan : {
          ...plan, options: plan.options.map((option) => option.id === optionId ? { ...option, items: normalized } : option),
        })
      })
    },
    registerPlan(sessionId: string, messageId: string, options: WriteOptions = {}): number {
      let count = 0
      const saved = update((state) => {
        const plan = state.sessions.find((session) => session.id === sessionId)?.messages.find((message) => message.id === messageId)?.plan
        if (!plan || plan.registeredOptionId) return state
        const option = plan.options.find((item) => item.id === plan.selectedId)
        if (!option || !option.items.length) throw new CalendarError('등록할 계획을 확인해 주세요.')
        const planKey = `${plan.id}:${option.id}`
        if (state.events.some((event) => event.planKey === planKey)) return state
        const items = option.items.map(normalizePlanItem)
        const updatedIds = new Set<string>()
        const nextEvents = items.map((item) => {
          const kind = planItemTimeKind(item)
          if (item.sourceEventId) {
            const original = state.events.find((entry) => entry.id === item.sourceEventId)
            if (!original) throw new CalendarError(`재배치할 기존 일정(“${item.title}”)을 찾지 못했어요.`)
            if (original.fixed) throw new CalendarError(`고정 일정(“${original.title}”)은 재배치할 수 없어요.`)
            if (original.done) throw new CalendarError(`완료된 일정(“${original.title}”)은 재배치할 수 없어요.`)
            if (updatedIds.has(original.id)) throw new CalendarError(`같은 일정(“${original.title}”)이 중복으로 포함돼 있어요.`)
            updatedIds.add(original.id)
            return normalizeEvent({
              ...original,
              title: item.title,
              category: item.category,
              details: item.details || undefined,
              start: item.date,
              end: item.endDate ?? item.date,
              timeKind: kind,
              startTime: kind === 'timed' ? item.startTime : undefined,
              endTime: kind === 'timed' ? item.endTime : undefined,
              planKey,
            })
          }
          return normalizeEvent({
            ...item,
            id: uid('e'),
            start: item.date,
            end: item.endDate ?? item.date,
            timeKind: kind,
            startTime: kind === 'timed' ? item.startTime : undefined,
            endTime: kind === 'timed' ? item.endTime : undefined,
            planKey,
          })
        })
        const remainingExisting = state.events.filter((entry) => !updatedIds.has(entry.id))
        validateConflicts(nextEvents, remainingExisting, options)
        count = nextEvents.length
        const updatedById = new Map(nextEvents.filter((entry) => updatedIds.has(entry.id)).map((entry) => [entry.id, entry]))
        const createdEvents = nextEvents.filter((entry) => !updatedIds.has(entry.id))
        let mergedEvents = state.events.map((entry) => updatedById.get(entry.id) ?? entry)
        mergedEvents = [...mergedEvents, ...createdEvents]
        let mergedTasks = state.tasks
        for (const updated of updatedById.values()) {
          if (!updated.taskId) continue
          mergedTasks = mergedTasks.map((task) =>
            task.id === updated.taskId ? { ...task, title: updated.title, date: updated.start } : task,
          )
        }
        const next = mapPlan(state, sessionId, messageId, (current) => ({ ...current, registeredOptionId: option.id, options: current.options.map((entry) => entry.id === option.id ? { ...entry, items } : entry) }))
        return { ...next, events: mergedEvents, tasks: mergedTasks }
      })
      return saved ? count : 0
    },
    setTheme(theme: ThemeId) { return update((state) => ({ ...state, theme })) },
    resetAll() { return update(() => initial()) },
  }
}
