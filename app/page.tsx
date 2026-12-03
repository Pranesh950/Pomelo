import Link from 'next/link'
import { AgentRoll } from '@/components/AgentRoll'
import { AgentSprite } from '@/components/AgentSprite'
import { PixelOffice } from '@/components/PixelOffice'
import { currentUser } from '@/lib/auth'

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

      <AgentRoll />

      <footer className="landing__foot">
        <a href="https://github.com/pixel-agents-hq/pixel-agents" rel="noreferrer" target="_blank">
          Pixel Agents (MIT)
        </a>
      </footer>
    </div>
  )
}
