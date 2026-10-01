import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../lib/cn'

export const inputClasses =
  'h-control-md w-full rounded-md border border-border-strong bg-surface px-3 text-body text-ink placeholder:text-ink-subtle ' +
  'focus:border-transparent focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-focus-ring'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid, className, ...rest }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(inputClasses, invalid && 'border-danger', className)} {...rest} />
})

export interface TextFieldProps extends Omit<InputProps, 'invalid'> {
  label: ReactNode
  /** Helper text that explains consequences in plain words. */
  hint?: ReactNode
  /** Error message. Replaces the hint and turns the field red. Say what to do, with the threshold. */
  error?: ReactNode
  optional?: boolean
}

/** Labelled input with a hint line that becomes the error message. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, optional, id, className, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  const hintId = `${inputId}-hint`
  const message = error ?? hint
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-body font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-ink-subtle"> (optional)</span>}
      </label>
      <Input ref={ref} id={inputId} invalid={!!error} aria-describedby={message ? hintId : undefined} {...rest} />
      {message && (
        <span id={hintId} className={cn('text-small', error ? 'text-danger' : 'text-ink-subtle')}>
          {message}
        </span>
      )}
    </div>
  )
})
