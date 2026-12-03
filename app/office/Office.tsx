'use client'

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { OfficeRadio } from '@/components/OfficeRadio'
import { PixelOffice, SPOTS } from '@/components/PixelOffice'
import { Rich } from '@/components/Rich'
import { CHANNELS, type Channel } from '@/lib/channels'
import { DECOR_SETS } from '@/lib/decor'
import { ROLES, ROLE_MAP } from '@/lib/roles'
import type { AgentData, DocData, MessageData, OfficeData } from '@/lib/types'

type Result = { ok: boolean; error?: string } & Record<string, unknown>
type Tab = 'team' | 'desk' | 'inbox' | 'cmo' | 'settings'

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

function Dot({ agent }: { agent: AgentData }) {
  const tone = agent.approved ? 'done' : agent.paused ? 'wait' : 'busy'
  return <span className={`hq__dot hq__dot--${tone}`} aria-hidden="true" />
}

function statusText(agent: AgentData): string {
  if (agent.approved) return 'Approved'
  if (agent.paused) return 'Needs you'
  return 'Working'
}

/** One idle frame of a character sheet, drawn as a CSS background. */
function CharThumb({ sheet, size = 18 }: { sheet: number | null; size?: number }) {
  const frame = sheet ?? 0
  const scale = size / 16
  return (
    <span
      className="hq__char"
      aria-hidden="true"
      style={{
        width: size,
        height: size * 2,
        backgroundImage: `url(/pixel-agents/characters/char-${frame}.png)`,
        backgroundSize: `${128 * scale}px ${96 * scale}px`,
        backgroundPosition: `${-7 * 16 * scale}px 0`,
      }}
    />
  )
}

export function Office({ data }: { data: OfficeData }) {
  const router = useRouter()
  const [agents, setAgents] = useState<AgentData[]>(data.agents)
  const [messages, setMessages] = useState<MessageData[]>(data.messages)
  const [documents, setDocuments] = useState<DocData[]>(data.documents)
  const [channels, setChannels] = useState(data.channels)
  const [decor, setDecor] = useState<string[]>(data.decor)
  const [tab, setTab] = useState<Tab | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [handles, setHandles] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const panelBodyRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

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
  /** Agents hired before characters were pickable wear the sheet for their desk. */
  const spriteOf = (agent: AgentData) =>
    agent.sprite ?? agents.findIndex((item) => item.id === agent.id)

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setTab(null)
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const node = panelBodyRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [messages.length, tab, busy])

  function toggle(next: Tab) {
    setError('')
    setTab((current) => (current === next ? null : next))
  }

  function open(agent: AgentData) {
    setError('')
    if (agent.role === 'cmo') {
      setTab('cmo')
      return
    }
    setSelected(agent.id)
    setTab('desk')
  }

  async function send() {
    const value = input.trim()
    if (!cmo || !value || busy) return

    setBusy('chat')
    setError('')
    setInput('')
    setTab('cmo')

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
        sprite: result.sprite === undefined || result.sprite === null ? null : Number(result.sprite),
      },
    ])
  }

  async function styleAgent(agent: AgentData, patch: { name?: string; sprite?: number }) {
    if (busy) return
    setBusy(`style-${agent.id}`)
    setError('')

    const result = await call({ type: 'style', agentId: agent.id, ...patch })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That change did not stick.')
      return
    }

    setAgents((prev) =>
      prev.map((item) =>
        item.id === agent.id
          ? {
              ...item,
              name: String(result.name ?? item.name),
              sprite: result.sprite === null || result.sprite === undefined ? null : Number(result.sprite),
            }
          : item,
      ),
    )
  }

  async function toggleDecor(id: string) {
    if (busy) return
    const previous = decor
    const next = decor.includes(id) ? decor.filter((item) => item !== id) : [...decor, id]
    setDecor(next)
    setBusy(`decor-${id}`)
    setError('')

    const result = await call({ type: 'decor', sets: next })
    setBusy(null)

    if (!result.ok) {
      setDecor(previous)
      setError(result.error ?? 'That set did not stick.')
    }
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
      setPreview(doc.id)
      setTab('inbox')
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
    const account = (handles[channel.id] ?? '').trim()
    if (!account) {
      setError(`Add your ${channel.fieldLabel.toLowerCase()} for ${channel.name} first.`)
      return
    }

    setBusy(`channel-${channel.id}`)
    setError('')

    const result = await call({ type: 'connect', provider: channel.id, account })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'That channel did not connect.')
      return
    }

    setChannels((prev) => [...prev.filter((item) => item.provider !== channel.id), { provider: channel.id, account }])
    setHandles((prev) => ({ ...prev, [channel.id]: '' }))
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

  function reviseDocument(doc: DocData) {
    setTab('cmo')
    setInput(`Revise ${doc.title}.`)
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  function askRevision(agent: AgentData) {
    setTab('cmo')
    setInput(`Ask ${agent.name} to revise the last draft, then resend it.`)
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    event.preventDefault()
    void send()
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'team', label: 'Team' },
    ...(desk ? [{ id: 'desk' as Tab, label: desk.name }] : []),
    { id: 'inbox', label: 'Inbox' },
    { id: 'cmo', label: 'CMO' },
    { id: 'settings', label: 'Settings' },
  ]

  const heading =
    tab === 'team'
      ? `${agents.length} on the floor`
      : tab === 'inbox'
        ? `${documents.length} ${documents.length === 1 ? 'deliverable' : 'deliverables'}`
        : tab === 'cmo'
          ? cmo?.name ?? 'CMO'
          : tab === 'settings'
            ? 'Customise the office'
            : desk?.name ?? 'Desk'

  const eyebrow =
    tab === 'team'
      ? 'The roster'
      : tab === 'inbox'
        ? 'Campaign inbox'
        : tab === 'cmo'
          ? 'Your CMO'
          : tab === 'settings'
            ? 'Office settings'
            : 'The desk'

  return (
    <div className="hq">
      <header className="hq__chrome">
        <button className="hq__brand" onClick={() => toggle('team')} aria-label="Open the roster">
          <span className="hq__mark" aria-hidden="true">
            <i /> <i /> <i /> <i />
          </span>
          <span className="hq__title">
            POLEMA
            <small>{data.me.company} HQ</small>
          </span>
        </button>

        <span className="hq__live">
          <b aria-hidden="true" /> {online} online
        </span>

        <span className="hq__chrome-spacer" />

        <nav className="hq__nav" aria-label="Office panels">
          <button
            className={tab === 'team' ? 'hq__tab hq__tab--on' : 'hq__tab'}
            onClick={() => toggle('team')}
          >
            Team <span className="hq__count">{agents.length}</span>
          </button>
          <button
            className={tab === 'inbox' ? 'hq__tab hq__tab--on' : 'hq__tab'}
            onClick={() => toggle('inbox')}
          >
            Inbox <span className="hq__count">{documents.length}</span>
          </button>
          <button
            className={tab === 'cmo' ? 'hq__tab hq__tab--on' : 'hq__tab'}
            onClick={() => toggle('cmo')}
          >
            CMO
          </button>
        </nav>

        <button
          className={tab === 'settings' ? 'hq__tab hq__tab--on' : 'hq__tab hq__tab--icon'}
          onClick={() => toggle('settings')}
          aria-label="Office settings"
        >
          ⚙
        </button>

        <button className="hq__quit" onClick={signOut} disabled={busy === 'logout'}>
          Sign out
        </button>
      </header>

      <main className="hq__stage">
        <div className="hq__room">
          <PixelOffice agents={agents} decor={decor} />

          <div className="hq__spots">
            {SPOTS.map((spot, index) => {
              const agent = index === 0 ? cmo : specialists[index - 1]
              const position = { left: `${spot.left}%`, top: `${spot.top}%` }

              if (!agent) {
                return (
                  <button
                    key={spot.key}
                    className="hq__spot hq__spot--ghost"
                    style={position}
                    onClick={() => toggle('team')}
                  >
                    <span className="hq__plate">{index === 0 ? 'Your CMO' : 'Open desk'}</span>
                  </button>
                )
              }

              const active = index === 0 ? tab === 'cmo' : selected === agent.id
              return (
                <button
                  key={spot.key}
                  className={active ? 'hq__spot hq__spot--on' : 'hq__spot'}
                  style={position}
                  onClick={() => open(agent)}
                  aria-label={`Manage ${agent.name}`}
                >
                  {agent.paused && <span className="hq__bubble">needs you</span>}
                  <span className={index === 0 ? 'hq__plate hq__plate--cmo' : 'hq__plate'}>
                    {index === 0 && <span className="hq__crown" aria-hidden="true" />}
                    {agent.name}
                    <Dot agent={agent} />
                  </span>
                </button>
              )
            })}
          </div>

          <button className="hq__fab" onClick={() => toggle('team')} aria-label="Hire an agent">
            +
          </button>

          <button
            className="hq__settings"
            onClick={() => setTab('settings')}
            aria-label="Office settings"
          >
            <span className="hq__settings-gear" aria-hidden="true">
              ⚙
            </span>
            <span className="hq__settings-label">Settings</span>
          </button>
        </div>

        {tab && (
          <aside className="hq__panel" aria-label={eyebrow}>
            <div className="hq__panel-head">
              <div>
                <p className="hq__eyebrow">{eyebrow}</p>
                <h2 className="hq__panel-title">{heading}</h2>
              </div>
              <button className="hq__close" onClick={() => setTab(null)} aria-label="Close panel">
                ×
              </button>
            </div>

            <div className="hq__panel-tabs">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  className={tab === item.id ? 'hq__panel-tab hq__panel-tab--on' : 'hq__panel-tab'}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="hq__panel-body" ref={panelBodyRef}>
              {tab === 'team' && (
                <>
                  <p className="hq__label">On the floor</p>
                  <div className="hq__cards">
                    {agents.map((agent) => {
                      const role = ROLE_MAP[agent.role] ?? null
                      return (
                        <article
                          key={agent.id}
                          className={selected === agent.id ? 'hq__card hq__card--on' : 'hq__card'}
                        >
                          <AgentSprite roleSlug={agent.role} name={agent.name} size={2} />
                          <div className="hq__card-text">
                            <b>{agent.name}</b>
                            <small>{role?.title ?? agent.role}</small>
                            <span className="hq__state">
                              <Dot agent={agent} />
                              {statusText(agent)}
                            </span>
                          </div>
                          <div className="hq__card-actions">
                            <button className="hq__mini" onClick={() => open(agent)}>
                              {agent.role === 'cmo' ? 'Talk' : 'Desk'}
                            </button>
                            <button
                              className="hq__mini hq__mini--ghost"
                              onClick={() => setFlag('pause', agent, !agent.paused)}
                              disabled={busy === `pause-${agent.id}`}
                            >
                              {agent.paused ? 'Resume' : 'Pause'}
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>

                  <p className="hq__label">Hire · free</p>
                  {ROLES.filter((role) => !agents.some((agent) => agent.role === role.slug)).length === 0 && (
                    <p className="hq__muted">All nine desks are full. The floor holds nine agents.</p>
                  )}
                  {ROLES.filter((role) => !agents.some((agent) => agent.role === role.slug)).map((role) => (
                    <div className="hq__channel" key={role.slug}>
                      <AgentSprite roleSlug={role.slug} name={role.slug} size={2} />
                      <div className="hq__card-text">
                        <b>{role.title}</b>
                        <small>{role.plate} · {role.focus.slice(0, 2).join(', ')}</small>
                      </div>
                      <button
                        className="hq__mini"
                        onClick={() => hire(role.slug)}
                        disabled={busy === `hire-${role.slug}`}
                      >
                        {busy === `hire-${role.slug}` ? 'Hiring…' : 'Hire'}
                      </button>
                    </div>
                  ))}

                  <p className="hq__label">Channels</p>
                  {CHANNELS.map((channel) => {
                    const live = channels.find((item) => item.provider === channel.id)
                    return (
                      <div className="hq__channel hq__channel--stack" key={channel.id}>
                        <div className="hq__channel-row">
                          <div className="hq__card-text">
                            <b>{channel.name}</b>
                            <small>{live ? live.account : channel.note}</small>
                          </div>
                          {live && (
                            <button
                              className="hq__mini hq__mini--ghost"
                              onClick={() => disconnect(channel)}
                              disabled={busy === `channel-${channel.id}`}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        {!live && (
                          <div className="hq__link">
                            <input
                              className="hq__link-input"
                              value={handles[channel.id] ?? ''}
                              onChange={(event) =>
                                setHandles((prev) => ({ ...prev, [channel.id]: event.target.value }))
                              }
                              placeholder={channel.placeholder}
                              aria-label={channel.fieldLabel}
                            />
                            <button
                              className="hq__mini"
                              onClick={() => connect(channel)}
                              disabled={busy === `channel-${channel.id}` || !(handles[channel.id] ?? '').trim()}
                            >
                              {busy === `channel-${channel.id}` ? 'Linking…' : 'Link'}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </>
              )}

              {tab === 'desk' && desk && (
                <>
                  <div className="hq__desk-head">
                    <AgentSprite roleSlug={desk.role} name={desk.name} size={3} />
                    <div>
                      <b>{desk.name}</b>
                      <small>{ROLE_MAP[desk.role]?.title ?? desk.role}</small>
                    </div>
                  </div>

                  <p className="hq__state hq__state--wide">
                    <Dot agent={desk} />
                    {statusText(desk)}
                  </p>

                  <p className="hq__label">Playbooks</p>
                  <div className="hq__playbooks">
                    {(ROLE_MAP[desk.role]?.playbooks ?? []).map((playbook) => (
                      <button
                        key={playbook.id}
                        className="hq__playbook"
                        onClick={() => runPlaybook(desk.id, playbook.id)}
                        disabled={busy === `playbook-${playbook.id}`}
                      >
                        <b>{playbook.title}</b>
                        <small>{playbook.summary}</small>
                      </button>
                    ))}
                  </div>

                  <p className="hq__label">Output</p>
                  {deskMessages.length === 0 && (
                    <p className="hq__muted">
                      Nothing from this desk yet. Run a playbook and the deliverable lands in your inbox.
                    </p>
                  )}
                  <div className="hq__thread">
                    {deskMessages.slice(-6).map((message) => (
                      <div key={message.id} className="hq__msg">
                        <span className="hq__who">{desk.name}</span>
                        <Rich text={message.body} />
                      </div>
                    ))}
                  </div>

                  <div className="hq__controls">
                    {desk.approved ? (
                      <button className="hq__mini hq__mini--ghost" onClick={() => setFlag('approve', desk, false)}>
                        Withdraw approval
                      </button>
                    ) : (
                      <button
                        className="hq__mini"
                        onClick={() => setFlag('approve', desk, true)}
                        disabled={busy === `approve-${desk.id}`}
                      >
                        Approve
                      </button>
                    )}
                    <button className="hq__mini hq__mini--ghost" onClick={() => askRevision(desk)}>
                      Ask CMO to revise
                    </button>
                    <button
                      className="hq__mini hq__mini--ghost"
                      onClick={() => setFlag('pause', desk, !desk.paused)}
                      disabled={busy === `pause-${desk.id}`}
                    >
                      {desk.paused ? 'Resume' : 'Pause'}
                    </button>
                  </div>
                </>
              )}

              {tab === 'inbox' && (
                <>
                  {documents.length === 0 && (
                    <p className="hq__muted">
                      Nothing waiting. Ask your CMO for a playbook and the finished document lands here.
                    </p>
                  )}
                  {documents.map((doc) => {
                    const owner = agents.find((agent) => agent.id === doc.agentId) ?? null
                    return (
                      <button
                        key={doc.id}
                        className={preview === doc.id ? 'hq__doc hq__doc--on' : 'hq__doc'}
                        onClick={() => setPreview(preview === doc.id ? null : doc.id)}
                      >
                        <b>{doc.title}</b>
                        <small>
                          {owner?.name ?? 'Your CMO'} · {new Date(doc.createdAt).toLocaleDateString()} · {doc.kind}
                        </small>
                      </button>
                    )
                  })}

                  {document && (
                    <div className="hq__paper">
                      <div className="hq__paper-head">
                        <b>{document.title}</b>
                        <button className="hq__link-button" onClick={() => reviseDocument(document)}>
                          Ask CMO to revise
                        </button>
                      </div>
                      <div className="hq__paper-body">
                        <Rich text={document.body} />
                      </div>
                    </div>
                  )}
                </>
              )}

              {tab === 'cmo' && cmo && (
                <>
                  <div className="hq__desk-head">
                    <AgentSprite roleSlug="cmo" name={cmo.name} size={3} />
                    <div>
                      <b>{cmo.name}</b>
                      <small>Chief Marketing Officer</small>
                    </div>
                  </div>

                  <p className="hq__label">Playbooks</p>
                  <div className="hq__playbooks">
                    {(ROLE_MAP.cmo?.playbooks ?? []).map((playbook) => (
                      <button
                        key={playbook.id}
                        className="hq__playbook"
                        onClick={() => runPlaybook(cmo.id, playbook.id)}
                        disabled={busy === `playbook-${playbook.id}`}
                      >
                        <b>{playbook.title}</b>
                        <small>{playbook.summary}</small>
                      </button>
                    ))}
                  </div>

                  <p className="hq__label">Conversation</p>
                  <div className="hq__thread">
                    {cmoMessages.length === 0 && (
                      <p className="hq__muted">Say what you want to launch. Your CMO answers with a plan.</p>
                    )}
                    {cmoMessages.slice(-30).map((message) =>
                      message.author === 'you' ? (
                        <div key={message.id} className="hq__msg hq__msg--you">
                          <span className="hq__who">You</span>
                          <p>{message.body}</p>
                        </div>
                      ) : (
                        <div key={message.id} className="hq__msg">
                          <span className="hq__who">{cmo.name}</span>
                          <Rich text={message.body} />
                        </div>
                      ),
                    )}
                    {busy === 'chat' && (
                      <p className="hq__typing" aria-live="polite">
                        <i /> <i /> <i /> {cmo.name} is writing
                      </p>
                    )}
                  </div>
                </>
              )}

              {tab === 'settings' && (
                <>
                  <p className="hq__muted">
                    The floor plan is fixed. Everything here changes the people, what stands in the room and
                    the music.
                  </p>

                  <p className="hq__label">People</p>
                  {agents.map((agent) => (
                    <div className="hq__person" key={agent.id}>
                      <div className="hq__person-head">
                        <CharThumb sheet={spriteOf(agent)} size={20} />
                        <div className="hq__card-text">
                          <input
                            key={agent.name}
                            className="hq__rename"
                            defaultValue={agent.name}
                            maxLength={24}
                            aria-label={`Name for ${agent.name}`}
                            onBlur={(event) => {
                              const value = event.target.value.trim()
                              if (value && value !== agent.name) void styleAgent(agent, { name: value })
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') event.currentTarget.blur()
                            }}
                          />
                          <small>{ROLE_MAP[agent.role]?.title ?? agent.role}</small>
                        </div>
                      </div>

                      <div className="hq__sprite-grid">
                        {Array.from({ length: 9 }, (_, n) => (
                          <button
                            key={n}
                            className={spriteOf(agent) === n ? 'hq__sprite hq__sprite--on' : 'hq__sprite'}
                            onClick={() => void styleAgent(agent, { sprite: n })}
                            disabled={busy === `style-${agent.id}`}
                            aria-label={`Character ${n + 1} for ${agent.name}`}
                          >
                            <CharThumb sheet={n} size={16} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}

                  <p className="hq__label">Furniture sets</p>
                  <div className="hq__cards">
                    {DECOR_SETS.map((set) => {
                      const on = decor.includes(set.id)
                      return (
                        <article className="hq__set" key={set.id}>
                          <div className="hq__card-text">
                            <b>{set.name}</b>
                            <small>{set.blurb}</small>
                          </div>
                          <button
                            className={on ? 'hq__mini' : 'hq__mini hq__mini--ghost'}
                            onClick={() => void toggleDecor(set.id)}
                            disabled={busy === `decor-${set.id}`}
                          >
                            {on ? 'Added' : 'Add'}
                          </button>
                        </article>
                      )
                    })}
                  </div>

                  <p className="hq__label">Office radio</p>
                  <OfficeRadio />
                </>
              )}
            </div>
          </aside>
        )}
      </main>

      <form className="hq__dock" onSubmit={onSubmit}>
        <div className="hq__chips">
          {CHIPS.map((chip) => (
            <button key={chip} type="button" className="hq__chip" onClick={() => setInput(chip)}>
              {chip}
            </button>
          ))}
        </div>
        <div className="hq__compose">
          <textarea
            ref={inputRef}
            className="hq__input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={cmo ? `Tell ${cmo.name} what to launch next…` : 'Hire your CMO to start'}
            aria-label="Message your CMO"
            rows={1}
          />
          <button className="hq__send" type="submit" disabled={busy === 'chat' || !input.trim()}>
            {busy === 'chat' ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>

      {error && (
        <p className="hq__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
