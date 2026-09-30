import { useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { X, ChevronLeft, ChevronRight, SkipForward } from 'lucide-react'
import { useTutorialStore } from '../../store/tutorialStore'
import { getStepsForRole } from './TutorialSteps'

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export default function TutorialOverlay() {
  const { isActive, currentStep, activeRole, nextStep, prevStep, skipTutorial, completeTutorial } =
    useTutorialStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [targetRect, setTargetRect] = useState<Rect | null>(null)
  const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({})
  const [isTransitioning, setIsTransitioning] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)

  const steps = activeRole ? getStepsForRole(activeRole) : []
  const step = steps[currentStep]
  const isLastStep = currentStep === steps.length - 1
  const isFirstStep = currentStep === 0

  const measureTarget = useCallback(() => {
    if (!step) return
    const el = document.querySelector(step.target)
    if (!el) {
      setTargetRect(null)
      return
    }
    const rect = el.getBoundingClientRect()
    const padding = 6
    setTargetRect({
      top: rect.top - padding,
      left: rect.left - padding,
      width: rect.width + padding * 2,
      height: rect.height + padding * 2,
    })
  }, [step])

  // Calculate tooltip position after render using actual measured height
  useLayoutEffect(() => {
    if (!targetRect || !step) return

    // Double rAF ensures the tooltip has painted and we can measure its real height
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => {
        const tooltipEl = tooltipRef.current
        const tooltipWidth = 320
        const tooltipHeight = tooltipEl ? tooltipEl.offsetHeight : 180
        const gap = 12
        const placement = step.placement ?? 'right'

        let top = 0
        let left = 0

        switch (placement) {
          case 'right':
            top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2
            left = targetRect.left + targetRect.width + gap
            break
          case 'left':
            top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2
            left = targetRect.left - tooltipWidth - gap
            break
          case 'bottom':
            top = targetRect.top + targetRect.height + gap
            left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2
            break
          case 'top':
            top = targetRect.top - tooltipHeight - gap
            left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2
            break
        }

        // Keep tooltip in viewport
        top = Math.max(12, Math.min(top, window.innerHeight - tooltipHeight - 12))
        left = Math.max(12, Math.min(left, window.innerWidth - tooltipWidth - 12))

        setTooltipStyle({ top, left, width: tooltipWidth })
      })
      return () => cancelAnimationFrame(raf2)
    })

    return () => cancelAnimationFrame(raf1)
  }, [targetRect, step, currentStep])

  // Navigate to route if step requires it
  useEffect(() => {
    if (!step?.route || !isActive) return
    if (location.pathname !== step.route) {
      setIsTransitioning(true)
      navigate(step.route)
    }
  }, [step, isActive, location.pathname, navigate])

  // Measure target on step change, route change, or resize
  useEffect(() => {
    if (!isActive || !step) return

    // Small delay to allow DOM to settle after navigation
    const timer = setTimeout(() => {
      measureTarget()
      setIsTransitioning(false)
    }, 150)

    const handleResize = () => measureTarget()
    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleResize, true)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleResize, true)
    }
  }, [isActive, step, currentStep, location.pathname, measureTarget])

  // Keyboard navigation
  useEffect(() => {
    if (!isActive) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipTutorial()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (isLastStep) completeTutorial()
        else nextStep()
      } else if (e.key === 'ArrowLeft' && !isFirstStep) {
        prevStep()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isActive, isLastStep, isFirstStep, nextStep, prevStep, skipTutorial, completeTutorial])

  if (!isActive || !step) return null

  return (
    <div ref={overlayRef} className="fixed inset-0 z-[9999]" style={{ pointerEvents: 'none' }}>
      {/* Semi-transparent overlay with spotlight cutout */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{ pointerEvents: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <defs>
          <mask id="tutorial-spotlight-mask">
            <rect width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="8"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.65)"
          mask="url(#tutorial-spotlight-mask)"
        />
      </svg>

      {/* Spotlight ring around target */}
      {targetRect && (
        <div
          className="absolute rounded-lg ring-2 ring-brand-400 ring-offset-2 ring-offset-transparent transition-all duration-300 ease-out"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            pointerEvents: 'none',
            boxShadow: '0 0 0 4px rgba(99, 102, 241, 0.2)',
          }}
        />
      )}

      {/* Tooltip */}
      {!isTransitioning && (
        <div
          ref={tooltipRef}
          className="absolute bg-white rounded-xl shadow-2xl border border-slate-200 p-0 overflow-hidden transition-all duration-300 ease-out animate-tutorial-in"
          style={{ ...tooltipStyle, pointerEvents: 'auto' }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-brand-600 text-white">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-6 h-6 bg-white/20 rounded-full text-xs font-bold">
                {currentStep + 1}
              </div>
              <span className="text-sm font-semibold">{step.title}</span>
            </div>
            <button
              onClick={skipTutorial}
              className="p-1 hover:bg-white/20 rounded-md transition-colors"
              title="Close tutorial"
            >
              <X size={16} />
            </button>
          </div>

          {/* Content */}
          <div className="px-4 py-3">
            <p className="text-sm text-slate-600 leading-relaxed">{step.content}</p>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              {steps.map((_, i) => (
                <div
                  key={i}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i === currentStep ? 'bg-brand-600' : i < currentStep ? 'bg-brand-300' : 'bg-slate-300'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              {!isFirstStep && (
                <button
                  onClick={prevStep}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <ChevronLeft size={14} />
                  Back
                </button>
              )}
              {!isLastStep && (
                <button
                  onClick={skipTutorial}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <SkipForward size={14} />
                  Skip
                </button>
              )}
              <button
                onClick={isLastStep ? completeTutorial : nextStep}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-brand-600 text-white rounded-md hover:bg-brand-700 transition-colors"
              >
                {isLastStep ? 'Finish' : 'Next'}
                {!isLastStep && <ChevronRight size={14} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
