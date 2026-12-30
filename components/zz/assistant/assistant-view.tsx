'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DEMO_PROMPTS, getDemoReply } from '@/lib/zz/demo-ai'
import { formatMonthDay } from '@/lib/zz/date'
import { appendMessage, useAppData } from '@/lib/zz/store'
import { sessionRecordedDate } from '@/lib/zz/presentation'
import { useUi } from '../ui-context'
import { AssistantSidebar } from './assistant-sidebar'
import { ChatMessageItem, TypingBubble } from './chat-message'

export function AssistantView() {
  const { selectedDate } = useUi()
  const { sessions, activeSessionId } = useAppData()
  const session = sessions.find((s) => s.id === activeSessionId) ?? sessions[0]
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [session?.id, session?.messages.length, pending])

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!session) return null

  function send(text: string) {
    const t = text.trim()
    if (!t || pending) return
    const sid = session.id
    if (!appendMessage(sid, { role: 'user', text: t })) return
    setInput('')
    setPending(true)
    timer.current = setTimeout(() => {
      const reply = getDemoReply({ ...session, messages: [...session.messages] }, t)
      appendMessage(sid, { role: 'ai', text: reply.text, plan: reply.plan }, { step: reply.nextStep, title: reply.title })
      setPending(false)
    }, 900)
  }

  const suggestion = session.step < DEMO_PROMPTS.length ? DEMO_PROMPTS[session.step] : null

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
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">선택 날짜 {formatMonthDay(selectedDate)} · 기록 {formatMonthDay(sessionRecordedDate(session))}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-highlight px-2.5 py-1 text-xs font-medium text-highlight-foreground">
            <Info className="size-3.5" aria-hidden /> 시연 모드 · 준비된 답변
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8" aria-live="polite">
          <ol className="mx-auto flex max-w-3xl flex-col gap-5">
            {session.messages.map((m) => (
              <ChatMessageItem key={m.id} message={m} sessionId={session.id} />
            ))}
            {pending && <TypingBubble />}
          </ol>
          <div ref={endRef} />
        </div>

        <div className="sticky bottom-0 border-t bg-background px-4 pt-3 pb-4 md:px-8">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {suggestion && !pending && (
              <button
                type="button"
                onClick={() => send(suggestion)}
                className="w-fit max-w-full truncate rounded-full border bg-surface px-3 py-1.5 text-left text-xs text-muted-foreground hover:border-primary hover:text-primary"
                title={suggestion}
              >
                예시 문장: {suggestion}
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
                maxLength={500}
                placeholder="해야 할 일, 목표, 마감일을 편하게 말해줘"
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
