import { Loader2 } from 'lucide-react'

/** Full-area loader while a page's first query resolves. For buttons, use `<Button loading>` from ui. */
export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex h-64 items-center justify-center">
      <Loader2 size={36} className="animate-spin text-primary" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}
