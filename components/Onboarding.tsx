'use client'

import { useEffect, useRef, useState } from 'react'
import { EMPTY_PROFILE, type OfficeProfile, type OfficeProfileData } from '@/lib/profile'

type Props = {
  mode: 'first' | 'edit'
  initial: OfficeProfileData | null
  company: string
  onClose: () => void
  onSaved: (profile: OfficeProfileData) => void
}

export type IconName =
  | 'app'
  | 'store'
  | 'bolt'
  | 'bag'
  | 'agency'
  | 'users'
  | 'team'
  | 'code'
  | 'cart'
  | 'heart'
  | 'building'
  | 'bulb'
  | 'rocket'
  | 'userplus'
  | 'trend'
  | 'flag'
  | 'coin'
  | 'globe'
  | 'refresh'
  | 'star'

export type Option = { label: string; value?: string; icon?: IconName }

/** Also used by /start, where sign-up begins with the same picks. */
export function Icon({ name }: { name: IconName }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  switch (name) {
    case 'app':
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
      )
    case 'store':
      return (
        <svg {...common}>
          <path d="M4 9.5V20h16V9.5" />
          <path d="M3 9.5 5 4h14l2 5.5a3 3 0 0 1-5.4 2 3 3 0 0 1-5.2 0 3 3 0 0 1-5.4-2Z" />
          <path d="M9.5 20v-5h5v5" />
        </svg>
      )
    case 'bolt':
      return (
        <svg {...common}>
          <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8Z" />
        </svg>
      )
    case 'bag':
      return (
        <svg {...common}>
          <path d="M5 8h14l-1 12H6L5 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
      )
    case 'agency':
      return (
        <svg {...common}>
          <rect x="3" y="7" width="18" height="12" rx="2" />
          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18" />
        </svg>
      )
    case 'users':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
          <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14.4a5.5 5.5 0 0 1 3.5 5" />
        </svg>
      )
    case 'team':
      return (
        <svg {...common}>
          <circle cx="12" cy="7" r="3.2" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      )
    case 'code':
      return (
        <svg {...common}>
          <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
        </svg>
      )
    case 'cart':
      return (
        <svg {...common}>
          <circle cx="9.5" cy="20" r="1.2" />
          <circle cx="18" cy="20" r="1.2" />
          <path d="M2.5 3h2.2l2.4 12h11.3l1.9-8H6" />
        </svg>
      )
    case 'heart':
      return (
        <svg {...common}>
          <path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />
        </svg>
      )
    case 'building':
      return (
        <svg {...common}>
          <rect x="4" y="3.5" width="11" height="17" rx="1.5" />
          <path d="M15 9h5v11.5h-5M7.5 7.5h4M7.5 11h4M7.5 14.5h4M7.5 18h4" />
        </svg>
      )
    case 'bulb':
      return (
        <svg {...common}>
          <path d="M9 17h6M10 20h4" />
          <path d="M12 3a6 6 0 0 1 3.6 10.8c-.6.5-.9 1.2-.9 2H9.3c0-.8-.3-1.5-.9-2A6 6 0 0 1 12 3Z" />
        </svg>
      )
    case 'rocket':
      return (
        <svg {...common}>
          <path d="M14 4c3-.5 6 .5 6 .5s1 3 .5 6c-.7 4.2-4.3 6.9-7 8l-3.5-3.5c1.1-2.7 3.8-6.3 8-7Z" />
          <path d="M9 15l-2 2M7 13l-3 1 2 2 2 2 1-3M14 9.5h.01" />
          <path d="M5.5 18.5c-.8.8-1 2.5-1 2.5s1.7-.2 2.5-1" />
        </svg>
      )
    case 'userplus':
      return (
        <svg {...common}>
          <circle cx="9.5" cy="8" r="3.2" />
          <path d="M3 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" />
        </svg>
      )
    case 'trend':
      return (
        <svg {...common}>
          <path d="M3 17.5 9 11l4 4 7-8" />
          <path d="M15 7h5v5" />
        </svg>
      )
    case 'flag':
      return (
        <svg {...common}>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      )
    case 'coin':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v9M15 9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 2 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2" />
        </svg>
      )
    case 'globe':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
        </svg>
      )
    case 'refresh':
      return (
        <svg {...common}>
          <path d="M20 12a8 8 0 1 1-2.4-5.7" />
          <path d="M20 4v4h-4" />
        </svg>
      )
    case 'star':
      return (
        <svg {...common}>
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />
        </svg>
      )
  }
}

export const SELLS: Option[] = [
  { label: 'A SaaS app', value: 'A subscription software product (SaaS)', icon: 'app' },
  { label: 'A Shopify app', value: 'An app sold to online stores', icon: 'bag' },
  { label: 'An online store', value: 'An online store selling physical products', icon: 'store' },
  { label: 'An agency or service', value: 'A done-for-you agency or service', icon: 'agency' },
  { label: 'A marketplace', value: 'A marketplace that connects buyers and sellers', icon: 'cart' },
  { label: 'Content or community', value: 'Content, a newsletter or a paid community', icon: 'bolt' },
]

export const AUDIENCE: Option[] = [
  { label: 'Founders and small teams', value: 'Founders and small teams', icon: 'team' },
  { label: 'Marketing teams', value: 'Marketing teams at larger companies', icon: 'users' },
  { label: 'Online store owners', value: 'Online store owners', icon: 'store' },
  { label: 'Developers', value: 'Software developers', icon: 'code' },
  { label: 'Consumers', value: 'Individual consumers', icon: 'heart' },
  { label: 'Enterprise buyers', value: 'Buyers at enterprise companies', icon: 'building' },
]

export const STAGE: Option[] = [
  { label: 'Idea', icon: 'bulb' },
  { label: 'Pre-launch', icon: 'rocket' },
  { label: 'First customers', icon: 'userplus' },
  { label: 'Growing', icon: 'trend' },
  { label: 'Established', icon: 'star' },
]

export const GOAL: Option[] = [
  { label: 'More signups', value: 'More signups from the same audience', icon: 'userplus' },
  { label: 'More paying customers', value: 'More paying customers in the next 90 days', icon: 'coin' },
  { label: 'More traffic', value: 'More qualified traffic to the site', icon: 'globe' },
  { label: 'A launch', value: 'A launch for a new product or offer', icon: 'flag' },
  { label: 'Keep customers longer', value: 'Better retention and repeat orders', icon: 'refresh' },
]

export const BUDGET: Option[] = [
  { label: 'Under $1k', value: 'Under $1k a month' },
  { label: '$1–5k', value: '$1–5k a month' },
  { label: '$5–20k', value: '$5–20k a month' },
  { label: '$20k+', value: '$20k a month or more' },
]

export const STEPS = [
  { key: 'sells' as const, title: 'What do you sell?', options: SELLS },
  { key: 'audience' as const, title: 'Who buys it?', options: AUDIENCE },
  { key: 'stage' as const, title: 'Where are you now?', options: STAGE },
]

function toDraft(profile: OfficeProfileData | null): OfficeProfile {
  if (!profile) return { ...EMPTY_PROFILE }
  const { complete: _complete, updatedAt: _updatedAt, ...rest } = profile
  return { ...EMPTY_PROFILE, ...rest }
}

export function Onboarding({ mode, initial, company, onClose, onSaved }: Props) {
  const [draft, setDraft] = useState<OfficeProfile>(() => toDraft(initial))
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [onClose])

  function pick(key: keyof OfficeProfile, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
    if (step < STEPS.length) {
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setStep((current) => Math.min(current + 1, STEPS.length)), 180)
    }
  }

  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'profile-save', ...draft, complete: true }),
      })
      const result = (await response.json()) as { ok?: boolean; error?: string; profile?: OfficeProfileData }
      if (!response.ok || !result.ok || !result.profile) {
        setError(result.error ?? 'That did not save. Try again.')
        setBusy(false)
        return
      }
      onSaved(result.profile)
    } catch {
      setError('The office is unreachable right now. Try again in a moment.')
      setBusy(false)
    }
  }

  const last = step === STEPS.length
  const ready = draft.sells.length > 2 && draft.audience.length > 2 && draft.goal.length > 2

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="Set up your office">
      <div className="onboard__card">
        <header className="onboard__top">
          <div>
            <p className="onboard__eyebrow">
              {mode === 'first' ? company : 'Company brief'} · {step + 1}/{STEPS.length + 1}
            </p>
            <h2 className="onboard__title">{last ? 'The next 90 days' : STEPS[step].title}</h2>
          </div>
          <button className="onboard__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="onboard__progress" aria-hidden="true">
          <i style={{ width: `${((step + 1) / (STEPS.length + 1)) * 100}%` }} />
        </div>

        <div className="onboard__body">
          {error && (
            <p className="onboard__error" role="alert">
              {error}
            </p>
          )}

          {!last && (
            <div className="onboard__options">
              {STEPS[step].options.map((option) => {
                const value = option.value ?? option.label
                const on = draft[STEPS[step].key] === value
                return (
                  <button
                    type="button"
                    key={option.label}
                    className={on ? 'onboard__option onboard__option--on' : 'onboard__option'}
                    onClick={() => pick(STEPS[step].key, value)}
                    aria-pressed={on}
                  >
                    {option.icon && <Icon name={option.icon} />}
                    <span>{option.label}</span>
                  </button>
                )
              })}
            </div>
          )}

          {last && (
            <>
              <div className="onboard__options">
                {GOAL.map((option) => {
                  const on = draft.goal === option.value
                  return (
                    <button
                      type="button"
                      key={option.label}
                      className={on ? 'onboard__option onboard__option--on' : 'onboard__option'}
                      onClick={() => pick('goal', option.value ?? option.label)}
                      aria-pressed={on}
                    >
                      {option.icon && <Icon name={option.icon} />}
                      <span>{option.label}</span>
                    </button>
                  )
                })}
              </div>

              <p className="onboard__label">Monthly budget</p>
              <div className="onboard__chips">
                {BUDGET.map((option) => {
                  const on = draft.budget === option.value
                  return (
                    <button
                      type="button"
                      key={option.label}
                      className={on ? 'onboard__chip onboard__chip--on' : 'onboard__chip'}
                      onClick={() => pick('budget', option.value ?? option.label)}
                      aria-pressed={on}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>

        <footer className="onboard__foot">
          <button className="onboard__skip" onClick={onClose} disabled={busy}>
            {mode === 'first' ? 'Later' : 'Cancel'}
          </button>
          <div className="onboard__nav">
            {step > 0 && (
              <button className="onboard__back" onClick={() => setStep((value) => value - 1)} disabled={busy}>
                Back
              </button>
            )}
            {last && (
              <button className="btn btn--sm" onClick={() => void save()} disabled={busy || !ready}>
                {busy ? 'Opening…' : mode === 'edit' ? 'Save' : 'Open the office'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
