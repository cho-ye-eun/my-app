'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowUp, Info, RotateCcw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildAiContext,
  buildPlanCardFromAi,
  MAX_AI_MESSAGE_LENGTH,
  validateAiPayload,
  type AiChatResponse,
  type AiErrorCode,
  type AiStatusResponse,
} from '@/lib/zz/ai-contract'
import { DEMO_PROMPTS, getDemoReply } from '@/lib/zz/demo-ai'
import { formatMonthDay, todayKey } from '@/lib/zz/date'
import { appendMessage, useAppData } from '@/lib/zz/store'
import { sessionRecordedDate } from '@/lib/zz/presentation'
import type { ChatMessage, PlanContinuation, PlanOption } from '@/lib/zz/types'
import { useUi } from '../ui-context'
import { AssistantSidebar } from './assistant-sidebar'
import { ChatMessageItem, TypingBubble } from './chat-message'

type ChatMode = 'live' | 'demo'

const LIVE_SAMPLE_PROMPTS = [
  '오늘 할 일은 과제 제출이랑 운동인데, 식사와 휴식 포함해서 하루 계획 짜줘.',
  '1월 16일 토익 시험 대비 장기 계획을 A안/B안으로 추천해줘.',
  '미완료 일정을 다음 빈 시간으로 재배치해줘.',
]

function latestActivePlanOption(messages: ChatMessage[]): PlanOption | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const plan = messages[i].plan
    if (!plan || plan.registeredOptionId) continue
    return plan.options.find((opt) => opt.id === plan.selectedId) ?? plan.options[0]
  }
  return undefined
}

interface AiErrorState {
  code: AiErrorCode
  message: string
  retryable: boolean
  sessionId: string
  text: string
  historySnapshot: ChatMessage[]
}

export function AssistantView() {
  const { selectedDate } = useUi()
  const { sessions, activeSessionId, events } = useAppData()
  const session = sessions.find((s) => s.id === activeSessionId) ?? sessions[0]
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null)
  const [statusError, setStatusError] = useState(false)
  const [mode, setMode] = useState<ChatMode>('demo')
  const [aiError, setAiError] = useState<AiErrorState | null>(null)

  const endRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const inFlight = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch('/api/chat', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<AiStatusResponse>) : Promise.reject(new Error('status'))))
      .then((status) => {
        if (cancelled) return
        setAiStatus(status)
        setStatusError(false)
        setMode(status.configured ? 'live' : 'demo')
      })
      .catch(() => {
        if (cancelled) return
        setStatusError(true)
        setMode('demo')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [session?.id, session?.messages.length, pending, aiError])

  if (!session) return null

  async function requestLiveAi(sid: string, text: string, historySnapshot: ChatMessage[]) {
    inFlight.current = true
    setPending(true)
    setAiError(null)
    try {
      const payload = buildAiContext({
        baseDate: selectedDate,
        today: todayKey(),
        message: text,
        events,
        messages: historySnapshot,
        activePlan: latestActivePlanOption(historySnapshot),
      })
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      let body: AiChatResponse
      try {
        body = (await response.json()) as AiChatResponse
      } catch {
        throw new Error('AI 서버 응답을 해석하지 못했어. 잠시 후 다시 시도해 줘.')
      }

      if (!response.ok || !body.ok) {
        const err = !body.ok
          ? body
          : { code: 'UPSTREAM_ERROR' as const, message: 'AI 응답을 받지 못했어. 다시 시도해 줘.', retryable: true }
        if (mountedRef.current) {
          setAiError({
            code: err.code,
            message: err.message,
            retryable: err.retryable,
            sessionId: sid,
            text,
            historySnapshot,
          })
        }
        return
      }

      // Re-validate on client before rendering as a draft/plan/reschedule card (never auto-register to calendar).
      const validated = validateAiPayload(
        {
          intent: body.intent,
          reply: body.reply,
          items: body.items,
          options: body.options,
          continuation: body.continuation,
        },
        payload.events,
      )
      const plan = buildPlanCardFromAi(validated)

      const warningText =
        validated.warnings.length > 0 && (validated.intent === 'draft' || validated.intent === 'reschedule' || validated.intent === 'plan')
          ? `\n\n겹치는 일정이 있어 확인해 줘:\n${validated.warnings.map((w) => `- ${w}`).join('\n')}`
          : ''

      appendMessage(sid, {
        role: 'ai',
        text: `${validated.reply}${warningText}`,
        plan,
        source: 'live',
        intent: validated.intent,
      })
    } catch (error) {
      if (mountedRef.current) {
        setAiError({
          code: 'NETWORK_ERROR',
          message: error instanceof Error && error.message
            ? error.message
            : 'AI 서버에 연결하지 못했어. 일반 캘린더 기능은 계속 사용할 수 있어.',
          retryable: true,
          sessionId: sid,
          text,
          historySnapshot,
        })
      }
    } finally {
      inFlight.current = false
      if (mountedRef.current) setPending(false)
    }
  }

  function send(text: string) {
    const t = text.trim()
    if (!t || pending || inFlight.current) return
    const sid = session.id
    const historySnapshot = [...session.messages]
    if (!appendMessage(sid, { role: 'user', text: t })) return
    setInput('')
    setAiError(null)

    if (mode === 'live') {
      void requestLiveAi(sid, t, historySnapshot)
      return
    }

    inFlight.current = true
    setPending(true)
    timer.current = setTimeout(() => {
      const reply = getDemoReply({ ...session, messages: historySnapshot }, t)
      appendMessage(
        sid,
        { role: 'ai', text: reply.text, plan: reply.plan, source: 'demo' },
        { step: reply.nextStep, title: reply.title },
      )
      inFlight.current = false
      if (mountedRef.current) setPending(false)
    }, 900)
  }

  function retryFailed() {
    if (!aiError || pending || inFlight.current) return
    void requestLiveAi(aiError.sessionId, aiError.text, aiError.historySnapshot)
  }

  function continuePlan(continuation: PlanContinuation) {
    if (mode !== 'live' || pending || inFlight.current) return
    send(`${continuation.nextStartDate}부터 ${continuation.endDate}까지 이전 계획에 이어서 다음 기간 계획을 짜줘.`)
  }

  const demoSuggestion = mode === 'demo' && session.step < DEMO_PROMPTS.length ? DEMO_PROMPTS[session.step] : null
  const activeError = aiError && aiError.sessionId === session.id ? aiError : null
  const liveConnected = Boolean(aiStatus?.configured)

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col md:h-[calc(100dvh-3.5rem)] md:flex-row">
      <aside aria-label="날짜와 대화 기록" className="border-b bg-surface md:w-80 md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0">
        <div className="md:hidden">
          <AssistantSidebar mobile />
        </div>
        <div className="hidden md:block">
          <AssistantSidebar />
        </div>
      </aside>

      <section aria-label="AI 비서 대화" className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b bg-surface/80 px-4 py-2.5 md:px-6">
          <h1 className="min-w-0 truncate text-sm font-semibold">{session.title}</h1>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            선택 날짜 {formatMonthDay(selectedDate)} · 기록 {formatMonthDay(sessionRecordedDate(session))}
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div role="group" aria-label="AI 응답 모드 선택" className="inline-flex rounded-full border bg-muted/60 p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={mode === 'live'}
                disabled={pending}
                onClick={() => { setMode('live'); setAiError(null) }}
                className={cn(
                  'rounded-full px-2.5 py-1 font-medium transition-colors',
                  mode === 'live' ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                실제 AI
              </button>
              <button
                type="button"
                aria-pressed={mode === 'demo'}
                disabled={pending}
                onClick={() => { setMode('demo'); setAiError(null) }}
                className={cn(
                  'rounded-full px-2.5 py-1 font-medium transition-colors',
                  mode === 'demo' ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                시연 모드
              </button>
            </div>

            {mode === 'live' ? (
              <span
                className={cn(
                  'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
                  liveConnected ? 'bg-highlight text-highlight-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                <Sparkles className="size-3.5" aria-hidden />
                {liveConnected ? `실제 AI · ${aiStatus?.model ?? 'Gemini'}` : 'API 키 미설정'}
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-highlight px-2.5 py-1 text-xs font-medium text-highlight-foreground">
                <Info className="size-3.5" aria-hidden />
                {statusError
                  ? '시연 모드 · 서버 확인 실패'
                  : liveConnected
                    ? '시연 모드 · 준비된 답변'
                    : '시연 모드 · 실제 AI 미연결'}
              </span>
            )}
          </div>
        </div>

        {mode === 'live' && (
          <p className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground md:px-6">
            {liveConnected
              ? '실제 AI 모드에서는 입력한 문장, 기준 날짜 전후 관련 일정, 최근 대화 일부가 Google Gemini 서버로 전달돼요. 추출된 일정은 초안으로만 보이며 확인 후에만 캘린더에 등록돼요.'
              : '아직 서버에 GEMINI_API_KEY가 설정되지 않았어요. .env.local에 키를 추가한 뒤 서버를 다시 시작하거나 시연 모드로 체험해 줘. 수동 캘린더와 플래너는 그대로 쓸 수 있어.'}
          </p>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8" aria-live="polite">
          <ol className="mx-auto flex max-w-3xl flex-col gap-5">
            {session.messages.map((m) => (
              <ChatMessageItem
                key={m.id}
                message={m}
                sessionId={session.id}
                onContinuePlan={mode === 'live' ? continuePlan : undefined}
              />
            ))}
            {pending && <TypingBubble />}
          </ol>

          {activeError && (
            <div
              role="alert"
              className="mx-auto mt-4 flex max-w-3xl flex-col gap-2 rounded-2xl border border-destructive/30 bg-surface p-4 text-sm"
            >
              <p className="flex items-start gap-2 font-medium text-foreground">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <span>{activeError.message}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                보낸 요청과 기존 일정·초안은 그대로 유지돼요. 수동 캘린더와 데일리 플래너는 정상적으로 이용할 수 있어요.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {activeError.retryable && (
                  <Button type="button" size="sm" onClick={retryFailed} disabled={pending}>
                    <RotateCcw className="size-3.5" aria-hidden /> 다시 시도
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setInput(activeError.text)
                    setAiError(null)
                  }}
                >
                  입력창으로 가져오기
                </Button>
                {activeError.code === 'MISSING_API_KEY' && (
                  <Button type="button" size="sm" variant="outline" onClick={() => { setMode('demo'); setAiError(null) }}>
                    시연 모드로 전환
                  </Button>
                )}
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        <div className="sticky bottom-0 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-8">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {mode === 'live' && !pending && (
              <div className="flex flex-wrap gap-1.5">
                {LIVE_SAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="max-w-full truncate rounded-full border bg-surface px-3 py-1.5 text-left text-xs text-muted-foreground hover:border-primary hover:text-primary"
                    title={prompt}
                  >
                    예시: {prompt}
                  </button>
                ))}
              </div>
            )}
            {demoSuggestion && !pending && (
              <button
                type="button"
                onClick={() => send(demoSuggestion)}
                className="w-fit max-w-full truncate rounded-full border bg-surface px-3 py-1.5 text-left text-xs text-muted-foreground hover:border-primary hover:text-primary"
                title={demoSuggestion}
              >
                예시 문장: {demoSuggestion}
              </button>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
              className="flex items-end gap-2 rounded-2xl border bg-surface p-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"
            >
              <label htmlFor="chat-input" className="sr-only">
                메시지 입력
              </label>
              <textarea
                id="chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    e.preventDefault()
                    send(input)
                  }
                }}
                rows={1}
                maxLength={MAX_AI_MESSAGE_LENGTH}
                placeholder={
                  mode === 'live'
                    ? '일정 등록, 날짜별 여러 일정, 가벼운 고민을 편하게 말해줘'
                    : '해야 할 일, 목표, 마감일을 편하게 말해줘'
                }
                className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                disabled={!input.trim() || pending}
                aria-label="보내기"
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-opacity',
                  'disabled:opacity-40',
                )}
              >
                <ArrowUp className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  )
}
