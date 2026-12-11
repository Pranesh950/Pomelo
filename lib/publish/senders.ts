import nodemailer from 'nodemailer'
import {
  PUBLISH_CHANNELS,
  type ChannelMeta,
  type Connector,
  type ConnectionState,
  type DraftToSend,
  publishChannelFor,
} from './types.ts'

/**
 * The connectors. Three of them are honest stubs: they answer "not connected"
 * and never pretend to post. Email is real, but only when SMTP is configured.
 */

function stub(meta: ChannelMeta): Connector {
  return {
    ...meta,
    connected: () => false,
    async send() {
      throw new Error(`${meta.label} is not connected`)
    },
  }
}

function smtpConfig(): { from: string; port: number; host: string; user: string; pass: string } | null {
  const host = process.env.SMTP_HOST?.trim() ?? ''
  const port = Number(process.env.SMTP_PORT?.trim() ?? '')
  const user = process.env.SMTP_USER?.trim() ?? ''
  const pass = process.env.SMTP_PASS?.trim() ?? ''
  const from = process.env.SMTP_FROM?.trim() ?? ''
  if (!host || !user || !pass || !from || !Number.isInteger(port) || port <= 0) return null
  return { from, host, port, user, pass }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Recipients are the email destination: commas, semicolons or new lines. */
export function parseRecipients(destination: string): string[] {
  return String(destination ?? '')
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

const email: Connector = {
  channel: 'email',
  label: 'Email',
  needs: 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM as environment variables',
  connected: () => smtpConfig() !== null,
  async send(draft: DraftToSend) {
    const config = smtpConfig()
    if (!config) throw new Error('email is not configured')
    const to = parseRecipients(draft.destination)
    if (!to.length) throw new Error('email has no recipients')
    if (to.some((address) => !EMAIL_RE.test(address))) throw new Error('one recipient address is not valid')

    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
    })
    await transport.sendMail({ from: config.from, to: to.join(', '), subject: draft.title, text: draft.body })
  },
}

const other: Connector = {
  channel: 'x',
  label: 'Other',
  needs: 'a channel that can publish',
  connected: () => false,
  async send() {
    throw new Error('This draft has no channel that can publish')
  },
}

const SENDERS: Record<string, Connector> = {
  substack: stub({ channel: 'substack', label: 'Substack', needs: '' }),
  linkedin: stub({ channel: 'linkedin', label: 'LinkedIn', needs: '' }),
  x: stub({ channel: 'x', label: 'X', needs: '' }),
  email,
}

// Fill each stub's `needs` from the one channel list, so the panel and the
// connectors cannot drift apart.
for (const meta of PUBLISH_CHANNELS) {
  const connector = SENDERS[meta.channel]
  if (connector) connector.needs = meta.needs
}

export function senderFor(channel: string): Connector {
  const key = publishChannelFor(channel)
  return (key ? SENDERS[key] : undefined) ?? other
}

export function connectionStates(): ConnectionState[] {
  return PUBLISH_CHANNELS.map((meta) => ({ ...meta, connected: senderFor(meta.channel).connected() }))
}
