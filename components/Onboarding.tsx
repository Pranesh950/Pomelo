'use client'

import { useEffect, useState } from 'react'
import {
  EMPTY_PROFILE,
  PROFILE_CHANNELS,
  PROFILE_STAGES,
  type OfficeProfile,
  type OfficeProfileData,
} from '@/lib/profile'

type Props = {
  mode: 'first' | 'edit'
  initial: OfficeProfileData | null
  company: string
  onClose: () => void
  onSaved: (profile: OfficeProfileData) => void
}

const STEPS = [
  {
    title: 'What does the company do?',
    lead: 'The CMO reads this before every answer. Plain words beat pitch language.',
  },
  {
    title: 'Who is it for?',
    lead: 'A named buyer and the thing they use today. This is the difference between advice and a plan.',
  },
  {
    title: 'What is the next 90 days for?',
    lead: 'One goal, the channels already in play and the money you can spend.',
  },
  {
    title: 'Proof and voice',
    lead: 'Any real numbers help the CMO avoid inventing them. Leave a field blank if you do not know it.',
  },
]

function toDraft(profile: OfficeProfileData | null): OfficeProfile {
  if (!profile) return { ...EMPTY_PROFILE }
  return {
    website: profile.website,
    sells: profile.sells,
    audience: profile.audience,
    pain: profile.pain,
    stage: profile.stage,
    goal: profile.goal,
    channels: profile.channels,
    budget: profile.budget,
    traction: profile.traction,
    voice: profile.voice,
    competitors: profile.competitors,
  }
}

export function Onboarding({ mode, initial, company, onClose, onSaved }: Props) {
  const [draft, setDraft] = useState<OfficeProfile>(() => toDraft(initial))
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function set(key: keyof OfficeProfile, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function toggleChannel(name: string) {
    const chosen = draft.channels
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    const next = chosen.includes(name) ? chosen.filter((item) => item !== name) : [...chosen, name]
    set('channels', next.join(', '))
  }

  function finish() {
    if (draft.sells.trim().length < 3) {
      setError('Add what the company sells first. One sentence is enough.')
      setStep(0)
      return
    }
    if (draft.audience.trim().length < 3) {
      setError('Add who buys it. The CMO needs a named buyer to aim at.')
      setStep(1)
      return
    }
    if (draft.goal.trim().length < 3) {
      setError('Add the goal for this quarter. Even a rough one works.')
      setStep(2)
      return
    }
    void save()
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
        setError(result.error ?? 'That brief did not save. Try again.')
        setBusy(false)
        return
      }
      onSaved(result.profile)
    } catch {
      setError('The office is unreachable right now. Try again in a moment.')
      setBusy(false)
    }
  }

  const last = step === STEPS.length - 1
  const channels = draft.channels
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="Company brief">
      <div className="onboard__card">
        <header className="onboard__top">
          <div>
            <p className="onboard__eyebrow">{mode === 'first' ? `Welcome to ${company}` : 'Company brief'}</p>
            <h2 className="onboard__title">{STEPS[step].title}</h2>
          </div>
          <button className="onboard__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="onboard__progress" aria-hidden="true">
          <i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>

        <div className="onboard__body">
          <p className="onboard__lead">{STEPS[step].lead}</p>

          {error && <p className="onboard__error">{error}</p>}

          {step === 0 && (
            <>
              <label className="onboard__field">
                <span>What does the company sell?</span>
                <textarea
                  value={draft.sells}
                  onChange={(event) => set('sells', event.target.value)}
                  placeholder="A Shopify app that recovers abandoned carts for small stores."
                  rows={3}
                  maxLength={400}
                />
              </label>
              <label className="onboard__field">
                <span>Website</span>
                <input
                  value={draft.website}
                  onChange={(event) => set('website', event.target.value)}
                  placeholder="acme.com"
                  maxLength={120}
                />
              </label>
              <div className="onboard__field">
                <span>Stage</span>
                <div className="onboard__chips">
                  {PROFILE_STAGES.map((name) => (
                    <button
                      type="button"
                      key={name}
                      className={draft.stage === name ? 'onboard__chip onboard__chip--on' : 'onboard__chip'}
                      onClick={() => set('stage', draft.stage === name ? '' : name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <label className="onboard__field">
                <span>Who buys it?</span>
                <textarea
                  value={draft.audience}
                  onChange={(event) => set('audience', event.target.value)}
                  placeholder="Owner-operators of Shopify stores doing $10k–$100k a month."
                  rows={3}
                  maxLength={300}
                />
              </label>
              <label className="onboard__field">
                <span>What do they use today, and what hurts?</span>
                <textarea
                  value={draft.pain}
                  onChange={(event) => set('pain', event.target.value)}
                  placeholder="They send one cart email by hand, or pay an agency $500 a month for a flow that never gets updated."
                  rows={3}
                  maxLength={300}
                />
              </label>
              <label className="onboard__field">
                <span>Who do you lose to?</span>
                <input
                  value={draft.competitors}
                  onChange={(event) => set('competitors', event.target.value)}
                  placeholder="Klaviyo, Recart, their own spreadsheet"
                  maxLength={300}
                />
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <label className="onboard__field">
                <span>Goal for the next 90 days</span>
                <textarea
                  value={draft.goal}
                  onChange={(event) => set('goal', event.target.value)}
                  placeholder="Add 40 paying stores at $29 a month without hiring a salesperson."
                  rows={3}
                  maxLength={300}
                />
              </label>
              <div className="onboard__field">
                <span>Channels already running</span>
                <div className="onboard__chips">
                  {PROFILE_CHANNELS.map((name) => (
                    <button
                      type="button"
                      key={name}
                      className={channels.includes(name) ? 'onboard__chip onboard__chip--on' : 'onboard__chip'}
                      onClick={() => toggleChannel(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <label className="onboard__field">
                <span>Monthly marketing budget</span>
                <input
                  value={draft.budget}
                  onChange={(event) => set('budget', event.target.value)}
                  placeholder="$2,000, mostly on Meta"
                  maxLength={120}
                />
              </label>
            </>
          )}

          {step === 3 && (
            <>
              <label className="onboard__field">
                <span>Real numbers you can share</span>
                <textarea
                  value={draft.traction}
                  onChange={(event) => set('traction', event.target.value)}
                  placeholder="120 installs, 9 paying, $1.2k MRR, 3% install-to-paid."
                  rows={2}
                  maxLength={300}
                />
              </label>
              <label className="onboard__field">
                <span>Voice and words to avoid</span>
                <textarea
                  value={draft.voice}
                  onChange={(event) => set('voice', event.target.value)}
                  placeholder="Direct, a little dry. Never say 'revolutionary' or 'game-changing'."
                  rows={2}
                  maxLength={200}
                />
              </label>
              <div className="onboard__summary">
                <b>What happens next</b>
                <p>
                  Every answer now starts from this file: your buyer, your stage, your goal and your numbers. You can
                  change it any time in Settings → Company brief.
                </p>
              </div>
            </>
          )}
        </div>

        <footer className="onboard__foot">
          <button className="onboard__skip" onClick={onClose} disabled={busy}>
            {mode === 'first' ? 'Skip for now' : 'Cancel'}
          </button>
          <div className="onboard__nav">
            {step > 0 && (
              <button className="onboard__back" onClick={() => setStep((value) => value - 1)} disabled={busy}>
                Back
              </button>
            )}
            {last ? (
              <button className="btn btn--sm" onClick={finish} disabled={busy}>
                {busy ? 'Saving…' : mode === 'first' ? 'Start working' : 'Save brief'}
              </button>
            ) : (
              <button className="btn btn--sm" onClick={() => setStep((value) => value + 1)} disabled={busy}>
                Next
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
