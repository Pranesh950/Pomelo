import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { FlipList } from '@/components/FlipList'
import { PixelOffice } from '@/components/PixelOffice'
import { currentUser } from '@/lib/auth'
import { ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

const CHANNELS = [
  { name: 'Podcasts', icon: 'mic' },
  { name: 'Reels', icon: 'reel' },
  { name: 'YouTube', icon: 'play' },
  { name: 'LinkedIn', icon: 'in' },
  { name: 'Newsletters', icon: 'mail' },
]

const DESK_ROWS = ROLES.map((role) => ({
  id: role.slug,
  title: role.title,
  meta: role.tagline,
  body: role.blurb,
}))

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
          <a href="#desks">Desks</a>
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
          <h1 className="home__title">
            A marketing team
            <br />
            you <em>talk to.</em>
          </h1>
          <p className="home__lede">A CMO answers your messages. Specialists do the work.</p>
          <div className="home__ctas">
            <Link className="home__button" href={me ? '/office' : '/signup'}>
              {me ? 'Open your office' : 'Sign up free'}
            </Link>
          </div>
          <p className="home__cta-note">Four quick picks. Then your CMO writes to you.</p>

          <div className="home__stage">
            <div className="home__stage-chat" aria-label="A CMO reply">
              <div className="home__stage-head">
                <span>
                  <i className="home__live-dot" aria-hidden="true" /> The CMO is working
                </span>
                <span className="home__stage-time">12s</span>
              </div>
              <div className="home__bubble home__bubble--you">
                We have $2k a month. What next?
              </div>
              <div className="home__bubble home__bubble--cmo">
                <span className="home__bubble-who">Vera · CMO</span>
                Fix the install-to-paid leak first. Then put $1,400 behind the page that works.
              </div>
              <ol className="home__mini-steps" aria-hidden="true">
                <li className="is-done">
                  <i>&#10003;</i>
                  Reading your brief
                </li>
                <li className="is-done">
                  <i>&#10003;</i>
                  Checking the office
                </li>
                <li className="is-on">
                  <i />
                  Writing the reply
                </li>
              </ol>
            </div>
            <figure className="home__stage-office">
              <PixelOffice agents={DESKS} />
              <figcaption>
                <i className="home__live-dot" aria-hidden="true" /> The office
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="home__traction" aria-label="Clients">
          <div className="home__traction-row">
            <div>
              <b>1</b>
              <span>client</span>
            </div>
            <div>
              <b>$5k+</b>
              <span>MRR</span>
            </div>
          </div>
        </section>

        <section className="home__networks" id="networks">
          <div className="home__section-head">
            <p className="home__eyebrow">Ad networks</p>
            <h2>Ads on channels people watch.</h2>
          </div>
          <p className="home__claim">Pay per 1,000 views, or a flat price at a view target.</p>
          <div className="home__chans">
            {CHANNELS.map((channel) => (
              <span className="home__chan" key={channel.name}>
                <NetworkIcon name={channel.icon} />
                {channel.name}
              </span>
            ))}
          </div>
        </section>

        <section className="home__desks" id="desks">
          <div className="home__section-head">
            <p className="home__eyebrow">The desks</p>
            <h2>One specialist for each job.</h2>
          </div>
          <FlipList rows={DESK_ROWS} />
        </section>

        <section className="home__connect" id="creators">
          <div className="home__connect-copy">
            <p className="home__eyebrow">Creators and businesses</p>
            <h2>Your team writes the ads. Creators post them.</h2>
            <p className="home__connect-lede">Set a price per view, or get matched with one creator.</p>
            <Link className="home__connect-cta" href="/networks">
              See the networks
              <span aria-hidden="true">&#8594;</span>
            </Link>
          </div>

          <div className="home__connect-art" aria-hidden="true">
            <span className="home__person">
              <AgentSprite roleSlug="brand" name="Business" size={5} />
              <b>Business</b>
            </span>
            <span className="home__wire">
              <i className="home__wire-coin">$</i>
            </span>
            <span className="home__person">
              <AgentSprite roleSlug="social" name="Creator" size={5} />
              <b>Creator</b>
            </span>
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
