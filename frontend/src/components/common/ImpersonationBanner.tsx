import { Eye, X } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useNavigate } from 'react-router-dom'

export default function ImpersonationBanner() {
  const { isImpersonating, user, exitImpersonation } = useAuthStore()
  const navigate = useNavigate()

  if (!isImpersonating) return null

  const handleExit = () => {
    exitImpersonation()
    navigate('/admin/dashboard')
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-[100] bg-amber-500 text-white px-4 py-2 flex items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium shadow-lg flex-wrap">
      <Eye size={16} />
      <span>
        You are viewing as <strong>{user?.full_name}</strong> ({user?.email}) — {user?.role}
      </span>
      <button
        onClick={handleExit}
        className="ml-2 inline-flex items-center gap-1 bg-white/20 hover:bg-white/30 rounded px-3 py-1 text-xs font-bold transition"
      >
        <X size={14} /> Exit Impersonation
      </button>
    </div>
  )
}
