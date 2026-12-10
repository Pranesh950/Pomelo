'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChatActions } from '@/components/ChatActions'
import { Rich } from '@/components/Rich'
import { Thinking } from '@/components/Thinking'

export type ChatThreadMessage = { id: string; author: 'you' | 'agent'; body: string }

type Props = {
  name: string
  role?: string
  messages: ChatThreadMessage[]
  busy: boolean
  research: boolean
  starters?: string[]
  failedIds?: string[]
  error?: string | null
  emptyAction?: ReactNode
  beforeComposer?: ReactNode
  documentNode?: ReactNode
  renderTrace?: (id: string) => ReactNode
  onSend: (text: string) => void | Promise<void>
  onStop?: () => void
  onRetry?: (text: string) => void
}

type Group = { author: 'you' | 'agent'; items: ChatThreadMessage[] }

function groupMessages(messages: ChatThreadMessage[]): Group[] {
  const groups: Group[] = []
  for (const message of messages) {
    const last = groups[groups.length - 1]
    if (last && last.author === message.author) last.items.push(message)
    else groups.push({ author: message.author, items: [message] })
  }
  return groups
}

export function ChatThread({
  name,
  role = 'CMO',
  messages,
  busy,
  research,
  starters = [],
  failedIds = [],
  error,
  emptyAction,
  beforeComposer,
  documentNode,
  renderTrace,
  onSend,
  onStop,
  onRetry,
}: Props) {
  const scroll = useRef<HTMLDivElement | null>(null)
  const stick = useRef(true)
  const area = useRef<HTMLTextAreaElement | null>(null)
  const wasBusy = useRef(busy)
  const [jump, setJump] = useState(false)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')

  const groups = useMemo(() => groupMessages(messages), [messages])
  const lastPrompt = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].author === 'you') return messages[i].body
    }
    return null
  }, [messages])

  const steps = research
    ? ['Reading your brief', 'Searching the web', 'Reading the pages', 'Writing the reply']
    : ['Reading your brief', 'Searching the office', 'Thinking through it', 'Writing the reply']

  useEffect(() => {
    if (busy && !wasBusy.current) setNote('Generating an answer')
    if (!busy && wasBusy.current) setNote('Answer ready')
    wasBusy.current = busy
  }, [busy])

  // Open at the newest turn.
  useEffect(() => {
    const element = scroll.current
    if (!element) return
    element.scrollTop = element.scrollHeight
    const frame = requestAnimationFrame(() => {
      element.scrollTop = element.scrollHeight
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  // Keep the newest turn in view only while the reader is at the bottom.
  useEffect(() => {
    const element = scroll.current
    if (!element) return
    if (stick.current) {
      element.scrollTop = element.scrollHeight
      setJump(false)
    } else if (messages.length > 0) {
      setJump(true)
    }
  }, [messages, busy])

  function fitInput() {
    const element = area.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }

  useEffect(fitInput, [draft])

  // The placeholder wraps on narrow screens; size the box to it before typing.
  useEffect(fitInput, [])

  // A keyboard that opens shrinks the window. Stay pinned if the reader was at the bottom.
  useEffect(() => {
    const onResize = () => {
      const element = scroll.current
      if (element && stick.current) element.scrollTop = element.scrollHeight
      fitInput()
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function onScroll() {
    const element = scroll.current
    if (!element) return
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 80
    stick.current = nearBottom
    if (nearBottom) setJump(false)
  }

  function jumpToLatest() {
    const element = scroll.current
    if (!element) return
    stick.current = true
    element.scrollTop = element.scrollHeight
    setJump(false)
  }

  function submit() {
    const value = draft.trim()
    if (!value || busy) return
    setDraft('')
    void onSend(value)
  }

  function retry(text: string) {
    if (busy || !onRetry) return
    onRetry(text)
  }

  return (
    <div className="chat">
      <div
        className={messages.length === 0 && !busy ? 'chat__scroll chat__scroll--empty' : 'chat__scroll'}
        ref={scroll}
        onScroll={onScroll}
      >
        <div className="chat__col">
          {messages.length === 0 && !busy ? (
            <div className="chat__empty">
              <p className="chat__empty-line">Ask about your ads, posts or the plan.</p>
              {starters.length > 0 && (
                <div className="chat__starters">
                  {starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      className="chat__starter"
                      onClick={() => void onSend(starter)}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
              {emptyAction && <div className="chat__empty-action">{emptyAction}</div>}
            </div>
          ) : null}

          {groups.map((group, groupIndex) => {
            const prompt = (() => {
              for (let i = groupIndex - 1; i >= 0; i -= 1) {
                if (groups[i].author === 'you') return groups[i].items[groups[i].items.length - 1].body
              }
              return null
            })()

            return (
              <div key={group.items[0].id} className={`chat__group chat__group--${group.author}`}>
                {group.author === 'agent' && (
                  <div className="chat__meta">
                    <span className="chat__avatar" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="chat__name">{name}</span>
                    <span className="chat__role">{role}</span>
                  </div>
                )}

                {group.items.map((message) =>
                  group.author === 'you' ? (
                    <div key={message.id} className="chat__mine">
                      <div className={failedIds.includes(message.id) ? 'chat__bubble chat__bubble--failed' : 'chat__bubble'}>
                        {message.body}
                      </div>
                      {failedIds.includes(message.id) && (
                        <div className="chat__failed">
                          <span>Not sent.</span>
                          {onRetry && (
                            <button type="button" onClick={() => retry(message.body)}>
                              Retry
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div key={message.id} className="chat__answer">
                      <div className="chat__text">
                        <Rich text={message.body} />
                      </div>
                      <ChatActions
                        text={message.body}
                        onRetry={onRetry ? () => prompt && retry(prompt) : undefined}
                      />
                      {renderTrace?.(message.id)}
                    </div>
                  ),
                )}
              </div>
            )
          })}

          {busy && (
            <div className="chat__group chat__group--agent">
              <div className="chat__meta">
                <span className="chat__avatar" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span className="chat__name">{name}</span>
                <span className="chat__role">{role}</span>
              </div>
              <Thinking steps={steps} />
            </div>
          )}

          {error && (
            <div className="chat__error" role="alert">
              <span>{error}</span>
              {lastPrompt && onRetry && (
                <button type="button" onClick={() => retry(lastPrompt)}>
                  Retry
                </button>
              )}
            </div>
          )}

          {documentNode}
        </div>
      </div>

      {jump && (
        <button
          type="button"
          className="chat__jump"
          onClick={jumpToLatest}
          aria-label="Jump to the latest message"
          title="Jump to the latest message"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        </button>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {note}
      </p>

      <footer className="chat__foot">
        <div className="chat__col">
          {beforeComposer}
          <form
            className="chat__composer"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <label className="sr-only" htmlFor="chat-input">
              Message {name}
            </label>
            <textarea
              id="chat-input"
              ref={area}
              className="chat__input"
              rows={1}
              value={draft}
              placeholder="Ask about your ads, posts or the plan"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  submit()
                }
              }}
            />
            {busy ? (
              <button
                type="button"
                className="chat__send chat__send--stop"
                onClick={onStop}
                aria-label="Stop the answer"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
                </svg>
              </button>
            ) : (
              <button type="submit" className="chat__send" disabled={!draft.trim()} aria-label="Send message">
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </button>
            )}
          </form>
          <p className="chat__note">{name} can make mistakes. Check the work.</p>
        </div>
      </footer>
    </div>
  )
}
