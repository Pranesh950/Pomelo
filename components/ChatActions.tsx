'use client'

import { useState } from 'react'

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  )
}

function RetryIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 5v5h5" />
      <path d="M4.8 10a7.5 7.5 0 1 1 1 6" />
    </svg>
  )
}

function ThumbIcon({ down = false }: { down?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      style={down ? { transform: 'rotate(180deg)' } : undefined}
    >
      <path d="M4 10h3v9H4z" />
      <path d="M7 19v-7l3.4-5.4A1.5 1.5 0 0 1 13 7.4L12.4 10H17a1.6 1.6 0 0 1 1.5 2l-1.3 5.2a1.7 1.7 0 0 1-1.6 1.3H7z" />
    </svg>
  )
}

/** Copy, retry and a verdict on an answer. Every target is 44 px, every icon has a label. */
export function ChatActions({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const [copied, setCopied] = useState(false)
  const [vote, setVote] = useState<-1 | 0 | 1>(0)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // The clipboard can be blocked. The label stays "Copy".
    }
  }

  return (
    <div className="chat__actions">
      <button
        type="button"
        className="chat__act"
        onClick={copy}
        aria-label={copied ? 'Copied' : 'Copy the answer'}
        title={copied ? 'Copied' : 'Copy'}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
      {onRetry && (
        <button type="button" className="chat__act" onClick={onRetry} aria-label="Retry the answer" title="Retry">
          <RetryIcon />
        </button>
      )}
      <button
        type="button"
        className="chat__act"
        onClick={() => setVote(vote === 1 ? 0 : 1)}
        aria-pressed={vote === 1}
        aria-label="Good answer"
        title="Good answer"
      >
        <ThumbIcon />
      </button>
      <button
        type="button"
        className="chat__act"
        onClick={() => setVote(vote === -1 ? 0 : -1)}
        aria-pressed={vote === -1}
        aria-label="Bad answer"
        title="Bad answer"
      >
        <ThumbIcon down />
      </button>
    </div>
  )
}
