import { Check, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

export interface ToastProps {
  /** What happened, with the count: "2 shifts updated". */
  message: string
  icon?: LucideIcon
  action?: { label: string; onClick: () => void }
  className?: string
}

/**
 * Brief confirmation. Offer Undo for anything reversible. Errors that need action go in a Callout.
 * To use with react-hot-toast: toast.custom(() => <Toast … />).
 */
export function Toast({ message, icon: Icon = Check, action, className }: ToastProps) {
  return (
    <div role="status" className={cn('inline-flex items-center gap-3 rounded-md bg-surface-inverse px-4 py-2.5 text-body font-medium text-ink-inverse shadow-lg', className)}>
      <Icon size={16} aria-hidden />
      {message}
      {action && (
        <button type="button" onClick={action.onClick} className="ml-2 font-semibold underline underline-offset-[3px]">
          {action.label}
        </button>
      )}
    </div>
  )
}
