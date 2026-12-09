'use client'

import { useEffect, useState } from 'react'

/**
 * The "working" state: the stages the request really goes through, in order.
 * Each step completes as the turn moves on, then the last one holds while the
 * model is still writing. No fake search, no fake progress bar.
 */
export function Thinking({ label, steps }: { label: string; steps: string[] }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    setStep(0)
    const timer = window.setInterval(() => {
      setStep((current) => (current < steps.length - 1 ? current + 1 : current))
    }, 2600)
    return () => window.clearInterval(timer)
  }, [steps.length, label])

  return (
    <div className="working" role="status" aria-live="polite">
      <div className="working__head">
        <span className="working__orb" aria-hidden="true" />
        <span className="working__label">{label}</span>
        <span className="working__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <ol className="working__steps">
        {steps.map((text, index) => (
          <li
            key={text}
            className={
              index < step ? 'working__step working__step--done' : index === step ? 'working__step working__step--on' : 'working__step'
            }
          >
            <span className="working__mark" aria-hidden="true">
              {index < step ? '✓' : ''}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
