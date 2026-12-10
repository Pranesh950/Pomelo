import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { FlipList } from '@/components/FlipList'
import { InView } from '@/components/InView'
import { PixelOffice } from '@/components/PixelOffice'
import { VeraChat } from '@/components/VeraChat'
import { currentUser } from '@/lib/auth'
import { ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

const CHANNELS = [
  { name: 'Podcasts', note: 'host reads', icon: 'mic' },
  { name: 'Reels', note: 'short video', icon: 'reel' },
  { name: 'YouTube', note: 'pre-roll', icon: 'play' },
  { name: 'LinkedIn', note: 'sponsored post', icon: 'in' },
  { name: 'Newsletters', note: 'slot in the mail', icon: 'mail' },
]

const DESK_ROWS = ROLES.map((role) => ({ id: role.slug, title: role.title }))

function NetworkIcon({ name }: { name: string }) {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  return (
    <span className="home__net-icon" aria-hidden="true">
      {name === 'mic' && (
        <svg viewBox="0 0 24 24" width="18" height="18" {...stroke}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
        </svg>
      )}
      {name === 'reel' && (
        <svg viewBox="0 0 24 24" width="18" height="18" {...stroke}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <path d="M8 3l8 18M16 3L8 21M3 8h18M3 16h18" />
        </svg>
      )}
      {name === 'play' && (
        <svg viewBox="0 0 24 24" width="18" height="18" {...stroke}>
          <rect x="2.5" y="5" width="19" height="14" rx="4" />
          <path d="M10 9.2l5 2.8-5 2.8z" fill="currentColor" stroke="none" />
        </svg>
      )}
      {name === 'in' && (
        <svg viewBox="0 0 24 24" width="18" height="18" {...stroke}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M7.5 10v7M7.5 7.2v.1M11.5 17v-4a2.2 2.2 0 0 1 4.4 0v4" />
        </svg>
      )}
      {name === 'mail' && (
        <svg viewBox="0 0 24 24" width="18" height="18" {...stroke}>
          <rect x="2.5" y="5" width="19" height="14" rx="3" />
          <path d="M3.5 7l8.5 6 8.5-6" />
        </svg>
      )}
    </span>
  )
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>
}) {
  const me = await currentUser()
  // The product is the chat. Signed-in visitors skip the pitch, unless they came back to read the site.
  const peek = (await searchParams).from === 'office'
  if (me && !peek) redirect('/office')

  const cta = me ? '/office' : '/signup'
  const ctaLabel = me ? 'Open your office' : 'Sign up free'

  return (
    <div className="home">
      <header className="home__nav">
        <Link className="home__brand" href="/">
          <span className="home__mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          Polema
        </Link>
        <nav className="home__links" aria-label="Sections">
          <Link href="/networks">Networks</Link>
          <a href="#desks">Agents</a>
        </nav>
        <div className="home__nav-actions">
          {me ? (
            <Link className="home__button home__button--small" href="/office">
              Your office
            </Link>
          ) : (
            <>
              <Link className="home__quiet" href="/login">
                Log in
              </Link>
              <Link className="home__button home__button--small" href="/signup">
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="home__hero">
          <div className="home__hero-copy">
            <h1 className="home__title">
              A marketing team
              <br />
              you <em>talk to.</em>
            </h1>
            <p className="home__lede">A CMO answers your messages. Specialists do the work.</p>
            <div className="home__ctas">
              <Link className="home__button" href={cta}>
                {ctaLabel}
              </Link>
            </div>
          </div>

          <VeraChat />
        </section>

        <section className="home__networks" id="networks">
          <h2 className="home__h2">One brief. Ads where people watch.</h2>
          <div className="home__chans">
            {CHANNELS.map((channel) => (
              <span className="home__chan" key={channel.name}>
                <NetworkIcon name={channel.icon} />
                <span className="home__chan-text">
                  <span className="home__chan-name">{channel.name}</span>
                  <span className="home__chan-note">{channel.note}</span>
                </span>
              </span>
            ))}
          </div>
        </section>

        <section className="home__desks" id="desks">
          <div className="desk-top">
            <h2 className="home__h2">Manage your agents from one view.</h2>
            <figure className="desk-top__art">
              <PixelOffice agents={DESKS} />
            </figure>
          </div>
          <FlipList rows={DESK_ROWS} />
        </section>

        <section className="home__connect" id="creators">
          <h2>Your team writes the ad. A creator posts it to their people.</h2>
          <div className="home__connect-side">
            <InView className="home__connect-art" ariaHidden>
              <span className="home__person home__person--l">
                <AgentSprite roleSlug="brand" name="Business" size={5} />
              </span>
              <span className="home__wire">
                <i className="home__packet" />
              </span>
              <span className="home__person home__person--r">
                <AgentSprite roleSlug="social" name="Creator" size={5} />
              </span>
            </InView>
            <p className="home__connect-line">Vera sends the brief. The creator gets paid to post it.</p>
          </div>
        </section>

        <section className="home__end">
          <h2>
            Answer four questions. <em>Your CMO</em> writes the plan.
          </h2>
          <div className="home__ctas">
            <Link className="home__button" href={cta}>
              {ctaLabel}
            </Link>
          </div>
        </section>
      </main>

      <footer className="home__foot">
        <span className="home__brand home__brand--foot">
          <span className="home__mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          Polema
        </span>
        <span className="home__foot-links">
          <Link href="/networks">Networks</Link>
          <Link href="/login">Log in</Link>
          <Link href="/signup">Sign up</Link>
          <a href="https://github.com/pixel-agents-hq/pixel-agents" rel="noreferrer" target="_blank">
            Pixel Agents (MIT)
          </a>
        </span>
      </footer>
    </div>
  )
}
