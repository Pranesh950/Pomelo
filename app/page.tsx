import Link from 'next/link'
import { AgentSprite } from '@/components/AgentSprite'
import { Desk, LockBadge } from '@/components/Desk'
import { RoomWall } from '@/components/RoomWall'
import { currentUser } from '@/lib/auth'
import { CHANNELS } from '@/lib/channels'
import { ROLES } from '@/lib/roles'

const STEPS = [
  {
    title: 'Meet the CMO',
    body: 'Your first agent is included. Ask it about positioning, ICP, budget or metrics and it answers with a framework you can act on the same day.',
  },
  {
    title: 'Hire as work shows up',
    body: 'Nine roles, each with a monthly rate and its own playbooks. Budget is finite, so the org chart becomes a real decision instead of a wish list.',
  },
  {
    title: 'Connect your channels',
    body: 'Analytics, ads, email, CRM. Connected channels appear in the agent’s answers and unlock the playbooks that need real numbers.',
  },
]

const PREVIEW = [
  { role: 'cmo', name: 'Mona' },
  { role: 'content', name: '' },
  { role: 'seo', name: '' },
  { role: 'paid', name: '' },
  { role: 'email', name: '' },
  { role: 'brand', name: '' },
]

export const dynamic = 'force-dynamic'

export default async function Home() {
  const me = await currentUser()
  const primary = me ? '/office' : '/signup'
  const primaryLabel = me ? 'Back to the office' : 'Sign up free'

  return (
    <div className="wrap">
      <header className="nav">
        <Link className="brand" href="/">
          <span className="brand__mark" aria-hidden="true">
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
          </span>
          <span>
            PIXEL DEPT.
            <br />
            <span className="brand__sub">MARKETING OFFICE</span>
          </span>
        </Link>
        <nav className="nav__links">
          <a href="#how">How it works</a>
          <a href="#roster">Roster</a>
          <a href="#channels">Channels</a>
        </nav>
        <div className="nav__cta">
          {me ? (
            <Link className="btn btn--sm" href="/office">
              Office
            </Link>
          ) : (
            <>
              <Link className="btn btn--sm btn--ghost" href="/login">
                Log in
              </Link>
              <Link className="btn btn--sm" href="/signup">
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">A marketing department of AI agents</p>
            <h1>
              Hire the marketing department you <em>cannot afford</em>.
            </h1>
            <p className="lede">
              Pixel Dept. is a pixel-art office staffed by AI marketing agents. You start with one CMO who
              has actual opinions. Add specialists as the work shows up: nine desks, one floor, no meetings.
            </p>
            <div className="actions">
              <Link className="btn" href={primary}>
                {primaryLabel}
              </Link>
              {!me && (
                <Link className="btn btn--ghost" href="/login">
                  I already have an office
                </Link>
              )}
            </div>
            <ul className="facts">
              <li>CMO included</li>
              <li>8 specialists to hire</li>
              <li>11 channels</li>
            </ul>
          </div>

          <div className="hero-art">
            <div className="hero-art__tag">Preview</div>
            <div className="room">
              <div className="room__wall">
                <RoomWall />
              </div>
              <div className="room__floor">
                <div className="desks">
                  {PREVIEW.map((station) => {
                    const role = ROLES.find((r) => r.slug === station.role)!
                    const hired = Boolean(station.name)
                    return (
                      <div
                        key={station.role}
                        className={hired ? 'station station--active' : 'station station--locked'}
                      >
                        <span className="station__art">
                          <span className="station__sprite">
                            {hired ? (
                              <AgentSprite roleSlug={station.role} name={station.name} size={3} />
                            ) : (
                              <LockBadge />
                            )}
                          </span>
                          <Desk empty={!hired} />
                        </span>
                        <span className="station__plate">
                          <span className="station__name">{hired ? station.name : 'Open desk'}</span>
                          <span className="station__role">{hired ? role.plate : `Hire · $${role.rate}`}</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
                <p className="room__hint">Your first floor, on day one</p>
              </div>
              <div className="room__scan" />
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="section__head">
            <div>
              <p className="eyebrow">How it works</p>
              <h2>One room, one budget, nine specialists</h2>
            </div>
            <p>
              No seats to buy in blocks, no onboarding calls. Every hire has a rate, a focus and a stack of
              documents it can produce on demand.
            </p>
          </div>
          <div className="steps">
            {STEPS.map((step, index) => (
              <article className="step panel" key={step.title}>
                <div className="step__num">0{index + 1}</div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="roster">
          <div className="section__head">
            <div>
              <p className="eyebrow">The roster</p>
              <h2>Who you can put on the floor</h2>
            </div>
            <p>Every role ships with marketing knowledge and two playbooks it can turn into a document.</p>
          </div>
          <div className="roster">
            {ROLES.map((role) => (
              <article className="role-card panel" key={role.slug}>
                <div className="role-card__top">
                  <AgentSprite roleSlug={role.slug} name={role.slug} size={2} />
                  <span className={role.rate === 0 ? 'role-card__rate role-card__free' : 'role-card__rate'}>
                    {role.rate === 0 ? 'Included' : `$${role.rate}/mo`}
                  </span>
                </div>
                <h4>{role.title}</h4>
                <p>{role.blurb}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="channels">
          <div className="section__head">
            <div>
              <p className="eyebrow">Channels</p>
              <h2>Connect the tools the work already lives in</h2>
            </div>
            <p>
              Your agents answer against the channels you connect. Attach an account once and every specialist
              that uses it picks it up.
            </p>
          </div>
          <div className="strip">
            {CHANNELS.map((channel) => (
              <span className="chip" key={channel.id}>
                {channel.name}
              </span>
            ))}
          </div>
        </section>

        <section className="cta-band panel">
          <div>
            <h2>Start with one CMO. Build the rest when the queue gets real.</h2>
            <p className="small muted" style={{ marginTop: 10 }}>
              Free to start. One desk included, nine to fill.
            </p>
          </div>
          <Link className="btn" href={primary}>
            {primaryLabel}
          </Link>
        </section>
      </main>

      <footer className="footer">
        <span>PIXEL DEPT. © {new Date().getFullYear()}</span>
        <span>
          {me ? (
            <Link href="/office">Office</Link>
          ) : (
            <>
              <Link href="/login">Log in</Link> · <Link href="/signup">Sign up</Link>
            </>
          )}
        </span>
      </footer>
    </div>
  )
}
