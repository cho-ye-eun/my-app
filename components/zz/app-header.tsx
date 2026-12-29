'use client'

import { CalendarDays, ListChecks, MessageCircle, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { resetAll, setTheme, useAppData } from '@/lib/zz/store'
import type { ThemeId, View } from '@/lib/zz/types'
import { Logo } from './logo'
import { useUi } from './ui-context'

const NAV: { id: View; label: string; icon: typeof CalendarDays }[] = [
  { id: 'assistant', label: 'AI 비서', icon: MessageCircle },
  { id: 'calendar', label: '캘린더', icon: CalendarDays },
  { id: 'planner', label: '데일리 플래너', icon: ListChecks },
]

const THEMES: { id: ThemeId; label: string; swatch: string }[] = [
  { id: 'navy', label: '딥 네이비', swatch: 'oklch(0.32 0.07 262)' },
  { id: 'mint', label: '차분한 민트', swatch: 'oklch(0.52 0.09 178)' },
  { id: 'charcoal', label: '차콜', swatch: 'oklch(0.28 0.01 260)' },
]

export function AppHeader() {
  const { view, setView } = useUi()
  const { theme } = useAppData()

  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center gap-4 px-4 md:px-6">
        <button
          type="button"
          onClick={() => setView('calendar')}
          className="flex shrink-0 items-baseline gap-3 rounded-md"
          aria-label="짜줘 홈 (캘린더)"
        >
          <Logo className="text-2xl" />
          <span className="hidden text-xs text-muted-foreground lg:inline">생각나는 대로 말해. 계획은 내가 짤게.</span>
        </button>

        <nav aria-label="주요 메뉴" className="mx-auto hidden md:block">
          <NavTabs view={view} onChange={setView} />
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <div role="radiogroup" aria-label="테마 색상" className="flex items-center gap-1 rounded-full border px-1.5 py-1">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={theme === t.id}
                aria-label={t.label}
                title={t.label}
                onClick={() => setTheme(t.id)}
                className={cn(
                  'size-5 rounded-full ring-offset-2 ring-offset-surface transition',
                  theme === t.id ? 'ring-2 ring-ring' : 'opacity-70 hover:opacity-100',
                )}
                style={{ backgroundColor: t.swatch }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('모든 변경 내용을 지우고 예시 데이터로 되돌릴까요?')) resetAll()
            }}
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="예시 데이터로 초기화"
            title="예시 데이터로 초기화"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>
      </div>
      <nav aria-label="주요 메뉴" className="border-t px-3 py-2 md:hidden">
        <NavTabs view={view} onChange={setView} full />
      </nav>
    </header>
  )
}

function NavTabs({ view, onChange, full }: { view: View; onChange: (v: View) => void; full?: boolean }) {
  return (
    <ul className={cn('flex items-center gap-1 rounded-lg bg-muted p-1', full && 'w-full')}>
      {NAV.map((n) => {
        const active = view === n.id
        const Icon = n.icon
        return (
          <li key={n.id} className={cn(full && 'flex-1')}>
            <button
              type="button"
              onClick={() => onChange(n.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors md:px-4',
                active ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden />
              {n.label}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
