import { cn } from '@/lib/utils'
import type { AiIntent, ChatMessage, PlanContinuation } from '@/lib/zz/types'
import { PlanCardView } from './plan-card'

const INTENT_LABELS: Record<AiIntent, string> = {
  advice: '상담',
  question: '추가 질문',
  draft: '일정 초안',
  plan: '계획 추천',
  reschedule: '재배치안',
}

function Avatar() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
      짜
    </span>
  )
}

export function ChatMessageItem({
  message,
  sessionId,
  onContinuePlan,
}: {
  message: ChatMessage
  sessionId: string
  onContinuePlan?: (continuation: PlanContinuation) => void
}) {
  const isAi = message.role === 'ai'
  const badgeText =
    message.source === 'live'
      ? `AI 응답${message.intent ? ` · ${INTENT_LABELS[message.intent]}` : ''}`
      : '시연용 답변'
  return (
    <li className={cn('flex gap-3', !isAi && 'justify-end')}>
      {isAi && <Avatar />}
      <div className={cn('flex min-w-0 flex-col gap-2', isAi ? 'flex-1' : 'max-w-[85%] md:max-w-[70%]')}>
        {isAi && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">짜줘 비서</span>
            <span
              className={cn(
                'rounded px-1.5 py-px text-[11px]',
                message.source === 'live' ? 'bg-highlight text-highlight-foreground' : 'bg-muted',
              )}
            >
              {badgeText}
            </span>
          </span>
        )}
        <p
          className={cn(
            'w-fit max-w-full rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
            isAi ? 'rounded-tl-sm border bg-surface' : 'rounded-tr-sm bg-primary text-primary-foreground',
          )}
        >
          <span className="sr-only">{isAi ? '짜줘 비서: ' : '나: '}</span>
          {message.text}
        </p>
        {message.plan && (
          <PlanCardView
            plan={message.plan}
            sessionId={sessionId}
            messageId={message.id}
            onContinuePlan={onContinuePlan}
          />
        )}
      </div>
    </li>
  )
}

export function TypingBubble() {
  return (
    <li className="flex gap-3">
      <Avatar />
      <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border bg-surface px-4 py-3 text-sm text-muted-foreground" role="status" aria-live="polite">
        <span className="flex items-center gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </span>
        <span>일정을 확인하고 있어요.</span>
      </div>
    </li>
  )
}
