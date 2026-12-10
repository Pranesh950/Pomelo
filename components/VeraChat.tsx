'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChatActions } from '@/components/ChatActions'
import { Rich } from '@/components/Rich'
import { Thinking } from '@/components/Thinking'

const REPLY =
  'Fix the onboarding. Show the first win in five minutes, then send the day-two email that asks them back.'
const STEPS = ['Reading your brief', 'Briefing the specialists', 'Writing the reply']

/**
 * The hero chat, built from the same pieces as the office chat: one column,
 * a named wait, then the answer. The composer is a link into sign up.
 */
export function VeraChat() {
  const scroll = useRef<HTMLDivElement | null>(null)
  const [phase, setPhase] = useState<'wait' | 'type' | 'done'>('done')
  const [shown, setShown] = useState(REPLY.length)
  const [run, setRun] = useState(0)

  // The answer ships complete. On a motion-friendly screen it rewinds before paint.
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setPhase('wait')
    setShown(0)
  }, [run])

  useEffect(() => {
    if (phase !== 'wait') return
    const timer = window.setTimeout(() => setPhase('type'), 1400)
    return () => window.clearTimeout(timer)
  }, [phase, run])

  useEffect(() => {
    if (phase !== 'type') return
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      if (index >= REPLY.length) {
        window.clearInterval(timer)
        setShown(REPLY.length)
        setPhase('done')
        return
      }
      setShown(index)
    }, 20)
    return () => window.clearInterval(timer)
  }, [phase, run])

  useEffect(() => {
    const element = scroll.current
    if (element) element.scrollTop = element.scrollHeight
  }, [shown, phase])

  const text = shown >= REPLY.length ? REPLY : REPLY.slice(0, shown)

  return (
    <div className="chat chat--mock">
      <div className="chat__scroll" ref={scroll}>
        <div className="chat__col">
          <div className="chat__group chat__group--you">
            <div className="chat__bubble">Nobody signs up after the trial. What next?</div>
          </div>

          <div className="chat__group chat__group--agent">
            <div className="chat__meta">
              <span className="chat__name">Vera</span>
              <span className="chat__role">CMO</span>
            </div>
            {phase === 'wait' ? (
              <Thinking steps={STEPS} />
            ) : (
              <div className="chat__answer">
                <div className="chat__text">
                  <Rich text={text} />
                </div>
                <ChatActions text={REPLY} onRetry={() => setRun((value) => value + 1)} />
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="chat__foot">
        <div className="chat__col">
          <Link
            className="chat__composer chat__composer--link"
            href="/signup"
            aria-label="Sign up to ask Vera"
          >
            <span className="chat__placeholder">Ask about your ads, posts or the plan</span>
            <span className="chat__send" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </span>
          </Link>
        </div>
      </footer>

      <p className="sr-only" role="status" aria-live="polite">
        {phase === 'done' ? 'Reply ready' : 'Vera is writing'}
      </p>
    </div>
  )
}
