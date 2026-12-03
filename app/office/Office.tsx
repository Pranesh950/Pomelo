'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { Desk, LockBadge } from '@/components/Desk'
import { Rich } from '@/components/Rich'
import { RoomWall } from '@/components/RoomWall'
import { CHANNELS, CHANNEL_MAP } from '@/lib/channels'
import { ROLES, ROLE_MAP } from '@/lib/roles'
import type { DocData, OfficeData } from '@/lib/types'

type Tab = 'chat' | 'playbooks' | 'files'
type Mode = 'agent' | 'hire' | 'channels'
type ApiResult = { ok?: boolean; error?: string } & Record<string, unknown>

const money = (value: number) => `$${value.toLocaleString('en-US')}`

async function call(payload: Record<string, unknown>): Promise<ApiResult> {
  try {
    const response = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return (await response.json()) as ApiResult
  } catch {
    return { ok: false, error: 'The office is unreachable right now.' }
  }
}

export function Office({ data }: { data: OfficeData }) {
  const router = useRouter()
  const cmo = data.agents.find((agent) => agent.role === 'cmo') ?? data.agents[0] ?? null

  const [selected, setSelected] = useState<string | null>(cmo?.id ?? null)
  const [mode, setMode] = useState<Mode>('agent')
  const [tab, setTab] = useState<Tab>('chat')
  const [hireRole, setHireRole] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<{ agentId: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [doc, setDoc] = useState<DocData | null>(null)
  const [connecting, setConnecting] = useState<string | null>(null)
  const [account, setAccount] = useState('')
  const bodyRef = useRef<HTMLDivElement>(null)

  const agent = data.agents.find((item) => item.id === selected) ?? null
  const role = agent ? ROLE_MAP[agent.role] ?? null : null
  const payroll = data.agents.reduce((total, item) => total + (ROLE_MAP[item.role]?.rate ?? 0), 0)
  const signature = `${selected}:${data.messages.length}`

  const thread = useMemo(
    () => data.messages.filter((message) => message.agentId === selected),
    [data.messages, selected],
  )
  const docs = useMemo(
    () => data.documents.filter((item) => item.agentId === selected),
    [data.documents, selected],
  )

  useEffect(() => {
    setPending(null)
  }, [signature])

  useEffect(() => {
    const node = bodyRef.current
    if (node && tab === 'chat' && !doc) node.scrollTop = node.scrollHeight
  }, [signature, tab, doc])

  useEffect(() => {
    if (selected && !data.agents.some((item) => item.id === selected)) {
      setSelected(data.agents.find((item) => item.role === 'cmo')?.id ?? data.agents[0]?.id ?? null)
    }
  }, [data.agents, selected])

  function openDesk(agentId: string) {
    setSelected(agentId)
    setMode('agent')
    setDoc(null)
    setError(null)
    setNotice(null)
  }

  function openHire(roleSlug: string) {
    const hired = data.agents.find((item) => item.role === roleSlug)
    if (hired) {
      openDesk(hired.id)
      return
    }
    setHireRole(roleSlug)
    setMode('hire')
    setDoc(null)
    setError(null)
    setNotice(null)
  }

  function backToDesk() {
    setMode('agent')
    setDoc(null)
    setError(null)
  }

  async function hire(roleSlug: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await call({ type: 'hire', role: roleSlug })
    setBusy(false)
    if (result.ok !== true) {
      setError(String(result.error ?? 'That hire did not go through.'))
      return
    }
    setNotice(`${String(result.name ?? 'Your new hire')} is on the floor.`)
    setSelected(String(result.agentId))
    setMode('agent')
    setTab('chat')
    setDoc(null)
    router.refresh()
  }

  async function send() {
    const text = draft.trim()
    if (!text || !agent || busy) return
    setBusy(true)
    setError(null)
    setDraft('')
    setPending({ agentId: agent.id, text })
    const result = await call({ type: 'chat', agentId: agent.id, message: text })
    setBusy(false)
    if (result.ok !== true) {
      setPending(null)
      setError(String(result.error ?? 'The message did not send.'))
      setDraft(text)
      return
    }
    router.refresh()
  }

  async function pullPlaybook(playbookId: string) {
    if (!agent || busy) return
    setBusy(true)
    setError(null)
    const result = await call({ type: 'playbook', agentId: agent.id, playbookId })
    setBusy(false)
    if (result.ok !== true) {
      setError(String(result.error ?? 'That playbook did not come through.'))
      return
    }
    const created = result.doc as DocData
    setDoc(created)
    setNotice(`${created.title} is filed under ${agent.name}.`)
    router.refresh()
  }

  async function connect(provider: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await call({ type: 'connect', provider, account })
    setBusy(false)
    if (result.ok !== true) {
      setError(String(result.error ?? 'That channel did not connect.'))
      return
    }
    setConnecting(null)
    setAccount('')
    setNotice(`${CHANNEL_MAP[provider]?.name ?? provider} connected.`)
    router.refresh()
  }

  async function disconnect(provider: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await call({ type: 'disconnect', provider })
    setBusy(false)
    if (result.ok !== true) {
      setError(String(result.error ?? 'That channel did not disconnect.'))
      return
    }
    setNotice(`${CHANNEL_MAP[provider]?.name ?? provider} disconnected.`)
    router.refresh()
  }

  async function signOut() {
    await call({ type: 'logout' })
    router.replace('/')
    router.refresh()
  }

  const hiring = hireRole ? ROLE_MAP[hireRole] ?? null : null
  const level = agent ? Math.floor(agent.xp / 4) + 1 : 1

  return (
    <div className="office">
      <header className="topbar">
        <div className="topbar__in">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
            <span className="brand">
              <span className="brand__mark" aria-hidden="true">
                <i /> <i /> <i /> <i />
                <i /> <i /> <i /> <i />
                <i /> <i /> <i /> <i />
                <i /> <i /> <i /> <i />
              </span>
              <span>PIXEL DEPT.</span>
            </span>
            <span className="topbar__company">{data.me.company}</span>
          </div>

          <div className="stats">
            <div className="stat">
              <b className="gold">{money(data.me.budget)}</b>
              <span>Budget</span>
            </div>
            <div className="stat">
              <b>{money(payroll)}</b>
              <span>Payroll</span>
            </div>
            <div className="stat">
              <b>
                {data.agents.length}/{ROLES.length}
              </b>
              <span>Desks</span>
            </div>
            <button className="signout" onClick={signOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="floorplan">
        <div>
          <div className="room">
            <div className="room__wall">
              <RoomWall />
            </div>
            <div className="room__floor">
              <div className="desks">
                {ROLES.map((roleItem) => {
                  const hired = data.agents.find((item) => item.role === roleItem.slug) ?? null
                  const active = hired !== null && hired.id === selected && mode === 'agent'
                  const classes = [
                    'station',
                    hired ? '' : 'station--locked',
                    active ? 'station--active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')

                  return (
                    <button
                      key={roleItem.slug}
                      className={classes}
                      onClick={() => (hired ? openDesk(hired.id) : openHire(roleItem.slug))}
                      aria-label={
                        hired
                          ? `Talk to ${hired.name}, ${roleItem.title}`
                          : `Hire a ${roleItem.title} for ${money(roleItem.rate)} a month`
                      }
                    >
                      <span className="station__art">
                        <span className="station__sprite">
                          {hired ? (
                            <AgentSprite roleSlug={roleItem.slug} name={hired.name} size={3} />
                          ) : (
                            <LockBadge />
                          )}
                        </span>
                        <Desk empty={!hired} />
                      </span>
                      <span className="station__plate">
                        <span className="station__name">{hired ? hired.name : 'Open desk'}</span>
                        <span className="station__role">
                          {hired ? roleItem.plate : `Hire · ${money(roleItem.rate)}`}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="room__hint">Click a desk to talk. Open desks are for hire.</p>
            </div>
            <div className="room__scan" />
          </div>

          <section className="channels panel">
            <div className="channels__head">
              <h3>Channels</h3>
              <button
                className="btn btn--sm btn--ghost"
                onClick={() => {
                  setMode('channels')
                  setDoc(null)
                  setError(null)
                  setNotice(null)
                }}
              >
                {data.channels.length ? 'Manage' : 'Connect'}
              </button>
            </div>
            {data.channels.length ? (
              <ul className="channels__list">
                {data.channels.map((channel) => (
                  <li className="chip chip--on" key={channel.provider}>
                    <i className="dot" aria-hidden="true" />
                    {CHANNEL_MAP[channel.provider]?.name ?? channel.provider}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="channels__empty">
                No channels yet. Connect analytics, ads or email and your agents will answer against real
                numbers.
              </p>
            )}
          </section>
        </div>

        <aside className="rail">
          {mode === 'channels' ? (
            <div className="rail__card panel">
              <div className="agent-head">
                <div className="agent-head__text">
                  <h2>Channels</h2>
                  <p>
                    {data.channels.length} of {CHANNELS.length} connected
                  </p>
                </div>
                <button className="agent-head__close" onClick={backToDesk} aria-label="Close channels">
                  ✕
                </button>
              </div>
              <div className="rail__body">
                {error && <p className="form-error">{error}</p>}
                {notice && <div className="banner">{notice}</div>}
                <div className="stack">
                  {CHANNELS.map((channel) => {
                    const linked = data.channels.find((item) => item.provider === channel.id)
                    const editing = connecting === channel.id

                    return (
                      <div
                        className={linked ? 'provider provider--on' : 'provider'}
                        key={channel.id}
                      >
                        <div className="provider__top">
                          <div>
                            <p className="provider__name">{channel.name}</p>
                            <p className="provider__note">{channel.note}</p>
                            {linked && (
                              <span className="provider__account">
                                <i className="dot" aria-hidden="true" />
                                {linked.account}
                              </span>
                            )}
                          </div>
                          <span className="provider__cat">{channel.category}</span>
                        </div>

                        {linked ? (
                          <button
                            className="btn btn--sm btn--ghost"
                            style={{ marginTop: 12 }}
                            onClick={() => disconnect(channel.id)}
                            disabled={busy}
                          >
                            Disconnect
                          </button>
                        ) : editing ? (
                          <div className="provider__form">
                            <input
                              value={account}
                              onChange={(event) => setAccount(event.target.value)}
                              placeholder={channel.placeholder}
                              aria-label={channel.fieldLabel}
                            />
                            <button
                              className="btn btn--sm btn--mint"
                              onClick={() => connect(channel.id)}
                              disabled={busy}
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            className="btn btn--sm btn--ghost"
                            style={{ marginTop: 12 }}
                            onClick={() => {
                              setConnecting(channel.id)
                              setAccount('')
                            }}
                            disabled={busy}
                          >
                            Connect
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : mode === 'hire' && hiring ? (
            <div className="rail__card panel">
              <div className="agent-head">
                <div className="agent-head__portrait">
                  <AgentSprite roleSlug={hiring.slug} name={hiring.slug} size={2} dim />
                </div>
                <div className="agent-head__text">
                  <h2>Hire a {hiring.title}</h2>
                  <p>{hiring.tagline}</p>
                </div>
                <button className="agent-head__close" onClick={backToDesk} aria-label="Close">
                  ✕
                </button>
              </div>
              <div className="rail__body">
                <div className="hire">
                  <p className="hire__price">
                    <b>{money(hiring.rate)}</b>
                    <span>per month</span>
                  </p>
                  <p>{hiring.blurb}</p>

                  <p className="section-label">Focus</p>
                  <ul className="taglist">
                    {hiring.focus.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>

                  <p className="section-label">Playbooks on this desk</p>
                  <ul className="taglist">
                    {hiring.playbooks.map((item) => (
                      <li key={item.id}>{item.title}</li>
                    ))}
                  </ul>

                  {error && <p className="form-error">{error}</p>}

                  <button
                    className="btn btn--full"
                    onClick={() => hire(hiring.slug)}
                    disabled={busy || data.me.budget < hiring.rate}
                  >
                    {data.me.budget < hiring.rate
                      ? 'Not in the budget'
                      : busy
                        ? 'Hiring…'
                        : `Hire for ${money(hiring.rate)}/mo`}
                  </button>
                  <p className="panel-note">{money(data.me.budget)} left in the budget this quarter.</p>
                </div>
              </div>
            </div>
          ) : agent && role ? (
            <div className="rail__card panel">
              <div className="agent-head">
                <div className="agent-head__portrait">
                  <AgentSprite roleSlug={agent.role} name={agent.name} size={2} />
                </div>
                <div className="agent-head__text">
                  <h2>{agent.name}</h2>
                  <p>
                    {role.title} · Lv {level}
                    <br />
                    {role.rate === 0 ? 'Included' : `${money(role.rate)}/mo`}
                  </p>
                </div>
                <button
                  className="agent-head__close"
                  onClick={() => {
                    setMode('channels')
                    setDoc(null)
                  }}
                  aria-label="Open channels"
                  title="Channels"
                >
                  ⌗
                </button>
              </div>

              <div className="tabs">
                {(
                  [
                    ['chat', 'Desk'],
                    ['playbooks', 'Playbooks'],
                    ['files', 'Files'],
                  ] as [Tab, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={tab === key && !doc ? 'tab tab--on' : 'tab'}
                    onClick={() => {
                      setTab(key)
                      setDoc(null)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="rail__body" ref={bodyRef}>
                {error && <p className="form-error">{error}</p>}
                {notice && <div className="banner">{notice}</div>}

                {doc ? (
                  <>
                    <button className="back" onClick={() => setDoc(null)}>
                      ← Back to {tab === 'files' ? 'files' : 'the desk'}
                    </button>
                    <p className="section-label">{doc.title}</p>
                    <Rich text={doc.body} />
                  </>
                ) : tab === 'chat' ? (
                  <div className="thread">
                    {thread.length === 0 && (
                      <p className="channels__empty">
                        {agent.name} has not said anything yet. Ask a question below.
                      </p>
                    )}
                    {thread.map((message) => (
                      <div
                        className={message.author === 'you' ? 'msg msg--you' : 'msg msg--agent'}
                        key={message.id}
                      >
                        <span className="msg__who">
                          {message.author === 'you' ? 'You' : agent.name}
                        </span>
                        {message.author === 'you' ? (
                          <div className="rich">
                            <p>{message.body}</p>
                          </div>
                        ) : (
                          <Rich text={message.body} />
                        )}
                      </div>
                    ))}

                    {pending && pending.agentId === agent.id && (
                      <>
                        <div className="msg msg--you">
                          <span className="msg__who">You</span>
                          <div className="rich">
                            <p>{pending.text}</p>
                          </div>
                        </div>
                        <div className="msg msg--agent">
                          <span className="msg__who">{agent.name}</span>
                          <span className="typing" aria-label="Typing">
                            <i />
                            <i />
                            <i />
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                ) : tab === 'playbooks' ? (
                  <>
                    <p className="section-label">Playbooks</p>
                    <div className="stack">
                      {role.playbooks.map((playbook) => (
                        <button
                          key={playbook.id}
                          className="pb"
                          onClick={() => pullPlaybook(playbook.id)}
                          disabled={busy}
                        >
                          <span className="pb__icon" aria-hidden="true" />
                          <span className="pb__text">
                            <strong>{playbook.title}</strong>
                            <span>{playbook.summary}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="panel-note">
                      Every playbook produces a document with {data.me.company}&apos;s name in it. It lands in
                      Files.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="section-label">
                      Files · {docs.length} {docs.length === 1 ? 'document' : 'documents'}
                    </p>
                    {docs.length ? (
                      <div className="stack">
                        {docs.map((item) => (
                          <button key={item.id} className="doc-link" onClick={() => setDoc(item)}>
                            <strong>{item.title}</strong>
                            <span>{new Date(item.createdAt).toLocaleDateString('en-US')}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="empty">
                        <p>{agent.name} has not filed anything yet.</p>
                        <button className="btn btn--sm" onClick={() => setTab('playbooks')}>
                          Open playbooks
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {tab === 'chat' && !doc && (
                <div className="rail__foot">
                  <div className="composer">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          void send()
                        }
                      }}
                      placeholder={`Ask ${agent.name} anything…`}
                      rows={2}
                      maxLength={2000}
                      aria-label={`Message ${agent.name}`}
                    />
                    <button className="btn btn--sm" onClick={() => void send()} disabled={busy || !draft.trim()}>
                      Send
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rail__card panel">
              <div className="agent-head">
                <div className="agent-head__text">
                  <h2>No desk selected</h2>
                  <p>Pick an agent on the floor</p>
                </div>
              </div>
              <div className="rail__body">
                <div className="empty">
                  <p>Click any agent at a desk to talk to them.</p>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
