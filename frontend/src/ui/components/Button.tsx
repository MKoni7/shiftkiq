import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'
import { buttonClasses, type ButtonStyleOptions } from './buttonStyles'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleOptions {
  /** Lucide icon shown before the label (16px). */
  icon?: LucideIcon
  /** Shows a spinner and disables the button. Change the label to "Building…", "Publishing…". */
  loading?: boolean
}

/**
 * One `primary` per screen for the next step (Build schedule, Publish, Apply 2 changes, Clock in).
 * `secondary` for safe alternatives, `ghost` for low-weight actions, `danger` only for irreversible ones.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size = 'md', iconOnly, block, icon: Icon, loading, disabled, className, children, type = 'button', ...rest },
  ref,
) {
  const iconSize = size === 'lg' ? 18 : 16
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(buttonClasses({ variant, size, iconOnly, block }), className)}
      {...rest}
    >
      {loading ? <Loader2 size={iconSize} className="animate-spin" aria-hidden /> : Icon ? <Icon size={iconSize} aria-hidden /> : null}
      {children}
    </button>
  )
})
