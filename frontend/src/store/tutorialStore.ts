import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface TutorialStep {
  /** CSS selector or data-tutorial attribute value to highlight */
  target: string
  /** Title shown in tooltip */
  title: string
  /** Description shown in tooltip */
  content: string
  /** Which page/route this step should be shown on (optional - if set, will navigate) */
  route?: string
  /** Placement of tooltip relative to target */
  placement?: 'top' | 'bottom' | 'left' | 'right'
}

interface TutorialState {
  /** Whether a tutorial is currently active */
  isActive: boolean
  /** Current step index */
  currentStep: number
  /** The active role tutorial being shown */
  activeRole: string | null
  /** Set of completed tutorial role keys */
  completedTutorials: Record<string, boolean>

  startTutorial: (role: string) => void
  nextStep: () => void
  prevStep: () => void
  skipTutorial: () => void
  completeTutorial: () => void
  resetTutorial: (role: string) => void
  resetAll: () => void
}

export const useTutorialStore = create<TutorialState>()(
  persist(
    (set, get) => ({
      isActive: false,
      currentStep: 0,
      activeRole: null,
      completedTutorials: {},

      startTutorial: (role) => {
        set({ isActive: true, currentStep: 0, activeRole: role })
      },

      nextStep: () => {
        set((s) => ({ currentStep: s.currentStep + 1 }))
      },

      prevStep: () => {
        set((s) => ({ currentStep: Math.max(0, s.currentStep - 1) }))
      },

      skipTutorial: () => {
        const { activeRole } = get()
        if (activeRole) {
          set((s) => ({
            isActive: false,
            currentStep: 0,
            activeRole: null,
            completedTutorials: { ...s.completedTutorials, [activeRole]: true },
          }))
        }
      },

      completeTutorial: () => {
        const { activeRole } = get()
        if (activeRole) {
          set((s) => ({
            isActive: false,
            currentStep: 0,
            activeRole: null,
            completedTutorials: { ...s.completedTutorials, [activeRole]: true },
          }))
        }
      },

      resetTutorial: (role) => {
        set((s) => {
          const updated = { ...s.completedTutorials }
          delete updated[role]
          return { completedTutorials: updated }
        })
      },

      resetAll: () => {
        set({ completedTutorials: {}, isActive: false, currentStep: 0, activeRole: null })
      },
    }),
    {
      name: 'worksync-tutorial',
      partialize: (state) => ({
        completedTutorials: state.completedTutorials,
      }),
    },
  ),
)
