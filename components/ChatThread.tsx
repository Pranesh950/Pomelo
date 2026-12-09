'use client'

import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike,
} from '@assistant-ui/react'
import { Rich } from '@/components/Rich'
import { Thinking } from '@/components/Thinking'

export type ChatThreadMessage = { id: string; author: 'you' | 'agent'; body: string }

type Props = {
  name: string
  messages: ChatThreadMessage[]
  busy: boolean
  elapsed: number
  research: boolean
  emptyAction?: ReactNode
  beforeComposer?: ReactNode
  documentNode?: ReactNode
  renderTrace?: (id: string) => ReactNode
  onSend: (text: string) => void | Promise<void>
}

/** Plain text part, rendered with the office's own formatter. */
function TextPart({ text }: { text: string }) {
  return <Rich text={text} />
}

function UserRow() {
  return (
    <MessagePrimitive.Root className="hq__msg hq__msg--you">
      <span className="hq__who">You</span>
      <MessagePrimitive.Parts components={{ Text: TextPart }} />
    </MessagePrimitive.Root>
  )
}

function AssistantRow({
  id,
  name,
  renderTrace,
}: {
  id: string
  name: string
  renderTrace?: (id: string) => ReactNode
}) {
  // While a run is live the runtime holds an empty assistant message.
  // The working card below the list stands in for it.
  const hasText = useAuiState((state) => {
    const content =
      (state.message as { content?: readonly { type?: string; text?: string }[] }).content ?? []
    return content.some((part) => (part.type === 'text' ? Boolean(part.text?.trim()) : true))
  })
  const running = useAuiState((state) => state.thread.isRunning)
  if (!hasText && running) return null

  return (
    <MessagePrimitive.Root className="hq__turn">
      <div className="hq__msg hq__msg--cmo">
        <div className="hq__msg-head">
          <span className="hq__who">{name}</span>
          <ActionBarPrimitive.Copy className="hq__copy">
            <MessagePrimitive.If copied={false}>Copy</MessagePrimitive.If>
            <MessagePrimitive.If copied={true}>Copied</MessagePrimitive.If>
          </ActionBarPrimitive.Copy>
        </div>
        <MessagePrimitive.Parts components={{ Text: TextPart }} />
      </div>
      {renderTrace?.(id)}
    </MessagePrimitive.Root>
  )
}

export function ChatThread({
  name,
  messages,
  busy,
  elapsed,
  research,
  emptyAction,
  beforeComposer,
  documentNode,
  renderTrace,
  onSend,
}: Props) {
  const converted = useMemo<ThreadMessageLike[]>(
    () =>
      messages.slice(-60).map((message) => ({
        id: message.id,
        role: message.author === 'you' ? 'user' : 'assistant',
        content: [{ type: 'text', text: message.body }],
      })),
    [messages],
  )

  // Keep the newest message in view when a reply lands. The library's own
  // follow misses the swap from the working card to the finished reply.
  const rootRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const node = rootRef.current?.querySelector<HTMLElement>('.hq__chatview-thread')
    if (!node) return
    const frame = requestAnimationFrame(() => {
      node.scrollTop = node.scrollHeight
    })
    return () => cancelAnimationFrame(frame)
  }, [converted.length, busy])

  const runtime = useExternalStoreRuntime({
    messages: converted,
    convertMessage: (message) => message,
    isRunning: busy,
    onNew: async (message: AppendMessage) => {
      const text = message.content
        .filter((part): part is Extract<typeof part, { type: 'text' }> => part.type === 'text')
        .map((part) => part.text)
        .join('\n')
        .trim()
      if (text) await onSend(text)
    },
  })

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="hq__chat-root" ref={rootRef}>
      <ThreadPrimitive.Root className="hq__chat-root-inner">
        <ThreadPrimitive.Viewport className="hq__chatview-thread">
          <div className="hq__chatview-col hq__chat-col">
            <ThreadPrimitive.Empty>
              <div className="hq__chat-empty">
                <span className="hq__chat-empty-mark" aria-hidden="true">
                  ✦
                </span>
                <h2>What are we launching?</h2>
                {emptyAction}
              </div>
            </ThreadPrimitive.Empty>

            <ThreadPrimitive.Messages>
              {({ message }) =>
                message.role === 'user' ? (
                  <UserRow />
                ) : (
                  <AssistantRow id={message.id} name={name} renderTrace={renderTrace} />
                )
              }
            </ThreadPrimitive.Messages>

            {busy && (
              <div className="hq__turn">
                <div className="hq__msg hq__msg--cmo hq__msg--live">
                  <span className="hq__who">{name}</span>
                  <Thinking
                    label="Working on it"
                    steps={
                      research
                        ? ['Reading your brief', 'Searching the web', 'Reading the pages', 'Writing the reply']
                        : ['Reading your brief', 'Searching the office', 'Thinking through it', 'Writing the reply']
                    }
                  />
                  <p className="hq__live-note">
                    {elapsed >= 45 ? 'Still going — a backup model is on it' : 'Working'}
                    {elapsed > 0 ? ` · ${elapsed}s` : '…'}
                  </p>
                </div>
              </div>
            )}

            {documentNode}
          </div>
        </ThreadPrimitive.Viewport>

        <footer className="hq__chatview-foot">
          <div className="hq__chatview-col hq__chat-col">
            {beforeComposer}
            <ComposerPrimitive.Root className="hq__compose hq__chat-compose">
              <ComposerPrimitive.Input
                className="hq__input"
                placeholder={`Ask ${name} what to do next…`}
                aria-label="Message your CMO"
                rows={1}
              />
              <ComposerPrimitive.Send className="hq__send">Send</ComposerPrimitive.Send>
            </ComposerPrimitive.Root>
          </div>
        </footer>
      </ThreadPrimitive.Root>
      </div>
    </AssistantRuntimeProvider>
  )
}
