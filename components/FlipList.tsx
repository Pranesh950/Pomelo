'use client'

import { useState } from 'react'
import { AgentSprite } from '@/components/AgentSprite'

export type FlipRow = {
  id: string
  title: string
  meta: string
  body: string
}

/** A plain list. Each row flips over to show the detail, with no card chrome. */
export function FlipList({ rows }: { rows: FlipRow[] }) {
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div className="flip">
      {rows.map((row) => {
        const isOpen = open === row.id
        return (
          <button
            key={row.id}
            type="button"
            className={isOpen ? 'flip__row is-open' : 'flip__row'}
            aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : row.id)}
          >
            <span className="flip__inner">
              <span className="flip__face">
                <AgentSprite roleSlug={row.id} name={row.title} size={2} />
                <span className="flip__title">{row.title}</span>
                <span className="flip__meta">{row.meta}</span>
              </span>
              <span className="flip__back">
                <span className="flip__text">{row.body}</span>
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
