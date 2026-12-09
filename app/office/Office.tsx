'use client'

import { FormEvent, Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AgentSprite } from '@/components/AgentSprite'
import { OfficeRadio } from '@/components/OfficeRadio'
import { Onboarding } from '@/components/Onboarding'
import { PixelOffice, SPOTS } from '@/components/PixelOffice'
import { Rich } from '@/components/Rich'
import { Thinking } from '@/components/Thinking'
import { DECOR_SETS } from '@/lib/decor'
import { MAX_CLIP_BYTES, CHUNK_BYTES, aspectLabel, formatBytes, formatSeconds } from '@/lib/media'
import { ROLES, ROLE_MAP } from '@/lib/roles'
import type {
  AgentData,
  ConversationData,
  DocData,
  MediaData,
  MessageData,
  OfficeData,
  OfficeProfileData,
} from '@/lib/types'

type Result = { ok: boolean; error?: string } & Record<string, unknown>
type WorkMode = 'brief' | 'research'

/** Mirrors the server rule: a link or a lookup gets the web tools. */
const RESEARCH_RE = /(https?:\/\/\S+|\b(look up|search the web|google|browse|visit|open the (site|page|link)|check (their|the|our) (site|website|pricing|page))\b)/i
type Panel = 'studio' | 'team' | 'settings' | null
type View = 'office' | 'chat'
type Handoff = { agentId: string; role: string; message: string; doc?: DocData }
type TrailStep = { key: string; label: string; detail?: string }
type ReplyMeta = { ms: number | null; usedAi: boolean; trail: TrailStep[]; note: string | null }
type AiCheck = {
  ok: boolean
  provider: string | null
  model: string | null
  ms: number | null
  sample: string | null
  error: string | null
  tried: { provider: string; message: string }[]
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + step)))
  }
  return btoa(binary)
}

/** Read the real length and shape of the file before it leaves the machine. */
function probeVideo(file: File): Promise<{ seconds: number | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    let settled = false
    const finish = (value: { seconds: number | null; width: number | null; height: number | null }) => {
      if (settled) return
      settled = true
      URL.revokeObjectURL(url)
      resolve(value)
    }
    video.preload = 'metadata'
    video.onloadedmetadata = () =>
      finish({
        seconds: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null,
        width: video.videoWidth || null,
        height: video.videoHeight || null,
      })
    video.onerror = () => finish({ seconds: null, width: null, height: null })
    window.setTimeout(() => finish({ seconds: null, width: null, height: null }), 4000)
    video.src = url
  })
}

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
  if (agent.paused) return 'Paused'
  return 'Working'
}

function timeAgo(value: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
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

/** The receipt under a CMO reply: what actually ran, in order. */
function Trace({ meta, name }: { meta: ReplyMeta; name: string }) {
  return (
    <details className="trace" aria-label={`How ${name} answered`}>
      <summary className="trace__head">
        <span className={meta.usedAi ? 'trace__badge trace__badge--live' : 'trace__badge'} aria-hidden="true" />
        <b>{meta.usedAi ? 'Model run' : 'House reply'}</b>
        {meta.ms !== null && <span className="trace__ms">{(meta.ms / 1000).toFixed(1)} s</span>}
        <span className="trace__count">
          {meta.trail.length} steps <i aria-hidden="true">⌄</i>
        </span>
      </summary>
      <div className="trace__body">
        <ol className="trace__steps">
          {meta.trail.map((step, index) => (
            <li key={`${step.key}-${index}`} className={step.key === 'handoff' ? 'trace__step trace__step--hand' : 'trace__step'}>
              <span className="trace__mark" aria-hidden="true" />
              <span className="trace__body-text">
                <b>{step.label}</b>
                {step.detail && <small>{step.detail}</small>}
              </span>
            </li>
          ))}
        </ol>
        {meta.note && <p className="trace__note">Why the fallback: {meta.note}</p>}
      </div>
    </details>
  )
}

export function Office({ data }: { data: OfficeData }) {
  const router = useRouter()
  const [agents, setAgents] = useState<AgentData[]>(data.agents)
  const [messages, setMessages] = useState<MessageData[]>(data.messages)
  const [documents, setDocuments] = useState<DocData[]>(data.documents)
  const [decor, setDecor] = useState<string[]>(data.decor)
  const [clips, setClips] = useState<MediaData[]>(data.media)
  const [conversations, setConversations] = useState<ConversationData[]>(data.conversations)
  const [company, setCompany] = useState<OfficeProfileData | null>(data.profile ?? null)
  const [brief, setBrief] = useState<'first' | 'edit' | null>(data.profile?.complete ? null : 'first')
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    const cmoId = data.agents.find((agent) => agent.role === 'cmo')?.id
    return data.conversations.find((conversation) => conversation.agentId === cmoId)?.id ?? null
  })
  const [clipPreview, setClipPreview] = useState<MediaData | null>(null)
  const [sideOpen, setSideOpen] = useState(false)
  const chatUploadRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState<{ name: string; pct: number } | null>(null)
  const [dropping, setDropping] = useState(false)
  const [studioDoc, setStudioDoc] = useState<DocData | null>(null)
  const [check, setCheck] = useState<AiCheck | null>(null)
  const [sdkCheck, setSdkCheck] = useState<{ ok: boolean; ms: number | null; sample: string | null; tried: AiCheck['tried'] } | null>(null)
  const [toolsCheck, setToolsCheck] = useState<{ ok: boolean; called: boolean; ms: number | null; tried: AiCheck['tried'] } | null>(null)
  const [checking, setChecking] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  // Chat is the product. The floor is one click away, not the front door.
  const [view, setView] = useState<View>('chat')
  const [meta, setMeta] = useState<Record<string, ReplyMeta>>({})
  const [profileId, setProfileId] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [copied, setCopied] = useState<string | null>(null)
  const [workMode, setWorkMode] = useState<WorkMode>('brief')
  const [delegate, setDelegate] = useState<{ agentId: string; nonce: number } | null>(null)
  const threadRef = useRef<HTMLDivElement | null>(null)

  const cmo = useMemo(() => agents.find((agent) => agent.role === 'cmo') ?? null, [agents])
  const specialists = useMemo(() => agents.filter((agent) => agent.role !== 'cmo'), [agents])
  const cmoConversations = useMemo(
    () =>
      conversations
        .filter((conversation) => conversation.agentId === cmo?.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [cmo, conversations],
  )
  const cmoMessages = useMemo(
    () =>
      cmo
        ? messages.filter(
            (message) =>
              message.agentId === cmo.id &&
              (activeConversationId
                ? message.conversationId === activeConversationId
                : !message.conversationId),
          )
        : [],
    [cmo, messages, activeConversationId],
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
    if (view !== 'chat') return
    const node = threadRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, view, busy, document?.id, activeConversationId])

  useEffect(() => {
    if (busy !== 'chat') {
      setElapsed(0)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [busy])

  useEffect(() => {
    if (!cmo) return
    if (activeConversationId && cmoConversations.some((conversation) => conversation.id === activeConversationId)) {
      return
    }
    const latest = cmoConversations[0]
    if (latest) setActiveConversationId(latest.id)
  }, [cmo, cmoConversations, activeConversationId])

  function togglePanel(next: Exclude<Panel, null>) {
    setError('')
    setProfileId(null)
    setPanel((current) => (current === next ? null : next))
  }

  function showView(next: View) {
    setError('')
    setPanel(null)
    setProfileId(null)
    setView(next)
  }

  function openAgent(agent: AgentData) {
    setError('')
    if (agent.role === 'cmo') {
      setProfileId(null)
      setPanel(null)
      setView('chat')
      setSideOpen(false)
      return
    }
    setPanel(null)
    setView('office')
    setProfileId((current) => (current === agent.id ? null : agent.id))
  }

  async function newChat() {
    if (!cmo || busy) return
    setBusy('new-chat')
    setError('')
    const result = await call({ type: 'new-chat', agentId: cmo.id })
    setBusy(null)
    if (!result.ok) {
      setError(result.error ?? 'That chat could not start.')
      return
    }
    const conversation = result.conversation as ConversationData
    setConversations((prev) => [conversation, ...prev])
    setActiveConversationId(conversation.id)
    setInput('')
    setPreview(null)
    setPanel(null)
    setProfileId(null)
    setSideOpen(false)
    setView('chat')
  }

  function openConversation(conversation: ConversationData) {
    setActiveConversationId(conversation.id)
    setPreview(null)
    setPanel(null)
    setProfileId(null)
    setSideOpen(false)
    setView('chat')
  }

  async function send() {
    const value = input.trim()
    if (!cmo || !value || busy) return

    let conversationId = activeConversationId
    if (!conversationId) {
      setBusy('new-chat')
      const created = await call({ type: 'new-chat', agentId: cmo.id })
      if (!created.ok) {
        setBusy(null)
        setError(created.error ?? 'That chat could not start.')
        return
      }
      const conversation = created.conversation as ConversationData
      conversationId = conversation.id
      setConversations((prev) => [conversation, ...prev])
      setActiveConversationId(conversation.id)
    }

    setBusy('chat')
    setError('')
    setInput('')
    setWorkMode(RESEARCH_RE.test(value) ? 'research' : 'brief')
    setPanel(null)
    setView('chat')

    const optimistic: MessageData = {
      id: `sent-${Date.now()}`,
      agentId: cmo.id,
      conversationId,
      author: 'you',
      body: value,
    }
    setMessages((prev) => [...prev, optimistic])

    const result = await call({ type: 'chat', agentId: cmo.id, conversationId, message: value })
    setBusy(null)

    if (!result.ok) {
      setMessages((prev) => prev.filter((message) => message.id !== optimistic.id))
      setInput(value)
      setError(result.error ?? 'That message did not send.')
      return
    }

    setConversations((prev) =>
      prev
        .map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                title:
                  conversation.title === 'New chat' ? value.slice(0, 60) : conversation.title,
                updatedAt: new Date().toISOString(),
              }
            : conversation,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    )

    if (result.body) {
      const replyId = `reply-${Date.now()}`
      setMessages((prev) => [
        ...prev,
        { id: replyId, agentId: cmo.id, conversationId, author: 'agent', body: String(result.body) },
      ])
      const trail = Array.isArray(result.trail) ? (result.trail as TrailStep[]) : []
      setMeta((prev) => ({
        ...prev,
        [replyId]: {
          ms: typeof result.ms === 'number' ? result.ms : null,
          usedAi: Boolean(result.usedAi),
          trail,
          note: typeof result.note === 'string' ? result.note : null,
        },
      }))
    }

    const handoff = result.delegate as Handoff | null | undefined
    if (handoff) {
      setMessages((prev) => [
        ...prev,
        {
          id: `handoff-${Date.now()}`,
          agentId: handoff.agentId,
          conversationId,
          author: 'agent',
          body: handoff.message,
        },
      ])
      if (handoff.doc) {
        const doc = handoff.doc
        setDocuments((prev) => [doc, ...prev.filter((item) => item.id !== doc.id)])
        setPreview(doc.id)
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
      setPanel(null)
      setView('chat')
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

  async function uploadClip(file: File) {
    if (uploading) return
    if (!file.type.startsWith('video/')) {
      setError('That is not a video file.')
      return
    }
    if (file.size > MAX_CLIP_BYTES) {
      setError('Clips are capped at 60 MB. Trim it down first.')
      return
    }

    setError('')
    setStudioDoc(null)
    setUploading({ name: file.name, pct: 3 })

    try {
      const facts = await probeVideo(file)
      const start = await fetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, mime: file.type, size: file.size, ...facts }),
      })
      const created = (await start.json()) as { ok: boolean; id?: string; error?: string }
      if (!created.ok || !created.id) throw new Error(created.error ?? 'The studio could not take that file.')
      const id = created.id

      const total = Math.max(1, Math.ceil(file.size / CHUNK_BYTES))
      for (let index = 0; index < total; index += 1) {
        const slice = file.slice(index * CHUNK_BYTES, Math.min(file.size, (index + 1) * CHUNK_BYTES))
        const response = await fetch(`/api/media/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ index, data: toBase64(await slice.arrayBuffer()), last: index === total - 1 }),
        })
        const chunk = (await response.json()) as { ok: boolean; error?: string }
        if (!chunk.ok) throw new Error(chunk.error ?? 'A part of that clip did not land.')
        setUploading({ name: file.name, pct: Math.round(((index + 1) / total) * 100) })
      }

      setClips((prev) => [
        {
          id,
          name: file.name,
          mime: file.type,
          size: file.size,
          seconds: facts.seconds,
          width: facts.width,
          height: facts.height,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
    } catch (error) {
      setError(error instanceof Error ? error.message : 'That clip did not upload.')
    } finally {
      setUploading(null)
    }
  }

  async function removeClip(clip: MediaData) {
    if (busy) return
    setBusy(`clip-${clip.id}`)
    setError('')
    const response = await fetch(`/api/media/${clip.id}`, { method: 'DELETE' })
    setBusy(null)
    if (!response.ok) {
      setError('That clip could not be removed.')
      return
    }
    setClips((prev) => prev.filter((item) => item.id !== clip.id))
    setStudioDoc((current) => (current ? current : current))
  }

  async function briefClip(clip: MediaData) {
    const editor = agents.find((agent) => agent.role === 'video')
    if (!editor) {
      setError('Hire the Video Editor first — the studio needs a pair of hands.')
      return
    }
    if (busy) return

    setBusy(`brief-${clip.id}`)
    setError('')
    setPanel('studio')
    setStudioDoc(null)

    const result = await call({ type: 'video-brief', agentId: editor.id, mediaId: clip.id })
    setBusy(null)

    if (!result.ok) {
      setError(result.error ?? 'The editor could not pick that up.')
      return
    }

    const doc = result.doc as DocData | undefined
    if (doc) {
      setDocuments((prev) => [doc, ...prev.filter((item) => item.id !== doc.id)])
      setStudioDoc(doc)
    }
  }

  async function checkConnection() {
    if (checking) return
    setChecking(true)
    setCheck(null)
    setSdkCheck(null)
    setToolsCheck(null)
    setError('')
    try {
      const response = await fetch('/api/ai-check', { cache: 'no-store' })
      const data = (await response.json()) as {
        ok: boolean
        check?: AiCheck
        sdk?: { ok: boolean; ms: number | null; sample: string | null; tried: AiCheck['tried'] }
        tools?: { ok: boolean; called: boolean; ms: number | null; tried: AiCheck['tried'] }
        error?: string
      }
      if (!data.ok || !data.check) throw new Error(data.error ?? 'That check did not run.')
      setCheck(data.check)
      setSdkCheck(data.sdk ?? null)
      setToolsCheck(data.tools ?? null)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'That check did not run.')
    } finally {
      setChecking(false)
    }
  }

  async function copyReply(id: string, body: string) {
    try {
      await navigator.clipboard.writeText(body)
      setCopied(id)
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 1600)
    } catch {
      setError('This browser would not let the reply be copied.')
    }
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
    panel === 'studio'
      ? 'The studio'
      : panel === 'team'
        ? `${agents.length} on the floor`
        : 'Customise the office'

  const eyebrow =
    panel === 'studio' ? 'Clips & cuts' : panel === 'team' ? 'The roster' : 'Office settings'

  const editor = agents.find((agent) => agent.role === 'video') ?? null

  return (
    <div
      className={panel ? 'hq hq--panel' : 'hq'}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        setPanel(null)
        setProfileId(null)
      }}
    >
      {view === 'office' && (
      <div
        className="hq__room"
        onClick={() => {
          setPanel(null)
          setProfileId(null)
        }}
      >
        <PixelOffice agents={agents} decor={decor} delegate={delegate} />

        <button
          className="hq__studio-door"
          onClick={(event) => {
            event.stopPropagation()
            setPanel('studio')
            setProfileId(null)
          }}
          aria-label={`Open the studio, ${clips.length} clips`}
        >
          <span>Studio</span>
          <small>{clips.length === 0 ? 'no clips yet' : `${clips.length} clip${clips.length === 1 ? '' : 's'}`}</small>
        </button>

        <div className="hq__spots">
          {SPOTS.map((spot, index) => {
            const agent = index === 0 ? cmo : specialists[index - 1]
            const position = { left: `${spot.left}%`, top: `${spot.top + 13.2}%` }

            if (!agent) {
              return (
                <Fragment key={spot.key}>
                  <button
                    className="hq__spot hq__spot--ghost"
                    style={position}
                    onClick={(event) => {
                      event.stopPropagation()
                      togglePanel('team')
                    }}
                    aria-label="Open a desk"
                  >
                    <span className="hq__plate" aria-hidden="true">
                      +
                    </span>
                  </button>
                </Fragment>
              )
            }

            const active = profileId === agent.id
            return (
              <Fragment key={spot.key}>
                <button
                  className={[
                    'hq__spot',
                    active ? 'hq__spot--on' : '',
                    agent.paused ? 'hq__spot--wait' : '',
                  ].join(' ')}
                  style={position}
                  onClick={(event) => {
                    event.stopPropagation()
                    openAgent(agent)
                  }}
                  aria-label={index === 0 ? `Talk to ${agent.name}` : `What ${agent.name} is doing`}
                >
                  <span className={index === 0 ? 'hq__plate hq__plate--cmo' : 'hq__plate'}>
                    {index === 0 && <span className="hq__crown" aria-hidden="true" />}
                    {agent.name}
                  </span>
                </button>
                <button
                  className="hq__hit"
                  style={{ left: `${spot.left}%`, top: `${spot.top + 0.5}%` }}
                  onClick={(event) => {
                    event.stopPropagation()
                    openAgent(agent)
                  }}
                  aria-hidden="true"
                  tabIndex={-1}
                />
              </Fragment>
            )
          })}
        </div>

      </div>
      )}

      {view === 'chat' && (
        <section
          className={sideOpen ? 'hq__chatview hq__chatview--side' : 'hq__chatview'}
          aria-label={`Chat with ${cmo?.name ?? 'your CMO'}`}
        >
          {cmo ? (
            <>
              <aside className={sideOpen ? 'hq__chat-side hq__chat-side--open' : 'hq__chat-side'}>
                <div className="hq__chat-brand">
                  <span className="hq__chat-mark" aria-hidden="true">P</span>
                  <div>
                    <b>Polema</b>
                    <small>{data.me.company}</small>
                  </div>
                  <button className="hq__chat-close" onClick={() => setSideOpen(false)} aria-label="Close menu">
                    ×
                  </button>
                </div>

                <button className="hq__newchat" onClick={() => void newChat()} disabled={Boolean(busy)}>
                  <span aria-hidden="true">+</span> New chat
                </button>

                <div className="hq__chat-mini">
                  <div className="hq__chat-mini-head">
                    <span>
                      <i className="hq__live-dot" aria-hidden="true" /> The office
                    </span>
                    <button onClick={() => showView('office')}>Expand</button>
                  </div>
                  <button
                    className="hq__chat-mini-canvas"
                    onClick={() => showView('office')}
                    aria-label="Open the Pixel Office"
                  >
                    <PixelOffice agents={agents} decor={decor} delegate={delegate} />
                  </button>
                  <p>
                    {agents.length} on the floor · {clips.length} clip{clips.length === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="hq__chat-group">
                  <p className="hq__label">Previous chats</p>
                  {cmoConversations.length === 0 && <p className="hq__muted">No chats yet.</p>}
                  {cmoConversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      className={
                        conversation.id === activeConversationId
                          ? 'hq__chat-thread hq__chat-thread--on'
                          : 'hq__chat-thread'
                      }
                      onClick={() => openConversation(conversation)}
                    >
                      <span>{conversation.title}</span>
                      <small>{timeAgo(conversation.updatedAt)}</small>
                    </button>
                  ))}
                </div>

                <div className="hq__chat-group hq__chat-library">
                  <div className="hq__chat-group-head">
                    <p className="hq__label">Media library</p>
                    <button className="hq__chat-link" onClick={() => chatUploadRef.current?.click()}>
                      Upload
                    </button>
                  </div>
                  <input
                    ref={chatUploadRef}
                    type="file"
                    accept="video/*"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.currentTarget.value = ''
                      if (file) void uploadClip(file)
                    }}
                  />
                  {clips.length === 0 && <p className="hq__muted">Uploaded clips land here.</p>}
                  {clips.map((clip) => (
                    <button key={clip.id} className="hq__media-item" onClick={() => setClipPreview(clip)}>
                      <video src={`/api/media/${clip.id}`} muted preload="metadata" playsInline />
                      <span>
                        <b>{clip.name}</b>
                        <small>
                          {formatSeconds(clip.seconds)} · {formatBytes(clip.size)}
                        </small>
                      </span>
                    </button>
                  ))}
                  <button className="hq__chat-link hq__chat-studio-link" onClick={() => setPanel('studio')}>
                    Open the studio
                  </button>
                </div>

                <div className="hq__chat-side-foot">
                  <span>{data.me.email}</span>
                  <button onClick={() => setPanel('settings')}>Settings</button>
                </div>
              </aside>

              {sideOpen && (
                <button
                  className="hq__chat-scrim"
                  onClick={() => setSideOpen(false)}
                  aria-label="Close menu"
                />
              )}

              <div className="hq__chat-main">
                <header className="hq__chatview-head">
                  <button className="hq__chat-menu" onClick={() => setSideOpen(true)} aria-label="Open chats">
                    ☰
                  </button>
                  <AgentSprite roleSlug="cmo" name={cmo.name} size={2} />
                  <div className="hq__chatview-id">
                    <p className="hq__eyebrow">Your CMO · {data.me.company}</p>
                    <h1 className="hq__chatview-title">{cmo.name}</h1>
                  </div>
                  <span className="hq__state">
                    <Dot agent={cmo} />
                    {statusText(cmo)}
                  </span>
                  <button
                    className="hq__mini hq__mini--ghost hq__chatview-back"
                    onClick={() => showView('office')}
                  >
                    Back to the floor
                  </button>
                </header>

                <div className="hq__chatview-thread" ref={threadRef}>
                  <div className="hq__chatview-col hq__chat-col">
                    {cmoMessages.length === 0 && (
                      <div className="hq__chat-empty">
                        <span className="hq__chat-empty-mark" aria-hidden="true">
                          ✦
                        </span>
                        <h2>What are we launching?</h2>
                        <p>
                          Your CMO has the whole office behind it. Ask for a plan, a brief, a campaign — or hand over a
                          clip from the media library.
                        </p>
                        {!company?.complete && (
                          <button className="btn btn--sm" onClick={() => setBrief('first')}>
                            Add your company brief
                          </button>
                        )}
                      </div>
                    )}
                    {cmoMessages.slice(-60).map((message) =>
                      message.author === 'you' ? (
                        <div key={message.id} className="hq__msg hq__msg--you">
                          <span className="hq__who">You</span>
                          <p>{message.body}</p>
                        </div>
                      ) : (
                        <div key={message.id} className="hq__turn">
                          <div className="hq__msg hq__msg--cmo">
                            <div className="hq__msg-head">
                              <span className="hq__who">{cmo.name}</span>
                              <button className="hq__copy" onClick={() => void copyReply(message.id, message.body)}>
                                {copied === message.id ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                            <Rich text={message.body} />
                          </div>
                          {meta[message.id] && <Trace meta={meta[message.id]} name={cmo.name} />}
                        </div>
                      ),
                    )}

                    {busy === 'chat' && (
                      <div className="hq__turn">
                        <div className="hq__msg hq__msg--cmo hq__msg--live">
                          <span className="hq__who">{cmo.name}</span>
                          <Thinking
                            label="Working on it"
                            steps={
                              workMode === 'research'
                                ? [
                                    'Reading your brief',
                                    'Searching the web',
                                    'Reading the pages',
                                    'Writing the reply',
                                  ]
                                : [
                                    'Reading your brief',
                                    'Searching the office',
                                    'Thinking through it',
                                    'Writing the reply',
                                  ]
                            }
                          />
                          <p className="hq__live-note">
                            {elapsed >= 45 ? 'Still going — a backup model is on it' : 'Working'}
                            {elapsed > 0 ? ` · ${elapsed}s` : '…'}
                          </p>
                        </div>
                      </div>
                    )}

                    {document && (
                      <article className="hq__paper hq__paper--chat">
                        <div className="hq__paper-head">
                          <b>{document.title}</b>
                          <button className="hq__close" onClick={() => setPreview(null)} aria-label="Close deliverable">
                            ×
                          </button>
                        </div>
                        <div className="hq__paper-body">
                          <Rich text={document.body} />
                        </div>
                      </article>
                    )}
                  </div>
                </div>

                <footer className="hq__chatview-foot">
                  <div className="hq__chatview-col hq__chat-col">
                    <div className="hq__chat-tools">
                      {(ROLE_MAP.cmo?.playbooks ?? []).map((playbook) => (
                        <button
                          key={playbook.id}
                          className="hq__chip"
                          onClick={() => runPlaybook(cmo.id, playbook.id)}
                          disabled={busy === `playbook-${playbook.id}`}
                        >
                          {busy === `playbook-${playbook.id}` ? 'Writing…' : playbook.title}
                        </button>
                      ))}
                    </div>
                    <form className="hq__compose hq__chat-compose" onSubmit={onSubmit}>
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
                    <p className="hq__chat-foot-note">
                      Chats, uploads and deliverables stay with your office.
                    </p>
                  </div>
                </footer>
              </div>

              {clipPreview && (
                <div className="hq__clipmodal" role="dialog" aria-label={clipPreview.name} onClick={() => setClipPreview(null)}>
                  <div className="hq__clipmodal-inner" onClick={(event) => event.stopPropagation()}>
                    <div className="hq__clipmodal-head">
                      <b>{clipPreview.name}</b>
                      <button className="hq__close" onClick={() => setClipPreview(null)} aria-label="Close clip">
                        ×
                      </button>
                    </div>
                    <video src={`/api/media/${clipPreview.id}`} controls autoPlay playsInline />
                    <small>
                      {formatSeconds(clipPreview.seconds)} · {aspectLabel(clipPreview.width, clipPreview.height)} ·{' '}
                      {formatBytes(clipPreview.size)}
                    </small>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="hq__muted">No CMO on the floor yet.</p>
          )}
        </section>
      )}

      <header className="hq__bar">
        <div className="hq__views" role="group" aria-label="Switch view">
          <button
            className={view === 'office' ? 'hq__view hq__view--on' : 'hq__view'}
            onClick={() => showView('office')}
            aria-pressed={view === 'office'}
          >
            Office
          </button>
          <button
            className={view === 'chat' ? 'hq__view hq__view--on' : 'hq__view'}
            onClick={() => showView('chat')}
            aria-pressed={view === 'chat'}
          >
            Chat <span>{cmo ? cmo.name : ''}</span>
          </button>
        </div>
        <div className="hq__bar-actions">
          <button
            className={panel === 'team' ? 'hq__pill hq__pill--on' : 'hq__pill'}
            onClick={() => togglePanel('team')}
          >
            Team <span>{agents.length}</span>
          </button>
          <button
            className={panel === 'studio' ? 'hq__pill hq__pill--on' : 'hq__pill'}
            onClick={() => togglePanel('studio')}
          >
            Studio <span>{clips.length}</span>
          </button>
          <button
            className={panel === 'settings' ? 'hq__pill hq__pill--on' : 'hq__pill'}
            onClick={() => togglePanel('settings')}
          >
            Settings
          </button>
        </div>
      </header>

      {error && (
        <p className="hq__error" role="alert">
          {error}
        </p>
      )}

      {panel && (
        <aside className="hq__panel" aria-label={eyebrow}>
          <div className="hq__panel-head">
            <div>
              <p className="hq__eyebrow">{eyebrow}</p>
              <h2 className="hq__panel-title">{title}</h2>
            </div>
            <button className="hq__close" onClick={() => setPanel(null)} aria-label="Close panel">
              ×
            </button>
          </div>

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
                        {!agent.approved && (
                          <button
                            className="hq__mini hq__mini--ghost"
                            onClick={() => setFlag('approve', agent, true)}
                            disabled={busy === `approve-${agent.id}`}
                          >
                            Approve
                          </button>
                        )}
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
                <p className="hq__muted">Every desk is taken. The studio is always open.</p>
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

              <p className="hq__label">Account</p>
              <p className="hq__muted">{data.me.email}</p>
              <button className="hq__mini hq__mini--ghost" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}

          {panel === 'studio' && (
            <div className="hq__panel-body hq__studio">
              <div className="hq__channel">
                <AgentSprite roleSlug="video" name={editor?.name ?? 'Video Editor'} size={2} />
                <div className="hq__card-text">
                  <b>{editor ? editor.name : 'No Video Editor yet'}</b>
                  <small>
                    {editor
                      ? 'Works from the studio · edit plans, cutdowns and delivery specs'
                      : 'Hire the desk and it will cut from the studio'}
                  </small>
                </div>
                {editor ? (
                  <span className="hq__state">
                    <Dot agent={editor} />
                    {statusText(editor)}
                  </span>
                ) : (
                  <button className="hq__mini" onClick={() => hire('video')} disabled={busy === 'hire-video'}>
                    {busy === 'hire-video' ? 'Hiring…' : 'Hire'}
                  </button>
                )}
              </div>

              <label
                className={dropping ? 'studio__drop studio__drop--over' : 'studio__drop'}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDropping(true)
                }}
                onDragLeave={() => setDropping(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDropping(false)
                  const file = event.dataTransfer.files?.[0]
                  if (file) void uploadClip(file)
                }}
              >
                <input
                  type="file"
                  accept="video/*"
                  className="studio__file"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.currentTarget.value = ''
                    if (file) void uploadClip(file)
                  }}
                />
                <span className="studio__drop-title">
                  {uploading ? `Uploading ${uploading.name}` : 'Drop a clip, or choose one'}
                </span>
                <span className="studio__drop-note">MP4, WebM or MOV · up to 60 MB · stored with your office</span>
                {uploading && (
                  <span className="studio__bar" aria-hidden="true">
                    <i style={{ width: `${uploading.pct}%` }} />
                  </span>
                )}
              </label>

              {uploading && (
                <p className="studio__progress">
                  {uploading.pct}% sent. You can keep this panel open while it finishes.
                </p>
              )}

              {clips.length === 0 && !uploading && (
                <p className="hq__muted">
                  No clips yet. A rough first cut is fine — the plan is where the work starts.
                </p>
              )}

              {clips.map((clip) => (
                <article className="studio__clip" key={clip.id}>
                  <video className="studio__player" src={`/api/media/${clip.id}`} controls preload="metadata" playsInline />
                  <div className="studio__clip-head">
                    <b>{clip.name}</b>
                    <small>
                      {formatSeconds(clip.seconds)} · {aspectLabel(clip.width, clip.height)} · {formatBytes(clip.size)}
                    </small>
                  </div>
                  <div className="studio__clip-actions">
                    <button
                      className="hq__mini"
                      onClick={() => void briefClip(clip)}
                      disabled={Boolean(busy)}
                    >
                      {busy === `brief-${clip.id}` ? 'Cutting…' : 'Brief the editor'}
                    </button>
                    <button
                      className="hq__mini hq__mini--ghost"
                      onClick={() => void removeClip(clip)}
                      disabled={Boolean(busy)}
                    >
                      {busy === `clip-${clip.id}` ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                  {busy === `brief-${clip.id}` && (
                    <Thinking
                      label={`${editor?.name ?? 'The editor'} is on it`}
                      steps={['reading the clip', 'choosing the hook', 'timing the cuts', 'writing the export list']}
                    />
                  )}
                </article>
              ))}

              {studioDoc && (
                <article className="hq__paper hq__paper--chat">
                  <div className="hq__paper-head">
                    <b>{studioDoc.title}</b>
                    <button className="hq__close" onClick={() => setStudioDoc(null)} aria-label="Close edit plan">
                      ×
                    </button>
                  </div>
                  <div className="hq__paper-body">
                    <Rich text={studioDoc.body} />
                  </div>
                </article>
              )}
            </div>
          )}

          {panel === 'settings' && (
            <div className="hq__panel-body">
              <p className="hq__muted">People, furniture and music. The floor plan stays put.</p>

              <p className="hq__label">Company brief</p>
              <div className="hq__channel hq__channel--stack">
                <div className="hq__channel-row">
                  <div className="hq__card-text">
                    <b>{company?.complete ? 'Your CMO knows the company' : 'Not written yet'}</b>
                    <small>
                      {company?.sells
                        ? company.sells
                        : 'Four short screens: what you sell, who buys it, the quarter goal and your numbers.'}
                    </small>
                  </div>
                  <button className="hq__mini" onClick={() => setBrief('edit')}>
                    Edit
                  </button>
                </div>
              </div>

              <p className="hq__label">AI connection</p>
              <div className="hq__channel hq__channel--stack">
                <div className="hq__channel-row">
                  <div className="hq__card-text">
                    <b>{check ? (check.ok ? 'Live' : 'Not answering') : 'OpenRouter'}</b>
                    <small>
                      {check
                        ? check.ok
                          ? `${check.provider} · ${check.model} · ${check.ms} ms · “${check.sample}”`
                          : check.error
                        : 'Sends one real request and reports exactly what came back.'}
                    </small>
                  </div>
                  <button className="hq__mini" onClick={() => void checkConnection()} disabled={checking}>
                    {checking ? 'Checking…' : 'Test'}
                  </button>
                </div>
                {check && (
                  <p className="hq__muted">
                    Agents runtime:{' '}
                    {sdkCheck
                      ? sdkCheck.ok
                        ? `answering in ${sdkCheck.ms} ms (“${sdkCheck.sample}”)`
                        : sdkCheck.tried.map((item) => `${item.provider}: ${item.message}`).join(' · ')
                      : 'not checked'}
                  </p>
                )}
                {check && (
                  <p className="hq__muted">
                    Delegation tool:{' '}
                    {toolsCheck
                      ? toolsCheck.called
                        ? `calling through in ${toolsCheck.ms} ms`
                        : 'the model answered without calling it'
                      : 'not checked'}
                  </p>
                )}
                {check && check.tried.length > 0 && (
                  <p className="hq__muted">
                    {check.tried.map((item) => `${item.provider}: ${item.message}`).join(' · ')}
                  </p>
                )}
              </div>

              <p className="hq__label">Agent tools</p>
              <div className="hq__channel hq__channel--stack">
                <div className="hq__channel-row">
                  <div className="hq__card-text">
                    <b>Web search</b>
                    <small>
                      {data.tools.search
                        ? `${data.tools.searchProvider} key is live`
                        : 'Off · add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY or SERPER_API_KEY'}
                    </small>
                  </div>
                  <span className={data.tools.search ? 'hq__tool hq__tool--on' : 'hq__tool'}>
                    {data.tools.search ? 'On' : 'Off'}
                  </span>
                </div>
                <div className="hq__channel-row">
                  <div className="hq__card-text">
                    <b>Page fetch</b>
                    <small>Reads a public page as text. No key needed.</small>
                  </div>
                  <span className="hq__tool hq__tool--on">On</span>
                </div>
                <div className="hq__channel-row">
                  <div className="hq__card-text">
                    <b>Headless browser</b>
                    <small>
                      {data.tools.browser
                        ? 'Connected · click, type and read JS-heavy pages'
                        : 'Off · set BROWSER_WS_ENDPOINT to a CDP WebSocket'}
                    </small>
                  </div>
                  <span className={data.tools.browser ? 'hq__tool hq__tool--on' : 'hq__tool'}>
                    {data.tools.browser ? 'On' : 'Off'}
                  </span>
                </div>
                <p className="hq__muted">
                  Agents call these when a brief needs a real page. The nanobot can use the same
                  tools at <code>/api/mcp</code> with a bearer token.
                </p>
              </div>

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
                        className={on ? 'hq__mini hq__mini--ghost' : 'hq__mini'}
                        onClick={() => void toggleDecor(set.id)}
                        disabled={busy === `decor-${set.id}`}
                      >
                        {on ? 'Remove' : 'Add'}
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

      {brief && (
        <Onboarding
          mode={brief}
          initial={company}
          company={data.me.company}
          onClose={() => setBrief(null)}
          onSaved={(next) => {
            setCompany(next)
            setBrief(null)
          }}
        />
      )}

      {view === 'office' && profile && (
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
              <details className="hq__profile-doc">
                <summary>
                  Latest deliverable: <b>{profileDoc.title}</b>
                </summary>
                <div className="hq__profile-paper">
                  <Rich text={profileDoc.body} />
                </div>
              </details>
            )}
            {profileMessages.length > 0 ? (
              <Rich text={profileMessages[profileMessages.length - 1].body} />
            ) : (
              <p className="hq__muted">No brief yet. Ask your CMO for work.</p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
