/**
 * Server-side bridge to the self-hosted nanobot gateway.
 *
 * The browser never sees the gateway token: this module fetches a short-lived
 * WebSocket token with the long-lived secret, sends one turn, and returns the
 * answer. Polema keeps its own conversation rows so history survives even if
 * nanobot is restarted.
 */

const CHAT_ID_RE = /^[A-Za-z0-9_:-]{1,64}$/
const READY_TIMEOUT_MS = 15_000
const REPLY_TIMEOUT_MS = 75_000

type Bootstrap = {
  token?: string
  ws_url?: string
}

type WireEvent = {
  event?: string
  chat_id?: string
  text?: string
  detail?: string
  outcome?: string
  resuming?: boolean
  merge_next?: boolean
}

export type NanobotOffice = {
  company: string
  cmoName: string
  team: { name: string; title: string }[]
  recent: { author: string; body: string }[]
}

export function nanobotEnabled(): boolean {
  return Boolean(process.env.NANOBOT_URL?.trim() && process.env.NANOBOT_WEB_TOKEN?.trim())
}

function gatewayUrl(): string {
  return (process.env.NANOBOT_URL ?? '').trim().replace(/\/+$/, '')
}

/**
 * A short standing brief so the CMO answers like it knows this company. A new
 * nanobot chat starts with no memory of the office, so every turn carries the
 * company, the team, and (for a fresh thread) what happened elsewhere.
 */
function briefing(office: NanobotOffice): string {
  const team = office.team.filter((member) => member.name && member.title)
  const lines = [
    `You are ${office.cmoName}, the CMO of ${office.company}, working inside Polema, the company's marketing office.`,
    team.length
      ? `The office team is ${team.map((member) => `${member.name} (${member.title})`).join(', ')}.`
      : '',
    'Answer directly and concretely as a senior marketing lead who already knows this company; do not ask who they are or what the company does.',
    'You cannot hand work to those teammates from this chat and you have no tools that change the office. Never say you called, briefed, tasked or handed anything to a teammate, and never name a desk that is not in the team list. If specialist work is needed, name one of those teammates; otherwise give the user the next step yourself.',
    'Never narrate tool calls, session changes or internal plumbing. Reply with the finished work only.',
  ]
  if (office.recent.length) {
    lines.push(
      `Recent activity elsewhere in this office, for context only:\n${office.recent
        .map((entry) => `${entry.author === 'you' ? 'User' : 'CMO'}: ${entry.body.slice(0, 500)}`)
        .join('\n')}`,
    )
  }
  return lines.filter(Boolean).join('\n')
}

const HOUSEKEEPING = [
  /\bmcp_[a-z0-9_]+\b/i,
  // "Session renamed to …", "(Session title updated to …)", "Session titled …"
  /\bsession\b[^\n]{0,60}\b(renamed|title|titled|updated|set to)\b/i,
]

/** Strip tool/session chatter that nanobot streams into the answer text. */
function cleanReply(raw: string): string {
  const kept = raw
    .replace(/\r/g, '')
    .split('\n')
    .filter((line) => {
      const text = line.trim()
      if (!text) return true
      return !HOUSEKEEPING.some((pattern) => pattern.test(text))
    })
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * One complete CMO turn. Returns null when the gateway is not configured, is
 * unreachable, rejects the token, or ends without any text.
 */
export async function nanobotChat(input: {
  chatId: string
  message: string
  office: NanobotOffice
  history?: { author: string; body: string }[]
}): Promise<{ text: string; ms: number } | null> {
  if (!nanobotEnabled() || !CHAT_ID_RE.test(input.chatId)) return null

  const base = gatewayUrl()
  const secret = (process.env.NANOBOT_WEB_TOKEN ?? '').trim()
  const started = Date.now()

  let bootstrap: Bootstrap
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)
    try {
      const response = await fetch(`${base}/webui/bootstrap`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${secret}` },
        signal: controller.signal,
      })
      if (!response.ok) {
        console.error(`nanobot bootstrap failed: ${response.status}`)
        return null
      }
      bootstrap = (await response.json()) as Bootstrap
    } finally {
      clearTimeout(timer)
    }
  } catch (error) {
    console.error(`nanobot bootstrap failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    return null
  }

  const issuedToken = bootstrap.token
  const issuedUrl = bootstrap.ws_url
  if (!issuedToken || !issuedUrl) return null

  const Socket = globalThis.WebSocket
  if (typeof Socket !== 'function') {
    console.error('nanobot bridge needs a Node runtime with a WebSocket client')
    return null
  }

  return new Promise((resolve) => {
    let socket: WebSocket
    try {
      const url = new URL(issuedUrl)
      url.searchParams.set('token', issuedToken)
      url.searchParams.set('client_id', `polema_${input.chatId}`.slice(0, 128))
      socket = new Socket(url.toString())
    } catch (error) {
      console.error(`nanobot socket failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      resolve(null)
      return
    }

    let text = ''
    let settled = false
    let sent = false
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    let readyTimer: ReturnType<typeof setTimeout> | undefined

    const finish = (value: { text: string; ms: number } | null) => {
      if (settled) return
      settled = true
      clearTimeout(deadline)
      if (readyTimer) clearTimeout(readyTimer)
      if (settleTimer) clearTimeout(settleTimer)
      try {
        socket.close()
      } catch {
        // The socket is already gone.
      }
      const cleaned = value ? cleanReply(value.text) : ''
      resolve(cleaned ? { text: cleaned, ms: value!.ms } : null)
    }

    const deadline = setTimeout(() => {
      const trimmed = text.trim()
      finish(trimmed ? { text: trimmed, ms: Date.now() - started } : null)
    }, REPLY_TIMEOUT_MS)

    socket.addEventListener('open', () => {
      // The gateway sends `ready`; that is the point where a turn can start.
    })

    socket.addEventListener('message', (event) => {
      let data: WireEvent
      try {
        data = JSON.parse(String(event.data)) as WireEvent
      } catch {
        return
      }
      if (data.chat_id && data.chat_id !== input.chatId && data.event !== 'ready') return

      if (data.event === 'ready' && !sent) {
        sent = true
        const history = (input.history ?? [])
          .slice(-10)
          .map((entry) => `${entry.author === 'you' ? 'User' : 'CMO'}: ${entry.body.slice(0, 800)}`)
          .join('\n\n')
        const content = [
          briefing(input.office),
          history ? `Polema conversation so far:\n${history}` : '',
          `New message from the user:\n${input.message}`,
        ]
          .filter(Boolean)
          .join('\n\n')
        socket.send(
          JSON.stringify({
            type: 'message',
            chat_id: input.chatId,
            content,
            webui: true,
          }),
        )
        return
      }

      if (data.event === 'delta' && typeof data.text === 'string') {
        // A late chunk means the segment is still going; keep waiting.
        if (settleTimer) {
          clearTimeout(settleTimer)
          settleTimer = undefined
        }
        text += data.text
        return
      }

      if (data.event === 'message' && typeof data.text === 'string') {
        if (settleTimer) {
          clearTimeout(settleTimer)
          settleTimer = undefined
        }
        if (!text) text = data.text
        return
      }

      if (data.event === 'stream_end') {
        // Tools and follow-up model segments can close one stream and continue
        // the turn, so a resuming segment must not settle the reply.
        if (data.resuming || data.merge_next) return
        if (settleTimer) clearTimeout(settleTimer)
        settleTimer = setTimeout(() => {
          const trimmed = text.trim()
          if (trimmed) finish({ text: trimmed, ms: Date.now() - started })
        }, 800)
        return
      }

      if (data.event === 'turn_end') {
        const trimmed = text.trim()
        finish(trimmed ? { text: trimmed, ms: Date.now() - started } : null)
        return
      }

      if (data.event === 'error') {
        console.error(`nanobot turn failed: ${data.detail ?? 'unknown error'}`)
        finish(null)
      }
    })

    socket.addEventListener('error', () => {
      console.error('nanobot socket error')
      finish(null)
    })

    socket.addEventListener('close', () => {
      if (!settled && text.trim()) {
        finish({ text: text.trim(), ms: Date.now() - started })
        return
      }
      finish(null)
    })

    // If the gateway never sends `ready`, fail instead of holding the request.
    readyTimer = setTimeout(() => {
      if (!sent) finish(null)
    }, READY_TIMEOUT_MS)
  })
}
