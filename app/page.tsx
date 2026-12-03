import Link from 'next/link'
import { AgentSprite } from '@/components/AgentSprite'
import { PixelOffice } from '@/components/PixelOffice'
import { currentUser } from '@/lib/auth'
import { ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

export default async function Home() {
  const me = await currentUser()
  const primary = me ? '/office' : '/signup'

  return (
    <div className="landing">
      <nav className="landing__top" aria-label="Polema">
        {me ? (
          <Link href="/office">Office</Link>
        ) : (
          <>
            <Link href="/login">Log in</Link>
            <Link href={primary}>Sign up</Link>
          </>
        )}
      </nav>

      <header className="landing__hero">
        <h1 className="landing__name">Polema</h1>
        <div className="landing__mascot">
          <AgentSprite roleSlug="cmo" name="cmo" size={8} />
        </div>
      </header>

      <Link className="landing__prompt landing__reveal" href={primary}>
        what are we launching?
      </Link>

      <section className="landing__office" aria-label="Agents at work">
        <PixelOffice agents={DESKS} />
      </section>

      <section className="landing__roster" aria-label="The agents">
        {ROLES.map((role) => (
          <Link className="landing__agent" href={primary} key={role.slug}>
            <AgentSprite roleSlug={role.slug} name={role.slug} size={3} />
            <span className="landing__agent-name">{role.title}</span>
          </Link>
        ))}
      </section>

      <footer className="landing__foot">
        <a href="https://github.com/pixel-agents-hq/pixel-agents" rel="noreferrer" target="_blank">
          Pixel Agents (MIT)
        </a>
      </footer>
    </div>
  )
}
