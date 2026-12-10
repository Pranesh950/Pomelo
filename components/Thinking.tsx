'use client'

import { useEffect, useState } from 'react'

/**
 * The waiting state, in the shape of a chat "Thinking" row: a turning spark,
 * a shimmering label and the stage the request is on. The status text is the
 * real stage, so a screen reader hears progress, not decoration.
 */
export function Thinking({ label, steps }: { label?: string; steps: string[] }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    setStep(0)
    const timer = window.setInterval(() => {
      setStep((current) => (current < steps.length - 1 ? current + 1 : current))
    }, 2600)
    return () => window.clearInterval(timer)
  }, [steps.length, label])

  return (
    <div className="chat__wait">
      {label && <p className="chat__wait-label">{label}</p>}
      <p className="chat__wait-row" aria-hidden="true">
        <span className="chat__wait-spark">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
            <path d="M12 1.6l2 6.2 6.4 2-6.4 2-2 6.2-2-6.2-6.4-2 6.4-2z" />
          </svg>
        </span>
        <span className="chat__wait-shine">Thinking</span>
        <span className="chat__wait-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="chat__wait-step">{steps[step]}</span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {steps[step]}
      </p>
    </div>
  )
}
