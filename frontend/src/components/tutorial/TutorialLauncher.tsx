import { HelpCircle } from 'lucide-react'
import { useTutorialStore } from '../../store/tutorialStore'
import { useAuthStore } from '../../store/authStore'

export default function TutorialLauncher() {
  const { user } = useAuthStore()
  const { startTutorial } = useTutorialStore()

  const role = user?.role

  if (!role) return null

  return (
    <button
      onClick={() => startTutorial(role)}
      className="sidebar-link w-full"
      title="Start guided tour"
    >
      <HelpCircle size={18} />
      Guided Tour
    </button>
  )
}
