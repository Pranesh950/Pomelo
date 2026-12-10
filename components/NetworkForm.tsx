'use client'

import { useState } from 'react'

type State = 'idle' | 'sending' | 'done' | 'error'

export function NetworkForm() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>('idle')
  const [note, setNote] = useState('')

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'sending' || state === 'done') return
    setState('sending')
    setNote('')
    try {
      const response = await fetch('/api/network', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!response.ok || !data.ok) {
        setState('error')
        setNote(data.error ?? 'That did not go through. Try again.')
        return
      }
      setState('done')
      setNote('Saved. We will write to you when the network opens.')
      setEmail('')
    } catch {
      setState('error')
      setNote('That did not go through. Try again.')
    }
  }

  if (state === 'done') {
    return (
      <p className="net__note net__note--ok" role="status">
        {note}
      </p>
    )
  }

  return (
    <form className="net__form" onSubmit={send}>
      <label className="sr-only" htmlFor="net-email">
        Your email
      </label>
      <input
        id="net-email"
        className="net__input"
        type="email"
        name="email"
        autoComplete="email"
        required
        placeholder="you@company.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <button className="net__submit" type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Saving…' : 'Tell me when it opens'}
      </button>
      {note && (
        <p className="net__note" role="alert">
          {note}
        </p>
      )}
    </form>
  )
}
