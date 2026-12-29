import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline font-bold tracking-tight text-foreground', className)}>
      짜줘<span className="text-primary">.</span>
    </span>
  )
}
