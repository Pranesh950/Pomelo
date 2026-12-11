'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, type FormEvent } from 'react'
import { AUDIENCE, BUDGET, GOAL, Icon, SELLS, STAGE, STEPS, type Option } from '@/components/Onboarding'
import { EMPTY_PROFILE, type OfficeProfile } from '@/lib/profile'

/** The four picks come first, then the value, then the account. */
type Stage = 'brief' | 'value' | 'account'
const LAST = STEPS.length

function lowerFirst(value: string): string {
  return value ? value.charAt(0).toLowerCase() + value.slice(1) : value
}

/** The picks are stored as full values; show the short label the visitor chose. */
function labelOf(options: Option[], value: string): string {
  return options.find((option) => (option.value ?? option.label) === value)?.label ?? value
}

function planLines(profile: OfficeProfile): string[] {
  const audience = lowerFirst(profile.audience.trim()) || 'your buyer'
  const goal = profile.goal.trim() || 'more customers'
  const stage = profile.stage.trim()
  const budget = profile.budget.trim()
  return [
    `A one-page brief for ${audience}: the promise, the proof and the price.`,
    `${goal}. The plan for it, in order.`,
    stage
      ? `${stage}. The first three moves, sized to that stage.`
      : 'The first three moves, in order.',
    budget ? `Working budget: ${budget}.` : 'A weekly number to watch.',
  ]
}

export function StartFlow() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>('brief')
  const [pick, setPick] = useState(0)
  const [draft, setDraft] = useState<OfficeProfile>({ ...EMPTY_PROFILE })
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const ready = draft.sells.length > 2 && draft.audience.length > 2 && draft.goal.length > 2
  const plan = useMemo(() => planLines(draft), [draft])
  const runSteps = useMemo(
    () => [
      { label: 'Read the brief', detail: labelOf(SELLS, draft.sells) },
      { label: 'Set the stage', detail: labelOf(STAGE, draft.stage) },
      { label: 'Sized the budget', detail: labelOf(BUDGET, draft.budget) },
      { label: 'Wrote the first plan', detail: labelOf(GOAL, draft.goal) },
    ],
    [draft],
  )
  const picks = [
    labelOf(SELLS, draft.sells),
    labelOf(AUDIENCE, draft.audience),
    labelOf(STAGE, draft.stage),
    labelOf(GOAL, draft.goal),
    labelOf(BUDGET, draft.budget),
  ].filter(Boolean)

  function go(next: Stage) {
    setError('')
    setStage(next)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function choose(key: keyof OfficeProfile, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
  }

  function next() {
    if (pick < LAST) {
      setPick(pick + 1)
      return
    }
    if (!ready) return
    go('value')
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')

    try {
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'signup', email, password, company }),
      })
      const result = (await response.json()) as { ok?: boolean; error?: string }
      if (!response.ok || !result.ok) {
        setError(result.error ?? 'That did not work. Try again.')
        setBusy(false)
        return
      }

      // The account exists now, so the brief goes with it. A failed save keeps
      // the account: the office opens, and the brief can be filled in settings.
      try {
        await fetch('/api/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'profile-save', ...draft, complete: true }),
        })
      } catch {
        // Nothing to report: the office is still usable.
      }

      router.replace('/office')
      router.refresh()
    } catch {
      setError('The office is unreachable right now. Try again in a moment.')
      setBusy(false)
    }
  }

  const stageIndex = stage === 'brief' ? 0 : stage === 'value' ? 1 : 2
  const step = pick < LAST ? STEPS[pick] : null
  const canNext = pick === LAST ? ready : draft[STEPS[pick].key].length > 2

  return (
    <div className="home start">
      <header className="home__nav">
        <div className="home__nav-inner">
          <Link className="home__brand" href="/">
            <span className="home__mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            Polema
          </Link>
          <div className="home__nav-actions">
            <Link className="home__quiet" href="/?auth=login">
              Log in
            </Link>
          </div>
        </div>
      </header>

      <main className="start__main">
        <div className="start__dots" aria-hidden="true">
          <i className="on" />
          <i className={stageIndex >= 1 ? 'on' : undefined} />
          <i className={stageIndex >= 2 ? 'on' : undefined} />
        </div>

        {stage === 'brief' && (
          <>
            <p className="start__eyebrow">
              Step 1 of 3 · Your brief
            </p>
            <h1 className="start__title">{step ? step.title : 'The next 90 days'}</h1>
            <p className="start__lede">
              {step
                ? 'Four picks. Then you see the work your office does first.'
                : 'Pick the goal and the budget. These ride with every answer.'}
            </p>

            {step && (
              <div className="start__options">
                {step.options.map((option) => {
                  const value = option.value ?? option.label
                  const on = draft[step.key] === value
                  return (
                    <button
                      type="button"
                      key={option.label}
                      className={on ? 'start__option start__option--on' : 'start__option'}
                      onClick={() => choose(step.key, value)}
                      aria-pressed={on}
                    >
                      {option.icon && <Icon name={option.icon} />}
                      <span>{option.label}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {!step && (
              <>
                <div className="start__options">
                  {GOAL.map((option) => {
                    const value = option.value ?? option.label
                    const on = draft.goal === value
                    return (
                      <button
                        type="button"
                        key={option.label}
                        className={on ? 'start__option start__option--on' : 'start__option'}
                        onClick={() => choose('goal', value)}
                        aria-pressed={on}
                      >
                        {option.icon && <Icon name={option.icon} />}
                        <span>{option.label}</span>
                      </button>
                    )
                  })}
                </div>

                <p className="start__label">Monthly budget</p>
                <div className="start__chips">
                  {BUDGET.map((option) => {
                    const value = option.value ?? option.label
                    const on = draft.budget === value
                    return (
                      <button
                        type="button"
                        key={option.label}
                        className={on ? 'start__chip start__chip--on' : 'start__chip'}
                        onClick={() => choose('budget', value)}
                        aria-pressed={on}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {error && (
              <p className="start__error" role="alert">
                {error}
              </p>
            )}

            <div className="start__foot">
              {pick > 0 ? (
                <button className="start__back" type="button" onClick={() => setPick(pick - 1)}>
                  Back
                </button>
              ) : (
                <span className="start__foot-note">No account yet.</span>
              )}
              <div className="start__actions">
                <button
                  className="home__button start__button"
                  type="button"
                  onClick={next}
                  disabled={!canNext}
                >
                  {pick < LAST ? 'Next' : 'See the work'}
                </button>
              </div>
            </div>
          </>
        )}

        {stage === 'value' && (
          <>
            <p className="start__eyebrow">Step 2 of 3 · Day one</p>
            <h1 className="start__title">This is what your office does first.</h1>
            <p className="start__lede">
              Built from your answers, before you pay anything. Your CMO reads the brief and asks
              the specialists for the work.
            </p>

            <div className="start__run">
              <div className="start__run-head">
                <span className="start__mark" aria-hidden="true">
                  V
                </span>
                <b>Vera</b>
                <span className="start__role">CMO</span>
                <span className="start__done">Ran {runSteps.length} steps</span>
              </div>

              <ol className="start__steps">
                {runSteps.map((item) => (
                  <li className="start__step" key={item.label}>
                    <span className="start__tick" aria-hidden="true">
                      <svg viewBox="0 0 12 12" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m2 6.4 2.6 2.6L10 3.4" />
                      </svg>
                    </span>
                    <span>
                      {item.label}
                      {item.detail && <small>{item.detail}</small>}
                    </span>
                  </li>
                ))}
              </ol>

              <div className="start__answer">
                <p className="start__answer-title">The plan for the next 90 days.</p>
                <ul className="start__plan">
                  {plan.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="start__picks">
              {picks.map((item) => (
                <span className="start__pick" key={item}>
                  {item}
                </span>
              ))}
              <button type="button" onClick={() => { setPick(0); go('brief') }}>
                Change an answer
              </button>
            </div>

            <div className="start__foot">
              <span className="start__foot-note">Your answers are kept with the account.</span>
              <div className="start__actions">
                <button className="home__button start__button" type="button" onClick={() => go('account')}>
                  Continue
                </button>
              </div>
            </div>
          </>
        )}

        {stage === 'account' && (
          <>
            <p className="start__eyebrow">Step 3 of 3 · Your account</p>
            <h1 className="start__title">Keep this office.</h1>
            <p className="start__lede">
              The brief is ready. Add three details and the office opens with the plan inside.
            </p>

            <div className="start__picks">
              {picks.map((item) => (
                <span className="start__pick" key={item}>
                  {item}
                </span>
              ))}
              <button type="button" onClick={() => { setPick(0); go('brief') }}>
                Edit
              </button>
            </div>

            <form className="start__form" onSubmit={create}>
              {error && (
                <p className="start__error" role="alert">
                  {error}
                </p>
              )}

              <label className="start__field">
                <span>Company</span>
                <input
                  name="company"
                  value={company}
                  onChange={(event) => setCompany(event.target.value)}
                  placeholder="Acme"
                  autoComplete="organization"
                  maxLength={60}
                  required
                />
              </label>

              <label className="start__field">
                <span>Email</span>
                <input
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  inputMode="email"
                  required
                />
              </label>

              <label className="start__field">
                <span>Password</span>
                <input
                  name="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>

              <button className="home__button start__button" type="submit" disabled={busy}>
                {busy ? 'Opening…' : 'Create account'}
              </button>
              <p className="start__fine">No card. You can change the brief in settings.</p>
            </form>

            <div className="start__foot">
              <span className="start__foot-note">
                Already have an office?{' '}
                <Link className="start__back" href="/?auth=login">
                  Log in
                </Link>
              </span>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
