import Link from 'next/link'
import { AgentSprite } from '@/components/AgentSprite'
import { PixelOffice } from '@/components/PixelOffice'
import { currentUser } from '@/lib/auth'
import { ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

const NETWORKS = [
  {
    name: 'Podcasts',
    line: 'Host-read spots inside the shows your buyers already finish.',
    icon: 'mic',
  },
  {
    name: 'Reels',
    line: 'Short vertical video from creators your buyers follow daily.',
    icon: 'reel',
  },
  {
    name: 'YouTube',
    line: 'Dedicated segments and integrations that keep the demo in frame.',
    icon: 'play',
  },
  {
    name: 'LinkedIn',
    line: 'Founder and operator posts inside your category, not the feed.',
    icon: 'in',
  },
  {
    name: 'Newsletters',
    line: 'One sponsor slot in a letter people open on purpose.',
    icon: 'mail',
  },
]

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
        <svg viewBox="0 0 24 24" width="20" height="20" {...stroke}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
        </svg>
      )}
      {name === 'reel' && (
        <svg viewBox="0 0 24 24" width="20" height="20" {...stroke}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <path d="M8 3l8 18M16 3L8 21M3 8h18M3 16h18" />
        </svg>
      )}
      {name === 'play' && (
        <svg viewBox="0 0 24 24" width="20" height="20" {...stroke}>
          <rect x="2.5" y="5" width="19" height="14" rx="4" />
          <path d="M10 9.2l5 2.8-5 2.8z" fill="currentColor" stroke="none" />
        </svg>
      )}
      {name === 'in' && (
        <svg viewBox="0 0 24 24" width="20" height="20" {...stroke}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M7.5 10v7M7.5 7.2v.1M11.5 17v-4a2.2 2.2 0 0 1 4.4 0v4" />
        </svg>
      )}
      {name === 'mail' && (
        <svg viewBox="0 0 24 24" width="20" height="20" {...stroke}>
          <rect x="2.5" y="5" width="19" height="14" rx="3" />
          <path d="M3.5 7l8.5 6 8.5-6" />
        </svg>
      )}
    </span>
  )
}

export default async function Home() {
  const me = await currentUser()
  const primary = me ? '/office' : '/signup'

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
          <a href="#networks">Networks</a>
          <a href="#how">How it works</a>
          <a href="#desks">Desks</a>
        </nav>
        <div className="home__nav-actions">
          {me ? (
            <Link className="home__button home__button--small" href={primary}>
              Open your office
            </Link>
          ) : (
            <>
              <Link className="home__quiet" href="/login">
                Log in
              </Link>
              <Link className="home__button home__button--small" href={primary}>
                Start free
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="home__hero">
          <p className="home__eyebrow">
            <span aria-hidden="true">●</span> The marketing department, staffed
          </p>
          <h1 className="home__title">
            Marketing that ships
            <br />
            from <em>one chat.</em>
          </h1>
          <p className="home__lede">
            A CMO who plans the work, writes it and measures it. Brief once, then watch the office
            turn it into campaigns, copy and creator deals.
          </p>
          <div className="home__ctas">
            <Link className="home__button" href={primary}>
              Open your office
            </Link>
            <a className="home__button home__button--ghost" href="#networks">
              See the networks
            </a>
          </div>
          <ul className="home__proof">
            <li>Nine specialist desks</li>
            <li>Five creator formats</li>
            <li>One thread</li>
          </ul>

          <div className="home__stage">
            <div className="home__stage-chat" aria-label="A CMO reply">
              <div className="home__stage-head">
                <span>
                  <i className="home__live-dot" aria-hidden="true" /> The CMO is working
                </span>
                <span className="home__stage-time">12s</span>
              </div>
              <div className="home__bubble home__bubble--you">
                We have $2k a month. What is the next 30 days?
              </div>
              <div className="home__bubble home__bubble--cmo">
                <span className="home__bubble-who">Vera · CMO</span>
                Fix the install-to-paid leak first. Then put $1,400 behind the page that already
                converts.
              </div>
              <ol className="home__mini-steps" aria-hidden="true">
                <li className="is-done">
                  <i>&#10003;</i>
                  Reading your brief
                </li>
                <li className="is-done">
                  <i>&#10003;</i>
                  Searching the office
                </li>
                <li className="is-on">
                  <i />
                  Thinking through it
                </li>
                <li>
                  <i />
                  Writing the reply
                </li>
              </ol>
            </div>
            <figure className="home__stage-office">
              <PixelOffice agents={DESKS} />
              <figcaption>
                <i className="home__live-dot" aria-hidden="true" /> The office, always on
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="home__traction" aria-label="Clients">
          <p className="home__eyebrow">Already running</p>
          <div className="home__traction-row">
            <div>
              <b>2</b>
              <span>clients on Polema</span>
            </div>
            <div>
              <b>$5k+</b>
              <span>MRR each, every month</span>
            </div>
          </div>
        </section>

        <section className="home__networks" id="networks">
          <div className="home__section-head">
            <p className="home__eyebrow">Built-in ad networks</p>
            <h2>Reach real audiences, not the auction.</h2>
            <p>
              Connect podcasts, Reels, YouTube, LinkedIn and newsletters. One brief reaches creators
              who already have your buyers.
            </p>
          </div>

          <div className="home__claims">
            <div>
              <b>Ultra-low CPMs</b>
              <span>You pay for a creator&rsquo;s audience, not a bidding war.</span>
            </div>
            <div>
              <b>Great conversion</b>
              <span>Warm audience, native format, one clear offer.</span>
            </div>
          </div>

          <div className="home__net-grid">
            {NETWORKS.map((network) => (
              <article className="home__net" key={network.name}>
                <NetworkIcon name={network.icon} />
                <h3>{network.name}</h3>
                <p>{network.line}</p>
              </article>
            ))}
          </div>

          <p className="home__net-foot">
            Place a creator brief from the same thread. The CMO matches the format, writes the script
            and tracks the result.
          </p>
        </section>

        <section className="home__how" id="how">
          <div className="home__section-head home__section-head--left">
            <p className="home__eyebrow">How it works</p>
            <h2>Three moves, one thread.</h2>
          </div>
          <ol className="home__steps">
            <li>
              <span>01</span>
              <h3>Brief your CMO</h3>
              <p>
                Answer four short screens at sign-up. The CMO keeps your buyer, goal and numbers on
                hand.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>Pick the work</h3>
              <p>
                Ask for a plan, a launch, a campaign or a creator deal. The office writes the actual
                asset.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Ship and read it</h3>
              <p>
                Every reply ends with the next three steps. Every run shows what happened and how
                long it took.
              </p>
            </li>
          </ol>
        </section>

        <section className="home__desks" id="desks">
          <div className="home__section-head home__section-head--left">
            <p className="home__eyebrow">The desks</p>
            <h2>Hire the specialist the work needs.</h2>
            <p>Start with the CMO. Add a desk when a brief needs a pair of hands.</p>
          </div>
          <div className="home__desk-grid">
            {ROLES.map((role) => (
              <article className="home__desk" key={role.slug}>
                <AgentSprite roleSlug={role.slug} name={role.slug} size={2} />
                <div>
                  <h3>{role.title}</h3>
                  <p>{role.tagline}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="home__strip" aria-label="The office">
          <div className="home__strip-copy">
            <p className="home__eyebrow">The office</p>
            <h2>Pixels for the people. Paper for the work.</h2>
            <p>
              The floor is a small live window, not the product. Your chats, files and deliverables
              stay in the workspace.
            </p>
            <Link className="home__button home__button--ghost" href={primary}>
              Walk in
            </Link>
          </div>
          <div className="home__strip-office">
            <PixelOffice agents={DESKS} />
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
        <span className="home__foot-note">A marketing office, staffed.</span>
        <span className="home__foot-links">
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
