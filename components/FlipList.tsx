'use client'

import { useEffect, useRef, useState } from 'react'
import { AgentSprite } from '@/components/AgentSprite'

export type FlipRow = {
  id: string
  title: string
  plate: string
}

/** One desk typing at a monitor. All of it is CSS: hands, screen and cursor. */
function DeskScene({ id, title }: { id: string; title: string }) {
  return (
    <span className="desk-anim" aria-hidden="true">
      <span className="desk-anim__agent">
        <AgentSprite roleSlug={id} name={title} size={3} />
      </span>
      <span className="desk-anim__monitor">
        <span className="desk-anim__screen">
          <i className="desk-anim__line desk-anim__line--a" />
          <i className="desk-anim__line desk-anim__line--b" />
          <i className="desk-anim__cursor" />
        </span>
      </span>
      <span className="desk-anim__desk">
        <i className="desk-anim__keyboard" />
      </span>
      <i className="desk-anim__hand desk-anim__hand--l" />
      <i className="desk-anim__hand desk-anim__hand--r" />
    </span>
  )
}

/**
 * A stack of cards, one per desk. A row flips on hover, and on a phone each row
 * flips in turn when the stack scrolls into view.
 */
export function FlipList({ rows }: { rows: FlipRow[] }) {
  const stack = useRef<HTMLDivElement | null>(null)
  const timers = useRef<number[]>([])
  const [open, setOpen] = useState<string[]>([])

  useEffect(() => {
    const element = stack.current
    if (!element) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const onPhone = window.matchMedia('(hover: none)').matches
    if (!onPhone) return

    let started = false
    const clear = () => {
      timers.current.forEach((id) => window.clearTimeout(id))
      timers.current = []
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        clear()
        if (!entry.isIntersecting) {
          started = false
          setOpen([])
          return
        }
        if (started) return
        started = true
        rows.forEach((row, index) => {
          timers.current.push(
            window.setTimeout(
              () => setOpen((prev) => (prev.includes(row.id) ? prev : [...prev, row.id])),
              220 + index * 240,
            ),
          )
        })
      },
      { threshold: 0.15 },
    )

    observer.observe(element)
    return () => {
      observer.disconnect()
      clear()
    }
  }, [rows])

  return (
    <div className="flip" ref={stack}>
      {rows.map((row) => {
        const isOpen = open.includes(row.id)
        return (
          <button
            key={row.id}
            type="button"
            className={isOpen ? 'flip__row is-open' : 'flip__row'}
            aria-expanded={isOpen}
            onClick={() =>
              setOpen((prev) =>
                prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id],
              )
            }
          >
            <span className="flip__inner">
              <span className="flip__face">
                <AgentSprite roleSlug={row.id} name={row.title} size={2} />
                <span className="flip__title">{row.title}</span>
                <span className="flip__plate">{row.plate}</span>
              </span>
              <span className="flip__back">
                <DeskScene id={row.id} title={row.title} />
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
