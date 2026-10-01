import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonStyleOptions {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Square button with no label; pass `aria-label`. */
  iconOnly?: boolean
  /** Full width. */
  block?: boolean
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'bg-surface text-ink border border-border-strong hover:bg-surface-subtle',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink',
  danger: 'bg-danger-solid text-on-danger hover:brightness-95',
}
const sizes: Record<ButtonSize, string> = {
  sm: 'h-control-sm px-3 text-small font-medium gap-2 rounded-md',
  md: 'h-control-md px-4 text-body font-medium gap-2 rounded-md',
  lg: 'h-control-lg px-6 text-[15px] leading-5 font-semibold gap-2 rounded-lg',
}
const squares: Record<ButtonSize, string> = { sm: 'w-control-sm px-0', md: 'w-control-md px-0', lg: 'w-control-lg px-0' }

/** Class string for a button look — use on <a> or a router <Link> that should look like a button. */
export function buttonClasses({ variant = 'primary', size = 'md', iconOnly, block }: ButtonStyleOptions = {}): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap no-underline transition-colors duration-150 ease-out',
    'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    variants[variant],
    sizes[size],
    iconOnly && squares[size],
    block && 'w-full',
  )
}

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
