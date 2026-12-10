'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChatActions } from '@/components/ChatActions'
import { Rich } from '@/components/Rich'
import { Thinking } from '@/components/Thinking'

type ChatMsg = { id: string; author: 'you' | 'agent'; body: string }
type Conversation = { id: string; title: string; updatedAt: string }
type Doc = { id: string; title: string; kind: string; createdAt: string }

type Props = {
  name: string
  company: string
  messages: ChatMsg[]
  conversations: Conversation[]
  activeId: string | null
  busy: boolean
  failedIds: string[]
  error: string | null
  documents: Doc[]
  uploading: { name: string; pct: number } | null
  renderTrace?: (id: string) => ReactNode
  documentNode?: ReactNode
  onSend: (text: string) => void
  onStop: () => void
  onRetry: (text: string) => void
  onNewChat: () => void
  onOpenConversation: (id: string) => void
  onOpenOffice: () => void
  onOpenTeam: () => void
  onOpenStudio: () => void
  onOpenSettings: () => void
  onOpenDoc: (id: string) => void
  onUpload: (file: File) => void
}

/* ---------- icons: one stroke weight, 18 px, same column ---------- */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function IconPlus() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" {...S} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.6-3.6" />
    </svg>
  )
}

function IconAgents() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
      <path d="M16 6.2a3 3 0 0 1 0 5.6M17.4 19.5a5 5 0 0 0-2.2-4.2" />
    </svg>
  )
}

function IconOffice() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <path d="M4 20V7.5L12 3l8 4.5V20" />
      <path d="M4 20h16M9 20v-5h6v5" />
    </svg>
  )
}

function IconNetwork() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="5" cy="6" r="2" />
      <circle cx="19" cy="6" r="2" />
      <circle cx="5" cy="18" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="M6.6 7.2l3.4 3.2M17.4 7.2L14 10.4M6.6 16.8L10 13.6M17.4 16.8L14 13.6" />
    </svg>
  )
}

function IconCreators() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <path d="M15 4.5l4.5 4.5-9 9H6v-4.5z" />
      <path d="M4 20h16" />
    </svg>
  )
}

function IconChat() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" {...S} aria-hidden="true">
      <path d="M20 15a2 2 0 0 1-2 2H9l-4 3.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2z" />
    </svg>
  )
}

function IconChevron() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" {...S} aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function IconSidebar() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9.5 4.5v15" />
    </svg>
  )
}

function IconMenu() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" {...S} aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

function IconMic() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <rect x="9.2" y="3" width="5.6" height="10" rx="2.8" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" />
    </svg>
  )
}

function IconWave() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <path d="M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3" />
    </svg>
  )
}

function IconSend() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  )
}

function IconStop() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="1.6" fill="currentColor" />
    </svg>
  )
}

function IconGear() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...S} aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.4-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.2a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4z" />
    </svg>
  )
}

function Spark({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="oc__spark">
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <path d="M12 2.4v19.2M2.4 12h19.2M5.2 5.2l13.6 13.6M18.8 5.2L5.2 18.8" />
      </g>
    </svg>
  )
}

/* ---------- helpers ---------- */

function day(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const same = date.toDateString() === now.toDateString()
  if (same) return 'Today'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function groupMessages(messages: ChatMsg[]): Array<{ author: 'you' | 'agent'; items: ChatMsg[] }> {
  const out: Array<{ author: 'you' | 'agent'; items: ChatMsg[] }> = []
  for (const message of messages) {
    const last = out[out.length - 1]
    if (last && last.author === message.author) last.items.push(message)
    else out.push({ author: message.author, items: [message] })
  }
  return out
}

function greetingWord(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function OfficeChat({
  name,
  company,
  messages,
  conversations,
  activeId,
  busy,
  failedIds,
  error,
  documents,
  uploading,
  renderTrace,
  documentNode,
  onSend,
  onStop,
  onRetry,
  onNewChat,
  onOpenConversation,
  onOpenOffice,
  onOpenTeam,
  onOpenStudio,
  onOpenSettings,
  onOpenDoc,
  onUpload,
}: Props) {
  const [draft, setDraft] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [hello, setHello] = useState('Hello')
  const [jump, setJump] = useState(false)

  const area = useRef<HTMLTextAreaElement | null>(null)
  const scroll = useRef<HTMLDivElement | null>(null)
  const stick = useRef(true)
  const file = useRef<HTMLInputElement | null>(null)

  useEffect(() => setHello(greetingWord()), [])

  const groups = useMemo(() => groupMessages(messages), [messages])
  const threadMode = messages.length > 0 || busy

  const pinned = conversations[0] ?? null
  const recents = useMemo(() => {
    const rest = conversations.slice(1)
    if (!query.trim()) return rest
    const needle = query.trim().toLowerCase()
    return rest.filter((item) => item.title.toLowerCase().includes(needle))
  }, [conversations, query])

  useEffect(() => {
    const element = scroll.current
    if (!element) return
    element.scrollTop = element.scrollHeight
  }, [messages.length, busy])

  useEffect(() => {
    const element = scroll.current
    if (!element) return
    if (stick.current) element.scrollTop = element.scrollHeight
  }, [draft])

  function fitInput() {
    const element = area.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`
  }

  useEffect(fitInput, [draft])

  function submit() {
    const value = draft.trim()
    if (!value || busy) return
    setDraft('')
    onSend(value)
  }

  function onScroll() {
    const element = scroll.current
    if (!element) return
    const near = element.scrollHeight - element.scrollTop - element.clientHeight < 90
    stick.current = near
    setJump(!near)
  }

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 900px)').matches) setDrawer(false)
    else setCollapsed((value) => !value)
  }

  const composer = (
    <form
      className="oc__composer"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <label className="sr-only" htmlFor="oc-input">
        Message {name}
      </label>
      <textarea
        id="oc-input"
        ref={area}
        className="oc__input"
        rows={1}
        value={draft}
        placeholder="What should the team do next?"
        onChange={(event) => {
          setDraft(event.target.value)
          fitInput()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
          }
        }}
      />

      <div className="oc__bar">
        <button
          type="button"
          className="oc__tool"
          onClick={() => file.current?.click()}
          aria-label="Add a clip"
          title="Add a clip"
        >
          <IconPlus />
        </button>

        <div className="oc__bar-right">
          <button type="button" className="oc__tool" aria-label="Voice notes are not ready yet" title="Voice notes are not ready yet">
            <IconMic />
          </button>
          <button
            type="button"
            className="oc__tool oc__tool--tiny"
            onClick={onOpenStudio}
            aria-label="Open the studio"
            title="Studio"
          >
            <IconChevron />
          </button>
          {busy ? (
            <button type="button" className="oc__tool" onClick={onStop} aria-label="Stop the answer" title="Stop">
              <IconStop />
            </button>
          ) : (
            <button
              type={draft.trim() ? 'submit' : 'button'}
              className="oc__tool"
              onClick={draft.trim() ? undefined : () => onOpenStudio()}
              aria-label={draft.trim() ? 'Send the message' : 'Open the studio'}
              title={draft.trim() ? 'Send' : 'Studio'}
            >
              {draft.trim() ? <IconSend /> : <IconWave />}
            </button>
          )}
        </div>
      </div>
    </form>
  )

  const metaRow = (
    <div className="oc__meta">
      <button type="button" className="oc__meta-chip" onClick={onOpenStudio}>
        Studio <IconChevron />
      </button>
      <p className="oc__meta-model">
        <b>{name}</b> <span>CMO</span>
      </p>
    </div>
  )

  return (
    <div
      className={[
        'oc',
        drawer ? 'oc--drawer' : '',
        collapsed ? 'oc--collapsed' : '',
      ]
        .join(' ')
        .trim()}
    >
      <aside className="oc__side" aria-label="Chat menu">
        <div className="oc__brand">
          <span className="oc__mark" aria-hidden="true">
            P
          </span>
          <span className="oc__word">Polema</span>
          <button type="button" className="oc__icon" onClick={toggleSidebar} aria-label="Hide the menu">
            <IconSidebar />
          </button>
        </div>

        <button type="button" className="oc__new" onClick={onNewChat} disabled={busy}>
          <IconPlus /> New
        </button>

        <nav className="oc__nav">
          <button
            type="button"
            className={searchOpen ? 'oc__row oc__row--on' : 'oc__row'}
            onClick={() => setSearchOpen((value) => !value)}
            aria-pressed={searchOpen}
          >
            <IconSearch /> Search
          </button>
          {searchOpen && (
            <input
              className="oc__search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search chats"
              aria-label="Search chats"
              autoFocus
            />
          )}
          <button type="button" className="oc__row" onClick={onOpenTeam}>
            <IconAgents /> Agents
          </button>
          <button type="button" className="oc__row" onClick={onOpenOffice}>
            <IconOffice /> Office
          </button>
          <a className="oc__row" href="/?from=office#network">
            <IconNetwork /> Ad network <span className="oc__beta">Beta</span>
          </a>
          <a className="oc__row" href="/?from=office#creators">
            <IconCreators /> Creators
          </a>
        </nav>

        <div className="oc__group">
          <p className="oc__group-label">
            Pinned <IconChevron />
          </p>
          {pinned ? (
            <button
              type="button"
              className={pinned.id === activeId ? 'oc__pin oc__pin--on' : 'oc__pin'}
              onClick={() => {
                onOpenConversation(pinned.id)
                setDrawer(false)
              }}
            >
              <IconChat />
              <span>{pinned.title}</span>
            </button>
          ) : (
            <p className="oc__hint">Pin a chat to keep it here.</p>
          )}
        </div>

        <div className="oc__group oc__group--grow">
          <p className="oc__group-label">
            Recents <IconChevron />
          </p>
          {conversations.length === 0 && <p className="oc__hint">No chats yet.</p>}
          {recents.map((conversation) => (
            <button
              key={conversation.id}
              type="button"
              className={conversation.id === activeId ? 'oc__recent oc__recent--on' : 'oc__recent'}
              onClick={() => {
                onOpenConversation(conversation.id)
                setDrawer(false)
              }}
              title={conversation.title}
            >
              {conversation.title}
            </button>
          ))}
          {conversations.length > 1 && recents.length === 0 && <p className="oc__hint">No chat matches that.</p>}
        </div>

        <div className="oc__foot">
          <span className="oc__avatar" aria-hidden="true">
            {company.slice(0, 1).toUpperCase()}
          </span>
          <span className="oc__company">{company}</span>
          <button type="button" className="oc__icon" onClick={onOpenSettings} aria-label="Open settings">
            <IconGear />
          </button>
        </div>
      </aside>

      {drawer && <button type="button" className="oc__scrim" onClick={() => setDrawer(false)} aria-label="Close the menu" />}

      <main className="oc__main">
        <header className="oc__top">
          <button type="button" className="oc__menu" onClick={() => setDrawer(true)} aria-label="Open the menu">
            <IconMenu />
          </button>
          <p className="oc__plan">
            Free office · <a href="/?from=office">Upgrade</a>
          </p>
        </header>

        {!threadMode ? (
          <div className="oc__hero">
            <div className="oc__hero-inner">
              <h1 className="oc__greeting">
                <Spark />
                <span>
                  {hello}, {company}
                </span>
              </h1>

              {composer}
              {metaRow}
              {uploading && (
                <p className="oc__upload">
                  {uploading.name} · {uploading.pct}%
                </p>
              )}

              {documents.length > 0 && (
                <section className="oc__artifacts" aria-label="Recent deliverables">
                  <div className="oc__artifacts-head">
                    <h2>Recent deliverables</h2>
                    <button type="button" className="oc__link" onClick={onOpenStudio}>
                      View all
                    </button>
                  </div>
                  <div className="oc__cards">
                    {documents.slice(0, 3).map((doc) => (
                      <button type="button" key={doc.id} className="oc__card" onClick={() => onOpenDoc(doc.id)}>
                        <span className={`oc__thumb oc__thumb--${doc.kind}`} aria-hidden="true">
                          <i />
                          <i />
                          <i />
                          <i />
                          <i />
                        </span>
                        <span className="oc__card-foot">
                          <span className="oc__card-title">{doc.title}</span>
                          <span className="oc__card-date">{day(doc.createdAt)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <input
                ref={file}
                type="file"
                accept="video/*"
                hidden
                onChange={(event) => {
                  const next = event.target.files?.[0]
                  event.currentTarget.value = ''
                  if (next) onUpload(next)
                }}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="oc__thread" ref={scroll} onScroll={onScroll}>
              <div className="oc__col">
                {groups.map((group) => (
                  <div key={group.items[0].id} className={`oc__turn oc__turn--${group.author}`}>
                    {group.author === 'agent' && (
                      <p className="oc__who">
                        <Spark size={15} />
                        {name}
                      </p>
                    )}
                    {group.items.map((message) =>
                      group.author === 'you' ? (
                        <div key={message.id} className="oc__mine">
                          <div className={failedIds.includes(message.id) ? 'oc__bubble oc__bubble--failed' : 'oc__bubble'}>
                            {message.body}
                          </div>
                          {failedIds.includes(message.id) && (
                            <p className="oc__failed">
                              Not sent.
                              <button type="button" onClick={() => onRetry(message.body)}>
                                Retry
                              </button>
                            </p>
                          )}
                        </div>
                      ) : (
                        <div key={message.id} className="oc__answer">
                          <div className="oc__text">
                            <Rich text={message.body} />
                          </div>
                          <ChatActions
                            text={message.body}
                            onRetry={onRetry ? () => onRetry(group.items[0].body) : undefined}
                          />
                          {renderTrace?.(message.id)}
                        </div>
                      ),
                    )}
                  </div>
                ))}

                {busy && (
                  <div className="oc__turn oc__turn--agent">
                    <p className="oc__who">
                      <Spark size={15} />
                      {name}
                    </p>
                    <Thinking
                      steps={[
                        'Reading your brief',
                        'Searching the office',
                        'Thinking through it',
                        'Writing the reply',
                      ]}
                    />
                  </div>
                )}

                {error && (
                  <div className="oc__error" role="alert">
                    <span>{error}</span>
                  </div>
                )}

                {documentNode}
              </div>
            </div>

            {jump && (
              <button
                type="button"
                className="oc__jump"
                onClick={() => {
                  const element = scroll.current
                  if (element) element.scrollTop = element.scrollHeight
                  stick.current = true
                  setJump(false)
                }}
                aria-label="Jump to the latest message"
              >
                <IconChevron />
              </button>
            )}

            <div className="oc__dock">
              <div className="oc__dock-inner">
                {composer}
                {metaRow}
                {uploading && (
                  <p className="oc__upload">
                    {uploading.name} · {uploading.pct}%
                  </p>
                )}
                <p className="oc__note">{name} can make mistakes. Check the work.</p>
              </div>
            </div>
            <input
              ref={file}
              type="file"
              accept="video/*"
              hidden
              onChange={(event) => {
                const next = event.target.files?.[0]
                event.currentTarget.value = ''
                if (next) onUpload(next)
              }}
            />
          </>
        )}
      </main>
    </div>
  )
}
