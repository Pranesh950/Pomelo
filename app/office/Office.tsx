'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { OfficeRoom, SPOTS } from '@/components/OfficeRoom'
import { CHANNELS, type Channel } from '@/lib/channels'
import { ROLES, ROLE_MAP } from '@/lib/roles'
import type { AgentData, DocData, MessageData, OfficeData } from '@/lib/types'

type Result = { ok: boolean; error?: string } & Record<string, unknown>
type Drawer = 'roster' | 'inbox' | 'chat' | null

const CHIPS = ['Audit our landing page', 'Write three launch tweets', 'Plan next week of content']

async function call(payload: Record<string, unknown>): Promise<Result> {
  try {
    const response = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return (await response.json()) as Result
  } catch {
    return { ok: false, error: 'The office is not reachable right now.' }
  }
}

function Status({ agent }: { agent: AgentData }) {
  if (agent.approved) {
    return (
      <span className="badge badge--done" title="Approved">
        ✓
      </span>
    )
  }
  if (agent.paused) {
    return (
      <span className="badge badge--wait" title="Paused">
        ❙❙
      </span>
    )
  }
  return (
    <span className="badge badge--busy" title="Working">
      <i />
      <i />
      <i />
    </span>
  )
}

function statusText(agent: AgentData) {
  if (agent.approved) return 'Approved and sent back to the CMO'
  if (agent.paused) return 'Paused'
  return 'Working on a CMO task'
}

export function Office({ data }: { data: OfficeData }) {
  const router = useRouter()
  const [agents, setAgents] = useState<AgentData[]>(data.agents)
  const [messages, setMessages] = useState<MessageData[]>(data.messages)
  const [documents, setDocuments] = useState<DocData[]>(data.documents)
  const [channels, setChannels] = useState(data.channels)
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [flight, setFlight] = useState(false)

  const cmo = useMemo(() => agents.find((agent) => agent.role === 'cmo') ?? null, [agents])
  const specialists = useMemo(() => agents.filter((agent) => agent.role !== 'cmo'), [agents])
  const cmoMessages = useMemo(
    () => (cmo ? messages.filter((message) => message.agentId === cmo.id) : []),
    [cmo, messages],
  )
  const desk = useMemo(
    () => (selected ? agents.find((agent) => agent.id === selected) ?? null : null),
    [agents, selected],
  )
  const deskMessages = useMemo(
    () => (desk ? messages.filter((message) => message.agentId === desk.id) : []),
    [desk, messages],
  )
  const document = useMemo(
    () => (preview ? documents.find((doc) => doc.id === preview) ?? null : null),
    [documents, preview],
  )
  const online = agents.filter((agent) => !agent.paused).length

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSelected(null)
      setDrawer(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!flight) return
    const timer = window.setTimeout(() => setFlight(false), 1800)
    return () => window.clearTimeout(timer)
  }, [flight])

  async function send(text: string) {
    const value = text.trim()
    if (!cmo || !value || busy) return

    setBusy('chat')
    setError('')
    setInput('')
    const optimistic: MessageData = {
      id: `sent-${Date.now()}`,
      agentId: cmo.id,
      author: 'you',
      body: value,
    }
    setMessages((prev) => [...prev, optimistic])

    const result = await call({ type: 'chat', agentId: cmo.id, message: value })
    setBusy(null)

    if (!result.ok) {
      setMessages((prev) => prev.filter((message) => message.id !== optimistic.id))
      setInput(value)
      setError(result.error ?? 'That message did not send.')
      return
    }

    if (result.body) {
      setMessages((prev) => [
        ...prev,
        {
          id: `reply-${Date.now()}`,
          agentId: cmo.id,
          author: 'agent',
          body: String(result.body),
        },
      ])
    }
    setFlight(true)
  }

  async function hire(slug: string) {
    if (busy) return
    setBusy(`hire-${slug}`)
    setError('')

    const result = await call({ type: 'hire', role: slug })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That desk is taken.')
      return
    }

    setAgents((prev) => [
      ...prev,
      {
        id: String(result.agentId),
        role: slug,
        name: String(result.name ?? ROLE_MAP[slug]?.title ?? 'Agent'),
        approved: false,
        paused: false,
      },
    ])
    setDrawer(null)
  }

  async function runPlaybook(agentId: string, playbookId: string) {
    if (busy) return
    setBusy(`playbook-${playbookId}`)
    setError('')

    const result = await call({ type: 'playbook', agentId, playbookId })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That playbook could not be pulled.')
      return
    }

    const doc = result.doc as DocData | undefined
    if (doc) {
      setDocuments((prev) => [doc, ...prev.filter((item) => item.id !== doc.id)])
      setDrawer('inbox')
      setPreview(doc.id)
    }
  }

  async function setFlag(kind: 'approve' | 'pause', agent: AgentData, value: boolean) {
    if (busy) return
    setBusy(`${kind}-${agent.id}`)
    setError('')

    const result = await call({
      type: kind,
      agentId: agent.id,
      ...(kind === 'approve' ? { approved: value } : { paused: value }),
    })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That change did not stick.')
      return
    }

    setAgents((prev) =>
      prev.map((item) =>
        item.id === agent.id
          ? kind === 'approve'
            ? { ...item, approved: value }
            : { ...item, paused: value }
          : item,
      ),
    )
  }

  async function connect(channel: Channel) {
    if (busy) return
    const account = channel.placeholder
    setBusy(`channel-${channel.id}`)
    setError('')

    const result = await call({ type: 'connect', provider: channel.id, account })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That channel did not connect.')
      return
    }

    setChannels((prev) => [
      ...prev.filter((item) => item.provider !== channel.id),
      { provider: channel.id, account },
    ])
  }

  async function disconnect(channel: Channel) {
    if (busy) return
    setBusy(`channel-${channel.id}`)
    setError('')

    const result = await call({ type: 'disconnect', provider: channel.id })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That channel did not disconnect.')
      return
    }

    setChannels((prev) => prev.filter((item) => item.provider !== channel.id))
  }

  async function signOut() {
    await call({ type: 'logout' })
    router.push('/')
    router.refresh()
  }

  function askRevision(agent: AgentData) {
    setSelected(null)
    setDrawer('chat')
    setInput(`Ask ${agent.name} to revise the last draft, then resend it.`)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send(input)
  }

  return (
    <div className="office">
      <header className="pill pill--left">
        <button className="pill__button" onClick={() => setDrawer(drawer === 'roster' ? null : 'roster')}>
          <span className="pill__mark" aria-hidden="true">
            <i /> <i /> <i /> <i />
          </span>
          <span>
            POLEMA
            <small>{data.me.company}</small>
          </span>
        </button>
        <span className="pill__status">
          <b className="live" aria-hidden="true" />
          {online} {online === 1 ? 'agent' : 'agents'} online
        </span>
        <button className="pill__quit" onClick={signOut} disabled={busy === 'logout'}>
          Sign out
        </button>
      </header>

      <button
        className="pill pill--right"
        onClick={() => setDrawer(drawer === 'inbox' ? null : 'inbox')}
      >
        <span className="pill__inbox">Campaign inbox</span>
        <span className="pill__count">{documents.length} ready</span>
      </button>

      <div className="office__scene">
        <OfficeRoom />
        <div className="office__spots">
          {SPOTS.map((spot, index) => {
            if (index === 0) {
              if (!cmo) {
                return (
                  <span key={spot.key} className="spot" style={{ left: `${spot.left}%`, top: `${spot.top}%` }}>
                    <span className="spot__empty">Your CMO</span>
                  </span>
                )
              }
              return (
                <button
                  key={spot.key}
                  className="spot spot--cmo"
                  style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
                  onClick={() => setDrawer('chat')}
                  aria-label={`Talk to ${cmo.name}, your CMO`}
                >
                  <span className="spot__crown">CMO</span>
                  <span className="spot__sprite">
                    <AgentSprite roleSlug={cmo.role} name={cmo.name} size={3} />
                  </span>
                  <span className="spot__plate">
                    {cmo.name}
                    <Status agent={cmo} />
                  </span>
                  <span className="tip">
                    <b>{cmo.name}</b>
                    <small>{statusText(cmo)} · click to talk</small>
                  </span>
                </button>
              )
            }

            const agent = specialists[index - 1]
            if (!agent) {
              return (
                <span key={spot.key} className="spot" style={{ left: `${spot.left}%`, top: `${spot.top}%` }}>
                  <button className="spot__empty" onClick={() => setDrawer('roster')}>
                    Open desk
                  </button>
                </span>
              )
            }

            const role = ROLE_MAP[agent.role] ?? null
            const last = messages.find((message) => message.agentId === agent.id && message.author === 'agent')
            return (
              <button
                key={spot.key}
                className="spot spot--pod"
                style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
                onClick={() => setSelected(agent.id)}
                aria-label={`Open ${agent.name}'s desk`}
              >
                <span className="spot__sprite">
                  <AgentSprite roleSlug={agent.role} name={agent.name} size={2} />
                </span>
                <span className="spot__plate">
                  {agent.name}
                  <Status agent={agent} />
                </span>
                <span className="tip">
                  <b>
                    {agent.name} · {role?.title ?? 'Specialist'}
                  </b>
                  <small>{last ? last.body.replace(/\s+/g, ' ').slice(0, 52) : 'Waiting for a brief'}</small>
                </span>
              </button>
            )
          })}
        </div>

        {flight && (
          <>
            <span className="plane plane--a" aria-hidden="true" />
            <span className="plane plane--b" aria-hidden="true" />
          </>
        )}
      </div>

      <form className="bar" onSubmit={onSubmit}>
        <div className="bar__chips">
          {CHIPS.map((chip) => (
            <button key={chip} type="button" className="chip" onClick={() => setInput(chip)}>
              {chip}
            </button>
          ))}
        </div>
        <div className="bar__row">
          <input
            className="bar__input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Tell your CMO what to launch next..."
            aria-label="Message your CMO"
          />
          <button className="btn" type="submit" disabled={busy === 'chat' || !input.trim()}>
            {busy === 'chat' ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>

      {error && (
        <p className="office__error" role="alert">
          {error}
        </p>
      )}

      {drawer && (
        <aside className="drawer" aria-label={drawer === 'inbox' ? 'Campaign inbox' : drawer === 'chat' ? 'Your CMO' : 'The roster'}>
          <div className="drawer__head">
            <div>
              <p className="eyebrow">
                {drawer === 'inbox' ? 'Campaign inbox' : drawer === 'chat' ? 'Your CMO' : 'The roster'}
              </p>
              <h2>
                {drawer === 'inbox'
                  ? `${documents.length} ${documents.length === 1 ? 'deliverable' : 'deliverables'}`
                  : drawer === 'chat'
                    ? cmo?.name ?? 'CMO'
                    : `${agents.length} on the floor`}
              </h2>
            </div>
            <button className="drawer__close" onClick={() => setDrawer(null)} aria-label="Close">
              ×
            </button>
          </div>

          {drawer === 'inbox' && (
            <div className="drawer__body">
              {documents.length === 0 && (
                <p className="muted small">
                  Nothing waiting. Ask your CMO for a playbook and the finished document lands here.
                </p>
              )}
              {documents.map((doc) => {
                const owner = agents.find((agent) => agent.id === doc.agentId) ?? null
                return (
                  <button
                    key={doc.id}
                    className={preview === doc.id ? 'doc doc--open' : 'doc'}
                    onClick={() => setPreview(preview === doc.id ? null : doc.id)}
                  >
                    <span className="doc__title">{doc.title}</span>
                    <small>
                      {owner ? owner.name : 'CMO'} · {new Date(doc.createdAt).toLocaleDateString()}
                    </small>
                  </button>
                )
              })}
              {document && (
                <div className="drawer__paper">
                  <div className="drawer__paper-head">
                    <b>{document.title}</b>
                    <button
                      className="link"
                      onClick={() => {
                        setDrawer('chat')
                        setInput(`Revise ${document.title}.`)
                      }}
                    >
                      Ask CMO to revise
                    </button>
                  </div>
                  <pre className="drawer__doc">{document.body}</pre>
                </div>
              )}
            </div>
          )}

          {drawer === 'chat' && cmo && (
            <div className="drawer__chat">
              <div className="drawer__thread">
                {cmoMessages.length === 0 && <p className="muted small">Say what you want to launch.</p>}
                {cmoMessages.map((message) => (
                  <div key={message.id} className={message.author === 'you' ? 'msg msg--you' : 'msg'}>
                    <span className="msg__who">{message.author === 'you' ? 'You' : cmo.name}</span>
                    <p className="msg__body">{message.body}</p>
                  </div>
                ))}
              </div>
              <div className="drawer__playbooks">
                {ROLE_MAP.cmo?.playbooks.map((playbook) => (
                  <button
                    key={playbook.id}
                    className="chip chip--playbook"
                    onClick={() => runPlaybook(cmo.id, playbook.id)}
                    disabled={busy === `playbook-${playbook.id}`}
                  >
                    {busy === `playbook-${playbook.id}` ? 'Pulling…' : playbook.title}
                  </button>
                ))}
              </div>
              <form className="drawer__compose" onSubmit={onSubmit}>
                <input
                  className="bar__input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Message your CMO..."
                  aria-label="Message your CMO"
                />
                <button className="btn" type="submit" disabled={busy === 'chat' || !input.trim()}>
                  Send
                </button>
              </form>
            </div>
          )}

          {drawer === 'roster' && (
            <div className="drawer__body">
              <h3 className="drawer__label">On the floor</h3>
              {agents.map((agent) => {
                const role = ROLE_MAP[agent.role] ?? null
                return (
                  <button
                    key={agent.id}
                    className="row"
                    onClick={() => {
                      if (agent.role === 'cmo') setDrawer('chat')
                      else setSelected(agent.id)
                    }}
                  >
                    <AgentSprite roleSlug={agent.role} name={agent.name} size={1} />
                    <span className="row__text">
                      <b>{agent.name}</b>
                      <small>{role?.title ?? agent.role}</small>
                    </span>
                    <Status agent={agent} />
                  </button>
                )
              })}

              <h3 className="drawer__label">Hire</h3>
              {ROLES.filter((role) => !agents.some((agent) => agent.role === role.slug)).map((role) => (
                <div className="row row--hire" key={role.slug}>
                  <AgentSprite roleSlug={role.slug} name={role.slug} size={1} />
                  <span className="row__text">
                    <b>{role.title}</b>
                    <small>{role.plate}</small>
                  </span>
                  <button
                    className="mini"
                    onClick={() => hire(role.slug)}
                    disabled={busy === `hire-${role.slug}`}
                  >
                    {busy === `hire-${role.slug}` ? 'Adding…' : 'Hire'}
                  </button>
                </div>
              ))}

              <h3 className="drawer__label">Channels</h3>
              {CHANNELS.map((channel) => {
                const live = channels.find((item) => item.provider === channel.id)
                return (
                  <div className="row row--channel" key={channel.id}>
                    <span className="row__text">
                      <b>{channel.name}</b>
                      <small>{live ? live.account : channel.note}</small>
                    </span>
                    {live ? (
                      <button
                        className="mini mini--ghost"
                        onClick={() => disconnect(channel)}
                        disabled={busy === `channel-${channel.id}`}
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        className="mini"
                        onClick={() => connect(channel)}
                        disabled={busy === `channel-${channel.id}`}
                      >
                        {busy === `channel-${channel.id}` ? 'Linking…' : 'Connect'}
                      </button>
                    )}
                  </div>
                )
              })}

              <h3 className="drawer__label">Account</h3>
              <p className="small muted">{data.me.email}</p>
              <button className="mini mini--ghost" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}
        </aside>
      )}

      {desk && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={`${desk.name}'s desk`}>
          <div className="modal__card">
            <div className="modal__head">
              <AgentSprite roleSlug={desk.role} name={desk.name} size={2} />
              <div>
                <h2>{desk.name}</h2>
                <p className="small muted">{ROLE_MAP[desk.role]?.title ?? desk.role} · {statusText(desk)}</p>
              </div>
              <button className="drawer__close" onClick={() => setSelected(null)} aria-label="Close">
                ×
              </button>
            </div>

            <h3 className="drawer__label">Live output</h3>
            <div className="modal__stream">
              {deskMessages.length === 0 && <p className="muted small">No output yet.</p>}
              {deskMessages.slice(-6).map((message) => (
                <div key={message.id} className={message.author === 'you' ? 'msg msg--you' : 'msg'}>
                  <span className="msg__who">{message.author === 'you' ? 'You' : desk.name}</span>
                  <p className="msg__body">{message.body}</p>
                </div>
              ))}
            </div>

            <h3 className="drawer__label">Handoff log</h3>
            <p className="small muted">
              {deskMessages.some((message) => message.author === 'you')
                ? 'Assigned by the CMO, with your note.'
                : 'No brief from the CMO yet.'}
            </p>

            <div className="modal__controls">
              {desk.approved ? (
                <button className="btn btn--ghost" onClick={() => setFlag('approve', desk, false)}>
                  Withdraw approval
                </button>
              ) : (
                <button className="btn" onClick={() => setFlag('approve', desk, true)} disabled={busy === `approve-${desk.id}`}>
                  Approve
                </button>
              )}
              <button className="btn btn--ghost" onClick={() => askRevision(desk)}>
                Ask CMO to revise
              </button>
              <button
                className="btn btn--ghost"
                onClick={() => setFlag('pause', desk, !desk.paused)}
                disabled={busy === `pause-${desk.id}`}
              >
                {desk.paused ? 'Resume' : 'Pause'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
