import { useEffect, useState } from 'react'
import { Sparkles, X, Play } from 'lucide-react'
import { useTutorialStore } from '../../store/tutorialStore'
import { useAuthStore } from '../../store/authStore'

/** Welcome modal shown before starting the tutorial for first-time users */
export default function TutorialWelcome() {
  const { user } = useAuthStore()
  const { completedTutorials, startTutorial, isActive } = useTutorialStore()
  const [show, setShow] = useState(false)

  const role = user?.role

  useEffect(() => {
    if (role && !completedTutorials[role] && !isActive) {
      const timer = setTimeout(() => setShow(true), 400)
      return () => clearTimeout(timer)
    }
  }, [role, completedTutorials, isActive])

  if (!show || !role) return null

  const roleLabel = role === 'owner' ? 'Owner' : role === 'manager' ? 'Manager' : role === 'admin' ? 'Admin' : 'Worker'

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-tutorial-in">
        {/* Banner */}
        <div className="bg-gradient-to-br from-brand-600 to-brand-700 px-6 py-8 text-center text-white">
          <div className="flex items-center justify-center w-14 h-14 bg-white/20 rounded-2xl mx-auto mb-4">
            <Sparkles size={28} />
          </div>
          <h2 className="text-xl font-bold">Welcome to Shiftkiq!</h2>
          <p className="text-sm text-brand-100 mt-2">
            Let's take a quick tour of your {roleLabel} Portal
          </p>
        </div>

        {/* Content */}
        <div className="px-6 py-5">
          <p className="text-sm text-slate-600 leading-relaxed">
            We'll walk you through the key features so you can get started quickly. 
            The tour takes about a minute and you can skip it anytime.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-slate-600">
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              Navigate using the sidebar and toolbar
            </li>
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              Understand each section's purpose
            </li>
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              Get productive faster
            </li>
          </ul>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            onClick={() => {
              setShow(false)
              useTutorialStore.getState().skipTutorial()
              // Mark as completed so it doesn't show again
              useTutorialStore.setState((s) => ({
                completedTutorials: { ...s.completedTutorials, [role]: true },
              }))
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <X size={16} />
            Skip Tour
          </button>
          <button
            onClick={() => {
              setShow(false)
              startTutorial(role)
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 transition-colors"
          >
            <Play size={16} />
            Start Tour
          </button>
        </div>
      </div>
    </div>
  )
}
