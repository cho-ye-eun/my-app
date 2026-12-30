'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'

const isComposing = (e: React.KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229

export function InlineAdd({ placeholder, icon, onAdd }: { placeholder: string; icon: React.ReactNode; onAdd: (v: string) => unknown }) {
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const v = value.trim()
        if (!v) return
        const result = onAdd(v)
        if (result !== false && result !== null) setValue('')
      }}
      className="flex items-center gap-2 rounded-lg border bg-background px-2.5 focus-within:border-ring"
    >
      <span className="text-muted-foreground">{icon}</span>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && isComposing(e)) e.preventDefault()
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={80}
        className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      {value.trim() && (
        <button type="submit" className="text-xs font-medium text-primary">
          추가
        </button>
      )}
    </form>
  )
}

export function InlineEdit({ initial, label, onSave, onCancel }: { initial: string; label: string; onSave: (v: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onSave(value.trim())
      }}
      className="flex items-center gap-1"
    >
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && isComposing(e)) e.preventDefault()
          if (e.key === 'Escape') onCancel()
        }}
        aria-label={label}
        maxLength={80}
        className="h-8 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus:border-ring"
      />
      <button type="submit" aria-label="저장" className="flex size-8 items-center justify-center rounded-md text-primary hover:bg-highlight">
        <Check className="size-4" />
      </button>
      <button type="button" onClick={onCancel} aria-label="취소" className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent">
        <X className="size-4" />
      </button>
    </form>
  )
}
