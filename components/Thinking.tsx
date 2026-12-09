'use client'

import { useEffect, useState } from 'react'

/**
 * The waiting state: the stages the request really goes through, in order.
 * The current step is named, so no spinner and no bouncing dots.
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
      <p className="sr-only" role="status" aria-live="polite">
        {steps[step]}
      </p>
      <ol className="chat__steps" aria-hidden="true">
        {steps.map((text, index) => (
          <li
            key={text}
            className={index < step ? 'is-done' : index === step ? 'is-on' : undefined}
          >
            <span className="chat__step-mark">{index < step ? '\u2713' : ''}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
