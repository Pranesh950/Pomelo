'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const REPLY =
  'Fix the onboarding. Show the first win in five minutes, then send the day-two email that asks them back.'
const STEPS = ['Reading your brief', 'Checking the office', 'Writing the reply']

/**
 * The hero chat. Vera's reply types once, when the chat is on screen. The steps
 * tick in after her. Motion stops when the chat leaves the screen.
 */
export function VeraChat() {
  const box = useRef<HTMLDivElement | null>(null)
  const [typed, setTyped] = useState(REPLY.length)
  const [steps, setSteps] = useState(STEPS.length)
  const [live, setLive] = useState(false)
  const [here, setHere] = useState(true)

  // The reply ships complete in the HTML. On a motion-friendly screen it rewinds
  // before the first paint, then types in view.
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setTyped(0)
    setSteps(0)
    setLive(true)
  }, [])

  useEffect(() => {
    const element = box.current
    if (!element || !live) return

    let timer: number | undefined
    let stepTimers: number[] = []
    let index = 0
    let running = false
    let finished = false

    const finish = () => {
      window.clearInterval(timer)
      running = false
      finished = true
      stepTimers = STEPS.map((_, i) =>
        window.setTimeout(() => setSteps(i + 1), 140 + i * 240),
      )
    }

    const step = () => {
      if (index >= REPLY.length) {
        finish()
        return
      }
      index += 1
      setTyped(index)
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setHere(entry.isIntersecting)
        if (finished) return
        if (entry.isIntersecting && !running) {
          running = true
          timer = window.setInterval(step, 22)
        } else if (!entry.isIntersecting && running) {
          running = false
          window.clearInterval(timer)
        }
      },
      { threshold: 0.25 },
    )

    observer.observe(element)
    return () => {
      observer.disconnect()
      window.clearInterval(timer)
      stepTimers.forEach((id) => window.clearTimeout(id))
    }
  }, [live])

  return (
    <div
      className={here ? 'home__stage-chat' : 'home__stage-chat is-off'}
      aria-label="A CMO reply"
      ref={box}
    >
      <div className="home__stage-head">
        <span>
          <i className="home__live-dot" aria-hidden="true" /> Vera is working on your brief
        </span>
      </div>
      <div className="home__bubble home__bubble--you">Nobody signs up after the trial. What next?</div>
      <div className="home__bubble home__bubble--cmo" aria-label={REPLY}>
        <span className="home__bubble-who">Vera · CMO</span>
        <span aria-hidden="true">{typed >= REPLY.length ? REPLY : REPLY.slice(0, typed)}</span>
      </div>
      <ol className="home__mini-steps">
        {STEPS.map((label, index) => (
          <li key={label} className={index < steps ? (index === STEPS.length - 1 ? 'is-shown is-on' : 'is-shown is-done') : ''}>
            <i>{index === STEPS.length - 1 ? '' : '\u2713'}</i>
            {label}
          </li>
        ))}
      </ol>
    </div>
  )
}
