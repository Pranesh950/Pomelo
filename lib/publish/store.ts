import type { Sql } from '../db'
import { sendQueued } from './queue'
import { senderFor } from './senders'
import { PUBLISH_STATUSES, type PublishRow, type PublishStatus, type PublishStore } from './types'

type Row = Record<string, any>

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString()
}

function publishStatus(value: unknown): PublishStatus {
  const text = String(value ?? '')
  return (PUBLISH_STATUSES as string[]).includes(text) ? (text as PublishStatus) : 'not_queued'
}

function rowFromRow(row: Row): PublishRow {
  const status = String(row.status ?? '')
  return {
    id: String(row.id),
    userId: String(row.user_id),
    channel: String(row.channel ?? 'other'),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    status: status === 'approved' || status === 'archived' ? (status as 'approved' | 'archived') : 'draft',
    publishStatus: publishStatus(row.publish_status),
    publishError: row.publish_error ? String(row.publish_error) : null,
    publishedAt: row.published_at ? iso(row.published_at) : null,
    sentCopy: row.sent_copy === null || row.sent_copy === undefined ? null : String(row.sent_copy),
    destination: row.destination === null || row.destination === undefined ? null : String(row.destination),
    attempts: Number(row.publish_attempts ?? 0),
    nextAttemptAt: row.next_attempt_at ? iso(row.next_attempt_at) : null,
  }
}

export function publishStore(sql: Sql): PublishStore {
  return {
    async due(now, limit) {
      const rows = await sql`
        select id, user_id, channel, title, body, status, publish_status, publish_error,
               published_at, sent_copy, destination, publish_attempts, next_attempt_at
        from drafts
        where publish_status = 'queued' and status = 'approved'
          and (next_attempt_at is null or next_attempt_at <= ${now.toISOString()})
        order by next_attempt_at asc nulls first, updated_at asc
        limit ${limit}
      `
      return rows.map(rowFromRow)
    },

    async get(userId, id) {
      const rows = await sql`
        select id, user_id, channel, title, body, status, publish_status, publish_error,
               published_at, sent_copy, destination, publish_attempts, next_attempt_at
        from drafts
        where user_id = ${userId} and id = ${id}
        limit 1
      `
      return rows[0] ? rowFromRow(rows[0]) : null
    },

    async queue({ id, userId, destination, at }) {
      // The approval check lives in this UPDATE, not only in the button.
      const rows = await sql`
        update drafts set
          publish_status = 'queued',
          destination = ${destination},
          next_attempt_at = ${at.toISOString()},
          publish_error = null,
          publish_attempts = 0,
          updated_at = ${at.toISOString()}
        where id = ${id} and user_id = ${userId} and status = 'approved'
          and publish_status in ('not_queued', 'failed')
        returning id, user_id, channel, title, body, status, publish_status, publish_error,
                  published_at, sent_copy, destination, publish_attempts, next_attempt_at
      `
      return rows[0] ? rowFromRow(rows[0]) : null
    },

    async claim(id, at) {
      // One conditional UPDATE claims the row and keeps the exact text first.
      const rows = await sql`
        update drafts set
          publish_status = 'sending',
          sent_copy = body,
          publish_attempts = publish_attempts + 1,
          publish_error = null,
          updated_at = ${at.toISOString()}
        where id = ${id} and status = 'approved' and publish_status = 'queued'
          and (next_attempt_at is null or next_attempt_at <= ${at.toISOString()})
        returning id, user_id, channel, title, body, status, publish_status, publish_error,
                  published_at, sent_copy, destination, publish_attempts, next_attempt_at
      `
      return rows[0] ? rowFromRow(rows[0]) : null
    },

    async markSent(id, at) {
      await sql`
        update drafts set
          publish_status = 'sent',
          published_at = ${at.toISOString()},
          publish_error = null,
          next_attempt_at = null,
          updated_at = ${at.toISOString()}
        where id = ${id} and publish_status = 'sending'
      `
    },

    async markFailed(id, error, at, retryAt) {
      await sql`
        update drafts set
          publish_status = ${retryAt ? 'queued' : 'failed'},
          publish_error = ${error},
          next_attempt_at = ${retryAt ? retryAt.toISOString() : null},
          updated_at = ${at.toISOString()}
        where id = ${id} and publish_status = 'sending'
      `
    },
  }
}

/** Send the queued drafts. The tick and the Publish button both call this. */
export async function publishNow(sql: Sql, options: { limit?: number } = {}) {
  const store = publishStore(sql)
  return sendQueued(store, {
    now: new Date(),
    limit: options.limit ?? 3,
    send: async (row) => {
      const connector = senderFor(row.channel)
      await connector.send({
        title: row.title,
        body: row.sentCopy ?? row.body,
        destination: row.destination ?? '',
      })
    },
  })
}
