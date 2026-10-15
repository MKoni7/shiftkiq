import toast from 'react-hot-toast'
import { AlertCircle, Check, type LucideIcon } from 'lucide-react'
import { Toast } from '../ui'

interface ShowToastOptions {
  icon?: LucideIcon
  /** e.g. { label: 'Undo', onClick: undo } for anything reversible. */
  action?: { label: string; onClick: () => void }
  duration?: number
}

/** Design-system Toast via react-hot-toast. Errors that need action belong in a Callout, not here. */
export function showToast(message: string, { icon = Check, action, duration }: ShowToastOptions = {}) {
  return toast.custom(
    (t) => (
      <Toast
        message={message}
        icon={icon}
        action={action && { label: action.label, onClick: () => { toast.dismiss(t.id); action.onClick() } }}
      />
    ),
    { duration: duration ?? (action ? 8000 : 4000) },
  )
}

/** Short-lived failure notice for background actions; keep the text actionable. */
export function showErrorToast(message: string) {
  return showToast(message, { icon: AlertCircle, duration: 6000 })
}
