import { Eye, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { Button } from '../../ui'

/**
 * Shown while an admin is viewing the app as someone else. It sits in the normal page flow above the
 * app (not fixed over it), so however many lines it wraps to on a phone it never covers the top bar.
 */
export default function ImpersonationBanner() {
  const { isImpersonating, user, exitImpersonation } = useAuthStore()
  const navigate = useNavigate()

  if (!isImpersonating) return null

  const handleExit = () => {
    exitImpersonation()
    navigate('/admin/dashboard')
  }

  return (
    <div role="status" className="flex items-center gap-3 border-b border-warning-border bg-warning-soft px-4 py-2 text-small text-ink">
      <Eye size={16} className="shrink-0 text-warning" aria-hidden />
      <p className="m-0 min-w-0 flex-1 truncate">
        Viewing as <strong>{user?.full_name}</strong>
        <span className="hidden sm:inline"> ({user?.email}), {user?.role}</span>
      </p>
      <Button variant="secondary" size="sm" icon={X} onClick={handleExit}>
        Exit<span className="hidden sm:inline">&nbsp;impersonation</span>
      </Button>
    </div>
  )
}
