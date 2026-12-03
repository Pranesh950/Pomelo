'use client'

import { FormEvent, Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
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
type Panel = 'chat' | 'team' | 'inbox' | 'settings' | null
type Handoff = { agentId: string; role: string; message: string; doc?: DocData }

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
  const [panel, setPanel] = useState<Panel>(null)
  const [profileId, setProfileId] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [handles, setHandles] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [delegate, setDelegate] = useState<{ agentId: string; nonce: number } | null>(null)
  const threadRef = useRef<HTMLDivElement | null>(null)

  const cmo = useMemo(() => agents.find((agent) => agent.role === 'cmo') ?? null, [agents])
  const specialists = useMemo(() => agents.filter((agent) => agent.role !== 'cmo'), [agents])
  const cmoMessages = useMemo(
    () => (cmo ? messages.filter((message) => message.agentId === cmo.id) : []),
    [cmo, messages],
  )
  const profile = useMemo(
    () => (profileId ? agents.find((agent) => agent.id === profileId) ?? null : null),
    [agents, profileId],
  )
  const profileMessages = useMemo(
    () => (profile ? messages.filter((message) => message.agentId === profile.id && message.author === 'agent') : []),
    [profile, messages],
  )
  const profileDoc = useMemo(
    () => (profile ? documents.find((doc) => doc.agentId === profile.id) ?? null : null),
    [profile, documents],
  )
  const document = useMemo(
    () => (preview ? documents.find((doc) => doc.id === preview) ?? null : null),
    [documents, preview],
  )
  const online = agents.filter((agent) => !agent.paused).length

  /** Agents hired before characters were pickable wear the sheet for their desk. */
  const spriteOf = (agent: AgentData) => agent.sprite ?? agents.findIndex((item) => item.id === agent.id)

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPanel(null)
      setProfileId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (panel !== 'chat') return
    const node = threadRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, panel, busy])

  function togglePanel(next: Exclude<Panel, null>) {
    setError('')
    setProfileId(null)
    setPanel((current) => (current === next ? null : next))
  }

  function openAgent(agent: AgentData) {
    setError('')
    if (agent.role === 'cmo') {
      setProfileId(null)
      setPanel('chat')
      return
    }
    setPanel(null)
    setProfileId((current) => (current === agent.id ? null : agent.id))
  }

  async function send() {
    const value = input.trim()
    if (!cmo || !value || busy) return

    setBusy('chat')
    setError('')
    setInput('')
    setPanel('chat')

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
        { id: `reply-${Date.now()}`, agentId: cmo.id, author: 'agent', body: String(result.body) },
      ])
    }

    const handoff = result.delegate as Handoff | null | undefined
    if (handoff) {
      setMessages((prev) => [
        ...prev,
        { id: `handoff-${Date.now()}`, agentId: handoff.agentId, author: 'agent', body: handoff.message },
      ])
      if (handoff.doc) {
        const doc = handoff.doc
        setDocuments((prev) => [doc, ...prev.filter((item) => item.id !== doc.id)])
      }
      setDelegate({ agentId: handoff.agentId, nonce: Date.now() })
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
      setPanel('inbox')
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

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    event.preventDefault()
    void send()
  }

  const title =
    panel === 'chat'
      ? cmo?.name ?? 'Your CMO'
      : panel === 'team'
        ? `${agents.length} on the floor`
        : panel === 'inbox'
          ? `${documents.length} ${documents.length === 1 ? 'deliverable' : 'deliverables'}`
          : 'Customise the office'

  const eyebrow =
    panel === 'chat' ? 'Your CMO' : panel === 'team' ? 'The roster' : panel === 'inbox' ? 'Campaign inbox' : 'Office settings'

  return (
    <div className="hq">
      <div className="hq__room">
        <PixelOffice agents={agents} decor={decor} delegate={delegate} />

        <div className="hq__spots">
          {SPOTS.map((spot, index) => {
            const agent = index === 0 ? cmo : specialists[index - 1]
            const position = { left: `${spot.left}%`, top: `${spot.top}%` }

            if (!agent) {
              return (
                <Fragment key={spot.key}>
                  <button
                    className="hq__spot hq__spot--ghost"
                    style={position}
                    onClick={() => togglePanel('team')}
                  >
                    <span className="hq__plate">{index === 0 ? 'Your CMO' : 'Open desk'}</span>
                  </button>
                </Fragment>
              )
            }

            const active =
              index === 0 ? panel === 'chat' : profileId === agent.id
            return (
              <Fragment key={spot.key}>
                <button
                  className={active ? 'hq__spot hq__spot--on' : 'hq__spot'}
                  style={position}
                  onClick={() => openAgent(agent)}
                  aria-label={index === 0 ? `Talk to ${agent.name}` : `What ${agent.name} is doing`}
                >
                  {agent.paused && <span className="hq__bubble">needs you</span>}
                  <span className={index === 0 ? 'hq__plate hq__plate--cmo' : 'hq__plate'}>
                    {index === 0 && <span className="hq__crown" aria-hidden="true" />}
                    {agent.name}
                    <Dot agent={agent} />
                  </span>
                </button>
                <button
                  className="hq__hit"
                  style={{ left: `${spot.left}%`, top: `${spot.top + 0.5}%` }}
                  onClick={() => openAgent(agent)}
                  aria-label={index === 0 ? `Talk to ${agent.name}` : `What ${agent.name} is doing`}
                  tabIndex={-1}
                />
              </Fragment>
            )
          })}
        </div>

        <button className="hq__settings" onClick={() => togglePanel('settings')} aria-label="Office settings">
          <span className="hq__settings-gear" aria-hidden="true">
            ⚙
          </span>
          <span className="hq__settings-label">Settings</span>
        </button>
      </div>

      <header className="hq__bar">
        <button className="hq__brand" onClick={() => togglePanel('team')} aria-label="Open the roster">
          <span className="hq__mark" aria-hidden="true">
            <i /> <i /> <i /> <i />
          </span>
          <span className="hq__title">
            POLEMA
            <small>{data.me.company} HQ</small>
          </span>
        </button>

        <div className="hq__bar-actions">
          <span className="hq__live">
            <b aria-hidden="true" /> {online} online
          </span>
          <button
            className={panel === 'team' ? 'hq__pill hq__pill--on' : 'hq__pill'}
            onClick={() => togglePanel('team')}
          >
            Team <span>{agents.length}</span>
          </button>
          <button
            className={panel === 'inbox' ? 'hq__pill hq__pill--on' : 'hq__pill'}
            onClick={() => togglePanel('inbox')}
          >
            Inbox <span>{documents.length}</span>
          </button>
          <button
            className={panel === 'settings' ? 'hq__icon hq__icon--on' : 'hq__icon'}
            onClick={() => togglePanel('settings')}
            aria-label="Office settings"
          >
            ⚙
          </button>
        </div>
      </header>

      {error && (
        <p className="hq__error" role="alert">
          {error}
        </p>
      )}

      {panel && (
        <aside className={panel === 'chat' ? 'hq__panel hq__panel--chat' : 'hq__panel'} aria-label={eyebrow}>
          <div className="hq__panel-head">
            <div>
              <p className="hq__eyebrow">{eyebrow}</p>
              <h2 className="hq__panel-title">{title}</h2>
            </div>
            <button className="hq__close" onClick={() => setPanel(null)} aria-label="Close panel">
              ×
            </button>
          </div>

          {panel === 'chat' && cmo && (
            <>
              <div className="hq__chat-status">
                <AgentSprite roleSlug="cmo" name={cmo.name} size={2} />
                <span className="hq__state">
                  <Dot agent={cmo} />
                  {statusText(cmo)}
                </span>
                <span className="hq__chat-hint">Only your CMO can be briefed.</span>
              </div>

              <div className="hq__thread hq__thread--panel" ref={threadRef}>
                {cmoMessages.length === 0 && (
                  <p className="hq__muted">Say what you want to launch. Your CMO answers and calls in help.</p>
                )}
                {cmoMessages.slice(-40).map((message) =>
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

              <div className="hq__chat-tools">
                {(ROLE_MAP.cmo?.playbooks ?? []).map((playbook) => (
                  <button
                    key={playbook.id}
                    className="hq__chip"
                    onClick={() => runPlaybook(cmo.id, playbook.id)}
                    disabled={busy === `playbook-${playbook.id}`}
                  >
                    {playbook.title}
                  </button>
                ))}
              </div>

              <form className="hq__compose" onSubmit={onSubmit}>
                <textarea
                  className="hq__input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={`Ask ${cmo.name} what to do next…`}
                  aria-label="Message your CMO"
                  rows={1}
                />
                <button className="hq__send" type="submit" disabled={busy === 'chat' || !input.trim()}>
                  {busy === 'chat' ? '…' : 'Send'}
                </button>
              </form>
            </>
          )}

          {panel === 'team' && (
            <div className="hq__panel-body">
              <p className="hq__label">On the floor</p>
              <div className="hq__cards">
                {agents.map((agent) => {
                  const role = ROLE_MAP[agent.role] ?? null
                  return (
                    <article key={agent.id} className="hq__card">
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
                        <button className="hq__mini" onClick={() => openAgent(agent)}>
                          {agent.role === 'cmo' ? 'Talk' : 'View'}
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
                    <small>
                      {role.plate} · {role.focus.slice(0, 2).join(', ')}
                    </small>
                  </div>
                  <button className="hq__mini" onClick={() => hire(role.slug)} disabled={busy === `hire-${role.slug}`}>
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
                          onChange={(event) => setHandles((prev) => ({ ...prev, [channel.id]: event.target.value }))}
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

              <p className="hq__label">Account</p>
              <p className="hq__muted">{data.me.email}</p>
              <button className="hq__mini hq__mini--ghost" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}

          {panel === 'inbox' && (
            <div className="hq__panel-body">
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
                    <button
                      className="hq__link-button"
                      onClick={() => {
                        setPanel('chat')
                        setInput(`Revise ${document.title}.`)
                      }}
                    >
                      Ask CMO
                    </button>
                  </div>
                  <div className="hq__paper-body">
                    <Rich text={document.body} />
                  </div>
                </div>
              )}
            </div>
          )}

          {panel === 'settings' && (
            <div className="hq__panel-body">
              <p className="hq__muted">
                The floor plan is fixed. Everything here changes the people, what stands in the room and the music.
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
            </div>
          )}
        </aside>
      )}

      {profile && (
        <section className="hq__profile" aria-label={`${profile.name}, ${statusText(profile)}`}>
          <div className="hq__profile-head">
            <AgentSprite roleSlug={profile.role} name={profile.name} size={2} />
            <div className="hq__card-text">
              <b>{profile.name}</b>
              <small>{ROLE_MAP[profile.role]?.title ?? profile.role}</small>
            </div>
            <span className="hq__state">
              <Dot agent={profile} />
              {statusText(profile)}
            </span>
            <button className="hq__close" onClick={() => setProfileId(null)} aria-label="Close">
              ×
            </button>
          </div>

          <div className="hq__profile-body">
            {profileDoc && (
              <p className="hq__profile-doc">
                Latest: <b>{profileDoc.title}</b>
                <button
                  className="hq__link-button"
                  onClick={() => {
                    setPreview(profileDoc.id)
                    setPanel('inbox')
                    setProfileId(null)
                  }}
                >
                  Open
                </button>
              </p>
            )}
            {profileMessages.length > 0 ? (
              <Rich text={profileMessages[profileMessages.length - 1].body} />
            ) : (
              <p className="hq__muted">Waiting for the CMO to hand over a brief. Ask the CMO for work and watch this desk.</p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
