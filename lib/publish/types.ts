/**
 * Publishing: a draft leaves the product only through one of these channels.
 * Every channel ships "not connected" until its account and keys exist.
 */

export type PublishChannel = 'substack' | 'linkedin' | 'x' | 'email'
export type PublishStatus = 'not_queued' | 'queued' | 'sending' | 'sent' | 'failed'

export type ChannelMeta = {
  channel: PublishChannel
  label: string
  /** The exact credential or account the channel needs. Plain words. */
  needs: string
}

export type ConnectionState = ChannelMeta & { connected: boolean }

/** The text a channel sends. It is taken from the row at claim time. */
export type DraftToSend = {
  title: string
  body: string
  destination: string
}

export type Connector = ChannelMeta & {
  connected(): boolean
  send(draft: DraftToSend): Promise<void>
}

/** The publish fields of one draft, as the queue sees them. */
export type PublishRow = {
  id: string
  userId: string
  channel: string
  title: string
  body: string
  /** The draft state: the queue refuses anything that is not `approved`. */
  status: 'draft' | 'approved' | 'archived'
  publishStatus: PublishStatus
  publishError: string | null
  publishedAt: string | null
  sentCopy: string | null
  destination: string | null
  attempts: number
  nextAttemptAt: string | null
}

export type PublishStore = {
  /** Rows that are queued and due now. A click and a cron can see the same row. */
  due(now: Date, limit: number): Promise<PublishRow[]>
  get(userId: string, id: string): Promise<PublishRow | null>
  /**
   * Queue one approved draft. The approval check is in the UPDATE itself, so a
   * draft that was reopened between the page load and the click cannot queue.
   * Null means the draft is not approved, not this owner's, or already done.
   */
  queue(input: { id: string; userId: string; destination: string; at: Date }): Promise<PublishRow | null>
  /**
   * Claim one due row with a conditional UPDATE. This sets `sending`, copies the
   * body into `sent_copy`, and counts the attempt. Null means someone else has it.
   */
  claim(id: string, at: Date): Promise<PublishRow | null>
  markSent(id: string, at: Date): Promise<void>
  markFailed(id: string, error: string, at: Date, retryAt: Date | null): Promise<void>
}

export const PUBLISH_STATUSES: PublishStatus[] = ['not_queued', 'queued', 'sending', 'sent', 'failed']

/**
 * A draft has a writing channel (`substack_note`, `substack_post`) and a
 * publishing channel (`substack`). This maps the first to the second.
 */
export function publishChannelFor(channel: string): PublishChannel | null {
  const text = String(channel ?? '').trim().toLowerCase()
  if (text === 'substack_note' || text === 'substack_post' || text === 'substack') return 'substack'
  if (text === 'linkedin' || text === 'x' || text === 'email') return text
  return null
}

export function publishChannelLabel(channel: string): string {
  const key = publishChannelFor(channel)
  const match = key ? PUBLISH_CHANNELS.find((item) => item.channel === key) : undefined
  return match ? match.label : 'Other'
}

export const PUBLISH_CHANNELS: ChannelMeta[] = [
  {
    channel: 'substack',
    label: 'Substack',
    needs: 'a Substack publication URL and an API key with post permission',
  },
  {
    channel: 'linkedin',
    label: 'LinkedIn',
    needs: 'a LinkedIn account and an app with the w_member_social scope',
  },
  {
    channel: 'x',
    label: 'X',
    needs: 'an X account and an app with read and write permission',
  },
  {
    channel: 'email',
    label: 'Email',
    needs: 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM',
  },
]

