'use client'

import { useId, useState } from 'react'

export type RunStep = { key: string; label: string; detail?: string }
export type RunMeta = { ms: number | null; trail: RunStep[]; usedAi?: boolean; note?: string | null }

/**
 * The steps an agent ran, in one quiet line under its name. Closed by
 * default; opening it lists the steps in order, in the same spot the
 * "Thinking" row takes while the answer is still coming.
 */
export function RunTrace({ meta, name }: { meta: RunMeta; name: string }) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const steps = meta.trail
  const running = meta.ms === null

  if (steps.length === 0) return null

  return (
    <div className="oc__run">
      <button
        type="button"
        className="oc__run-line"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${running ? 'Running' : 'Ran'} ${steps.length} ${steps.length === 1 ? 'step' : 'steps'} for ${name}`}
      >
        <span className={open ? 'oc__run-chev oc__run-chev--open' : 'oc__run-chev'} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </span>
        <span>
          {running ? 'Running' : 'Ran'} {steps.length} {steps.length === 1 ? 'step' : 'steps'}
        </span>
      </button>

      {open && (
        <ol className="oc__run-list" id={listId}>
          {steps.map((step, index) => {
            const live = running && index === steps.length - 1
            return (
              <li key={`${step.key}-${index}`} className="oc__run-step">
                <span className={live ? 'oc__run-mark oc__run-mark--live' : 'oc__run-mark'} aria-hidden="true">
                  {live ? (
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                      <path d="M12 3a9 9 0 1 1-6.4 2.6" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
                  )}
                </span>
                <span className="oc__run-name">{step.label}</span>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
