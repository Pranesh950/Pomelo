'use client'

import { useEffect, useState } from 'react'

/**
 * The room's "working" state: a moving level meter plus the step the agent is
 * on. The step list is honest — these are the stages the request really goes
 * through, not decoration.
 */
export function Thinking({ label, steps }: { label: string; steps: string[] }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    setStep(0)
    const timer = window.setInterval(() => {
      setStep((current) => (current + 1) % steps.length)
    }, 2200)
    return () => window.clearInterval(timer)
  }, [steps.length, label])

  return (
    <div className="thinking" role="status" aria-live="polite">
      <span className="thinking__meter" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="thinking__text">
        {label}
        <span className="thinking__step">{steps[step]}</span>
      </span>
    </div>
  )
}
