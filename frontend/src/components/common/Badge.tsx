import { cn, statusColor } from '../../lib/utils'

interface BadgeProps {
  status: string
  className?: string
}

export default function Badge({ status, className }: BadgeProps) {
  return (
    <span className={cn('badge', statusColor(status), className)}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

export function ColorDot({ color }: { color: string }) {
  return (
    <span
      className="inline-block w-2.5 h-2.5 rounded-full"
      style={{ backgroundColor: color }}
    />
  )
}
