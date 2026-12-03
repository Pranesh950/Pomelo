'use client'

import { useState } from 'react'
import { AgentSprite } from '@/components/AgentSprite'
import { ROLES } from '@/lib/roles'

export function AgentRoll() {
  const [open, setOpen] = useState<string | null>(null)

  return (
    <section className="landing__roster" aria-label="The agents">
      {ROLES.map((role) => {
        const flipped = open === role.slug
        return (
          <button
            key={role.slug}
            type="button"
            className={flipped ? 'landing__agent landing__agent--open' : 'landing__agent'}
            onClick={() => setOpen(flipped ? null : role.slug)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(null)
            }}
            aria-expanded={flipped}
          >
            <span className="landing__agent-inner">
              <span className="landing__agent-face" aria-hidden={flipped}>
                <AgentSprite roleSlug={role.slug} name={role.slug} size={3} />
                <span className="landing__agent-name">{role.title}</span>
              </span>
              <span className="landing__agent-back" aria-hidden={!flipped}>
                <span className="landing__agent-role">{role.tagline}</span>
                <span className="landing__agent-blurb">{role.blurb}</span>
              </span>
            </span>
          </button>
        )
      })}
    </section>
  )
}
