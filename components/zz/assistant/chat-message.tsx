import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/lib/zz/types'
import { PlanCardView } from './plan-card'

function Avatar() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
      짜
    </span>
  )
}

export function ChatMessageItem({ message, sessionId }: { message: ChatMessage; sessionId: string }) {
  const isAi = message.role === 'ai'
  return (
    <li className={cn('flex gap-3', !isAi && 'justify-end')}>
      {isAi && <Avatar />}
      <div className={cn('flex min-w-0 flex-col gap-2', isAi ? 'flex-1' : 'max-w-[85%] md:max-w-[70%]')}>
        {isAi && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">짜줘 비서</span>
            <span className="rounded bg-muted px-1.5 py-px text-[11px]">시연용 답변</span>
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
        {message.plan && <PlanCardView plan={message.plan} sessionId={sessionId} messageId={message.id} />}
      </div>
    </li>
  )
}

export function TypingBubble() {
  return (
    <li className="flex gap-3">
      <Avatar />
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border bg-surface px-4 py-3.5" role="status" aria-label="답변 작성 중">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
    </li>
  )
}
