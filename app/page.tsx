import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AgreeScene, FindScene, RunScene } from '@/components/CreatorScenes'
import { FlipList } from '@/components/FlipList'
import { InView } from '@/components/InView'
import { PixelOffice } from '@/components/PixelOffice'
import { VeraChat } from '@/components/VeraChat'
import { currentUser } from '@/lib/auth'
import { ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const DESKS = [{ sprite: 4 }, { sprite: 1 }, { sprite: 2 }, { sprite: 3 }]

const CHANNELS = ['Podcasts', 'Reels', 'YouTube', 'LinkedIn', 'Newsletters']

const DESK_ROWS = ROLES.map((role) => ({ id: role.slug, title: role.title }))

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
  const ctaLabel = me ? 'Open your office' : 'Get started'

  return (
    <div className="home">
      <header className="home__nav">
        <div className="home__nav-inner">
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
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="home__hero">
          <div className="home__hero-copy">
            <p className="home__kicker">Ten specialists. One chat.</p>
            <h1 className="home__title">
              A marketing team
              <br />
              you <em>talk to.</em>
            </h1>
            <p className="home__lede">A CMO answers. Specialists do the work.</p>
            <Link className="home__button" href={cta}>
              {ctaLabel}
            </Link>
          </div>
          <div className="home__chat-wrap">
            <VeraChat />
          </div>
        </section>

        <section className="home__networks" id="networks">
          <p className="home__kicker">
            <span>01</span> — Where the ads run
          </p>
          <h2 className="home__h2">One brief. Ads where people watch.</h2>
          <p className="home__channels">
            {CHANNELS.map((channel) => (
              <span className="home__channel" key={channel}>
                {channel}
              </span>
            ))}
          </p>
        </section>

        <section className="home__desks" id="desks">
          <p className="home__kicker">
            <span>02</span> — The agents
          </p>
          <h2 className="home__h2">Manage your agents from one view.</h2>
          <figure className="home__office">
            <PixelOffice agents={DESKS} />
          </figure>
          <FlipList rows={DESK_ROWS} />
        </section>

        <section className="home__connect" id="creators">
          <div className="home__connect-inner">
            <p className="home__kicker">
              <span>03</span> — Creators
            </p>
            <h2>Your agents connect you with creators, agree the fee and run the campaign.</h2>
            <p className="home__connect-lede">
              They find the right people, negotiate the price and keep the ads moving.
            </p>
            <ol className="home__connect-steps">
              <li>
                <InView className="home__connect-step-art" ariaHidden>
                  <FindScene />
                </InView>
                <span className="home__connect-step-label">Find</span>
                <p className="home__connect-step-line">
                  Your agents match you with creators who fit the brand.
                </p>
              </li>
              <li>
                <InView className="home__connect-step-art" ariaHidden>
                  <AgreeScene />
                </InView>
                <span className="home__connect-step-label">Agree</span>
                <p className="home__connect-step-line">They negotiate the fee and the brief.</p>
              </li>
              <li>
                <InView className="home__connect-step-art" ariaHidden>
                  <RunScene />
                </InView>
                <span className="home__connect-step-label">Run</span>
                <p className="home__connect-step-line">
                  They run the campaign and track the results.
                </p>
              </li>
            </ol>
          </div>
        </section>
      </main>

      <footer className="home__foot">
        <div className="home__foot-inner">
          <Link className="home__brand home__brand--foot" href="/">
            <span className="home__mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            Polema
          </Link>
          <span className="home__foot-links">
            <Link href="/networks">Networks</Link>
            <Link href="/login">Log in</Link>
            <a href="https://github.com/pixel-agents-hq/pixel-agents" rel="noreferrer" target="_blank">
              Pixel Agents (MIT)
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
