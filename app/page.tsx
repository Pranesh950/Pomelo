import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { PixelOffice } from '@/components/PixelOffice'
import { currentUser } from '@/lib/auth'
import { ROLE_MAP, ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

const CHANNELS = [
  { name: 'Podcasts', icon: 'mic' },
  { name: 'Reels', icon: 'reel' },
  { name: 'YouTube', icon: 'play' },
  { name: 'LinkedIn', icon: 'in' },
  { name: 'Newsletters', icon: 'mail' },
]

/** One concrete claim per desk. A buyer can check each of these against the work. */
const DESK_CLAIMS: Record<string, string> = {
  content: 'Fills four weeks of posts from one brief.',
  seo: 'Fixes the pages that already get traffic.',
  paid: 'Runs Meta and Google to a $40 CAC target.',
  email: 'Writes the five-email welcome flow in one pass.',
  social: 'Writes hooks for eight posts a month.',
  brand: 'Gives you a palette, two fonts and logo rules.',
  analytics: 'One page a week: six numbers, three notes.',
  video: 'Cuts one clip into four formats.',
  copy: 'Writes the page, the ad and the subject line.',
}

const OTHER_DESKS = ROLES.filter((role) => role.slug !== 'cmo')

const BUDGET = [
  {
    name: 'The team',
    number: '$5k+',
    unit: 'a month',
    note: 'The CMO, all nine desks and the studio. It is what our first client pays.',
  },
  {
    name: 'Creator budget',
    number: 'from $1k',
    unit: 'a month',
    note: 'You set the ceiling. Pay per 1,000 views, or a flat price at a view target.',
  },
  {
    name: 'Network fee',
    number: '10%',
    unit: 'per payment',
    note: 'Our cut when money moves to a creator. The creator keeps 90%.',
  },
]

const FAQ = [
  {
    q: 'What happens after I sign up?',
    a: 'Four quick picks: what you sell, who buys it, your goal and your budget. Then your CMO writes the first plan.',
  },
  {
    q: 'Who does the work?',
    a: 'Your CMO plans it. The nine desks write the copy, the ads, the calendar and the report. You approve before anything goes out.',
  },
  {
    q: 'How do creators get paid?',
    a: 'You name a budget. Pay a price per 1,000 views, or one price at a view target. Polema takes 10%. The creator keeps 90%.',
  },
  {
    q: 'What does it cost?',
    a: '$5k+ a month for the team, which is what our first client pays. Creator budgets start at $1k a month. The network fee is 10%.',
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

  const cmo = ROLE_MAP.cmo
  const deskCta = me ? '/office' : '/signup'
  const deskCtaLabel = me ? 'Open your office' : 'Sign up free'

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
          <a href="#pricing">Pricing</a>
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
              <Link className="home__button" href={deskCta}>
                {deskCtaLabel}
              </Link>
            </div>
            <p className="home__cta-note">Four quick picks. Then your CMO writes to you.</p>
          </div>

          <div className="home__stage-chat" aria-label="A CMO reply">
            <div className="home__stage-head">
              <span>
                <i className="home__live-dot" aria-hidden="true" /> Vera is working on your brief
              </span>
            </div>
            <div className="home__bubble home__bubble--you">We have $2k a month. What next?</div>
            <div className="home__bubble home__bubble--cmo">
              <span className="home__bubble-who">Vera · CMO</span>
              Fix the install-to-paid leak first. Then put $1,400 behind the page that works.
            </div>
            <ol className="home__mini-steps">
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
        </section>

        <section className="home__proofline" aria-label="Proof">
          <p>
            <b>One client.</b> $5k a month, started in November. We will put their name here when
            they agree to it.
          </p>
        </section>

        <section className="home__networks" id="networks">
          <div className="home__section-head">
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
          <div className="desk-peak">
            <div className="desk-peak__copy">
              <p className="desk-peak__who">
                <AgentSprite roleSlug="cmo" name="Chief Marketing Officer" size={3} />
                Chief Marketing Officer
              </p>
              <h2 className="desk-peak__claim">Sets the budget, the channel and the order.</h2>
              <p className="desk-peak__body">{cmo.blurb}</p>
            </div>
            <figure className="desk-peak__art">
              <PixelOffice agents={DESKS} />
              <figcaption>Vera sits in the middle. The nine desks work around her.</figcaption>
            </figure>
          </div>

          <h2 className="desk-grid__title">The nine desks.</h2>
          <ul className="desk-grid">
            {OTHER_DESKS.map((role) => (
              <li className="desk" key={role.slug}>
                <AgentSprite roleSlug={role.slug} name={role.title} size={2} />
                <span className="desk__name">{role.title}</span>
                <span className="desk__claim">{DESK_CLAIMS[role.slug]}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="home__connect" id="creators">
          <div className="home__connect-copy">
            <h2>Your team writes the ads. Creators post them.</h2>
            <p className="home__connect-lede">
              Set a price per view, or get matched with one creator.
            </p>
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

        <section className="home__who" id="for">
          <h2 className="home__h2">Who this is for.</h2>
          <div className="who">
            <article>
              <h3>A founder with no marketing hire.</h3>
              <p>You sell and you build. Marketing happens at night. The CMO is your first hire.</p>
            </article>
            <article>
              <h3>A team of two to twenty.</h3>
              <p>
                One person runs marketing part time. The desks take the writing, the calendar and
                the report.
              </p>
            </article>
            <article>
              <h3>A studio that ships for clients.</h3>
              <p>More briefs than you can staff. Each client gets a plan and a calendar.</p>
            </article>
          </div>
        </section>

        <section className="home__pricing" id="pricing">
          <h2 className="home__h2">What it costs.</h2>
          <div className="price-list">
            {BUDGET.map((row) => (
              <div className="price-row" key={row.name}>
                <span className="price-row__name">{row.name}</span>
                <span className="price-row__num">
                  <b>{row.number}</b> {row.unit}
                </span>
                <span className="price-row__note">{row.note}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="home__faq" id="faq">
          <h2 className="home__h2">Questions.</h2>
          <div className="faq">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="home__end">
          <h2>
            Four picks. Then <em>your CMO</em> writes.
          </h2>
          <p>No card needed. Your CMO writes first.</p>
          <div className="home__ctas">
            <Link className="home__button" href={deskCta}>
              {deskCtaLabel}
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
