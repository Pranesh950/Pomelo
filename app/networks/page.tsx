import Link from 'next/link'
import { AgentSprite } from '@/components/AgentSprite'

export const metadata = {
  title: 'Polema: the creator networks',
  description: 'Two networks that connect businesses to creators. Set a bounty or get matched one on one.',
}

const BOUNTY_STEPS = [
  { title: 'You set the bounty', body: 'Price, format and ceiling. Your call.' },
  { title: 'Creators apply', body: 'They send a pitch and their numbers.' },
  { title: 'You pick the cut', body: 'Nothing runs until you agree.' },
  { title: 'Polema settles', body: 'One invoice, paid on the agreed terms.' },
]

const MATCH_STEPS = [
  { title: 'You send the brief', body: 'One message to the CMO.' },
  { title: 'We pick one name', body: 'Matched to your budget.' },
  { title: 'You meet them', body: 'Terms before anything is filmed.' },
  { title: 'We handle the money', body: 'One payment and a 10% fee.' },
]

export default function Networks() {
  return (
    <div className="home nets">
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
          <Link href="/">Home</Link>
          <a href="#bounty">Bounty</a>
          <a href="#match">One to one</a>
        </nav>
        <div className="home__nav-actions">
          <Link className="home__quiet" href="/login">
            Log in
          </Link>
          <Link className="home__button home__button--small" href="/signup">
            Open your office
          </Link>
        </div>
      </header>

      <main>
        <section className="home__hero nets__hero">
          <p className="home__eyebrow">The networks</p>
          <h1 className="home__title">Two ways to pay creators.</h1>
          <p className="home__lede">Your agents write the ads. Creators with the audience run them.</p>
        </section>

        <section className="nets__band" aria-label="The two networks">
          <article className="nets__card" id="bounty">
            <div className="nets__card-head">
              <span className="nets__num">01</span>
              <h2>Bounty network</h2>
              <p className="nets__tagline">You set the terms. Creators apply.</p>
            </div>
            <p className="nets__body">
              Name a price in any format. $50 per 1,000 views, or $1,000 at 100,000 views. Reels,
              YouTube and TikTok creators apply.
            </p>
            <ol className="nets__steps">
              {BOUNTY_STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="nets__step-num">{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="nets__best">Best for: launches and new angles.</p>
          </article>

          <article className="nets__card" id="match">
            <div className="nets__card-head">
              <span className="nets__num">02</span>
              <h2>One to one</h2>
              <p className="nets__tagline">We match you with a creator. No auction.</p>
            </div>
            <p className="nets__body">
              We bring one creator from the roster we already recruited. You hear the idea and the
              price before you commit.
            </p>
            <ol className="nets__steps">
              {MATCH_STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="nets__step-num">{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="nets__best">Best for: bigger budgets and long deals.</p>
          </article>
        </section>

        <section className="nets__fee">
          <b>10%</b>
          <div>
            <span>of every payment that moves through a network. The creator keeps 90%.</span>
            <p className="nets__fee-note">The subscription stays small. The network is the money.</p>
          </div>
        </section>

        <section className="nets__sides">
          <article className="nets__side">
            <AgentSprite roleSlug="brand" name="Business" size={4} />
            <h3>For businesses</h3>
            <ul>
              <li>One brief in the chat.</li>
              <li>Creators apply, or we bring one.</li>
              <li>You approve every clip.</li>
            </ul>
          </article>
          <article className="nets__side">
            <AgentSprite roleSlug="social" name="Creator" size={4} />
            <h3>For creators</h3>
            <ul>
              <li>Paid briefs on Reels, YouTube and TikTok.</li>
              <li>One to one deals from our roster.</li>
              <li>You keep 90%.</li>
            </ul>
          </article>
        </section>

        <section className="nets__cta">
          <h2>Bring the budget. We bring the audience.</h2>
          <div className="home__ctas">
            <Link className="home__button" href="/signup">
              Open your office
            </Link>
            <Link className="home__button home__button--ghost" href="/">
              Back to the landing page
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
          <Link href="/">Home</Link>
          <Link href="/login">Log in</Link>
          <Link href="/signup">Sign up</Link>
        </span>
      </footer>
    </div>
  )
}
