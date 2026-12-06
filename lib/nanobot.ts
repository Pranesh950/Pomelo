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
const REPLY_TIMEOUT_MS = 55_000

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
}

export function nanobotEnabled(): boolean {
  return Boolean(process.env.NANOBOT_URL?.trim() && process.env.NANOBOT_WEB_TOKEN?.trim())
}

function gatewayUrl(): string {
  return (process.env.NANOBOT_URL ?? '').trim().replace(/\/+$/, '')
}

/**
 * One complete CMO turn. Returns null when the gateway is not configured, is
 * unreachable, rejects the token, or ends without any text.
 */
export async function nanobotChat(input: {
  chatId: string
  message: string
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
      resolve(value)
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
        const content = history
          ? `Polema conversation so far:\n${history}\n\nNew message from the user:\n${input.message}`
          : input.message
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
        text += data.text
        return
      }

      if (data.event === 'message' && typeof data.text === 'string') {
        if (!text) text = data.text
        return
      }

      if (data.event === 'stream_end') {
        if (settleTimer) clearTimeout(settleTimer)
        settleTimer = setTimeout(() => {
          const trimmed = text.trim()
          if (trimmed) finish({ text: trimmed, ms: Date.now() - started })
        }, 300)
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
