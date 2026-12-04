'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

type Mode = 'login' | 'signup'

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [company, setCompany] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)

    try {
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSignup
            ? { type: 'signup', email, password, company }
            : { type: 'login', email, password },
        ),
      })
      const result = (await response.json()) as { ok?: boolean; error?: string }

      if (!response.ok || !result.ok) {
        setError(result.error ?? 'That did not work. Try again.')
        setBusy(false)
        return
      }

      router.replace('/office')
      router.refresh()
    } catch {
      setError('The office is unreachable right now. Try again in a moment.')
      setBusy(false)
    }
  }

  return (
    <form className="auth__card panel" onSubmit={submit}>
      <p className="eyebrow">{isSignup ? 'New office' : 'Back to work'}</p>
      <h1>{isSignup ? 'Sign up for a pixel dept.' : 'Log in to your office'}</h1>
      <p className="muted">
        {isSignup
          ? 'Your CMO is waiting on the first floor. One desk is included.'
          : 'Your agents have been sitting at their desks.'}
      </p>

      {error && <p className="form-error">{error}</p>}

      {isSignup && (
        <label className="field">
          <span>Company</span>
          <input
            name="company"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            placeholder="Your company"
            autoComplete="organization"
            maxLength={60}
          />
        </label>
      )}

      <label className="field">
        <span>Email</span>
        <input
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          autoComplete="email"
          required
        />
      </label>

      <label className="field">
        <span>Password</span>
        <input
          name="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          minLength={8}
          required
        />
      </label>

      <button className="btn btn--full" type="submit" disabled={busy}>
        {busy ? 'Opening…' : isSignup ? 'Open my office' : 'Log in'}
      </button>

      <p className="auth__foot">
        {isSignup ? (
          <>
            Already have an office? <Link href="/login">Log in</Link>
          </>
        ) : (
          <>
            No office yet? <Link href="/signup">Sign up free</Link>
          </>
        )}
      </p>
    </form>
  )
}
