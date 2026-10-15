import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '../lib/cn'

const widths = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl' }

export interface ModalProps {
  open: boolean
  onClose: () => void
  /** Ask the question: "Rebuild a published week?" */
  title: ReactNode
  children: ReactNode
  /** Actions, right-aligned: secondary first, primary last, named after the outcome. */
  footer?: ReactNode
  size?: keyof typeof widths
}

/** Centred dialog. Closes on Esc, the × button or the scrim. Focus moves into it on open. */
export function Modal({ open, onClose, title, children, footer, size = 'md' }: ModalProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    // The scroll container and the centring wrapper are separate so a dialog taller than the screen
    // can still be scrolled to its top (centring inside the scroller would clip it).
    <div className="fixed inset-0 z-50 overflow-y-auto bg-overlay">
      <div className="flex min-h-full items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn('w-full rounded-xl border border-border bg-surface shadow-lg outline-none', widths[size])}
      >
        <div className="flex items-center gap-3 px-6 pb-2 pt-5">
          <h2 id={titleId} className="m-0 text-[17px] font-semibold leading-6">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 ml-auto grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink">
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="px-6 pb-5 text-ink-muted">{children}</div>
        {footer && <div className="flex justify-end gap-2 rounded-b-xl border-t border-border bg-surface-subtle px-6 py-4">{footer}</div>}
      </div>
      </div>
    </div>
  )
}
