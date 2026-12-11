/**
 * Proves the publish rules without a database and without a network:
 * 1. an unapproved draft cannot be queued, and the check also runs at send time;
 * 2. one queued draft claimed by two senders goes out once;
 * 3. a failed send retries with a growing delay, then stores the error;
 * 4. a sent draft keeps the exact copy that went out.
 *
 *   npm run test:publish
 */

import assert from 'node:assert/strict'
import { MAX_ATTEMPTS, queueDraft, retryDelayMs, sendQueued } from '../lib/publish/queue.ts'
import { senderFor } from '../lib/publish/senders.ts'
import type { PublishRow, PublishStore } from '../lib/publish/types.ts'

const OWNER = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'

function seed(overrides: Partial<PublishRow> = {}): PublishRow {
  return {
    id: 'draft-1',
    userId: OWNER,
    channel: 'email',
    title: 'Launch note',
    body: 'The beta is open to everyone.',
    status: 'approved',
    publishStatus: 'not_queued',
    publishError: null,
    publishedAt: null,
    sentCopy: null,
    destination: 'team@example.com',
    attempts: 0,
    nextAttemptAt: null,
    ...overrides,
  }
}

function memoryPublish(initial: PublishRow) {
  const rows: PublishRow[] = [{ ...initial }]
  const find = (id: string) => rows.find((row) => row.id === id)

  const store: PublishStore = {
    async due(now, limit) {
      return rows
        .filter(
          (row) =>
            row.publishStatus === 'queued' &&
            row.status === 'approved' &&
            (!row.nextAttemptAt || new Date(row.nextAttemptAt).getTime() <= now.getTime()),
        )
        .slice(0, limit)
        .map((row) => ({ ...row }))
    },
    async get(userId, id) {
      const row = rows.find((item) => item.id === id && item.userId === userId)
      return row ? { ...row } : null
    },
    async queue({ id, userId, destination, at }) {
      const row = rows.find((item) => item.id === id && item.userId === userId)
      if (!row) return null
      if (row.status !== 'approved') return null
      if (row.publishStatus !== 'not_queued' && row.publishStatus !== 'failed') return null
      row.publishStatus = 'queued'
      row.destination = destination
      row.nextAttemptAt = at.toISOString()
      row.publishError = null
      row.attempts = 0
      return { ...row }
    },
    async claim(id, at) {
      const row = find(id)
      if (!row) return null
      if (row.status !== 'approved') return null
      if (row.publishStatus !== 'queued') return null
      if (row.nextAttemptAt && new Date(row.nextAttemptAt).getTime() > at.getTime()) return null
      row.publishStatus = 'sending'
      row.sentCopy = row.body
      row.attempts += 1
      row.publishError = null
      return { ...row }
    },
    async markSent(id, at) {
      const row = find(id)
      if (!row || row.publishStatus !== 'sending') return
      row.publishStatus = 'sent'
      row.publishedAt = at.toISOString()
      row.publishError = null
      row.nextAttemptAt = null
    },
    async markFailed(id, error, at, retryAt) {
      const row = find(id)
      if (!row || row.publishStatus !== 'sending') return
      row.publishStatus = retryAt ? 'queued' : 'failed'
      row.publishError = error
      row.nextAttemptAt = retryAt ? retryAt.toISOString() : null
    },
  }

  return { store, rows, state: () => ({ ...rows[0] }) }
}

async function main() {
  const T0 = new Date('2026-12-11T09:00:00.000Z')

  // 1. An unapproved draft cannot be queued, even if the caller was told it was.
  {
    const memory = memoryPublish(seed({ status: 'draft' }))
    const refused = await queueDraft(memory.store, { userId: OWNER, id: 'draft-1', destination: 'a@b.co', at: T0 })
    assert.equal(refused.ok, false, 'a draft that is not approved cannot be queued')
    if (!refused.ok) assert.match(refused.error, /approved/, 'the error says approval is missing')
    assert.equal(memory.state().publishStatus, 'not_queued', 'the row did not change')

    // The page could be stale: `get` says approved while the row is still a draft.
    const lying = {
      ...memory.store,
      async get(userId: string, id: string) {
        const row = await memory.store.get(userId, id)
        return row ? { ...row, status: 'approved' as const } : null
      },
    }
    const sneaky = await queueDraft(lying, { userId: OWNER, id: 'draft-1', destination: 'a@b.co', at: T0 })
    assert.equal(sneaky.ok, false, 'the store check refuses it too, not only the button')
    assert.equal(memory.state().publishStatus, 'not_queued', 'still nothing is queued')

    // And a queued draft that is reopened cannot send.
    const reopened = memoryPublish(seed({ publishStatus: 'queued', nextAttemptAt: T0.toISOString() }))
    reopened.rows[0].status = 'draft'
    let sent = 0
    const result = await sendQueued(reopened.store, {
      now: T0,
      limit: 5,
      send: async () => {
        sent += 1
      },
    })
    assert.equal(sent, 0, 'a draft that is not approved is never sent')
    assert.equal(result.due, 0, 'it is not even due')
    console.log('ok 1: an unapproved draft cannot be queued or sent')
  }

  // 2. Two senders see the same queued row; the claim lets one of them send.
  {
    const memory = memoryPublish(seed({ publishStatus: 'queued', nextAttemptAt: T0.toISOString() }))
    const snapshot = await memory.store.due(T0, 5)
    assert.equal(snapshot.length, 1, 'one draft is due')
    const racing: PublishStore = {
      ...memory.store,
      async due() {
        return snapshot.map((row) => ({ ...row }))
      },
    }

    let sends = 0
    const send = async () => {
      sends += 1
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    const [a, b] = await Promise.all([
      sendQueued(racing, { now: T0, limit: 5, send }),
      sendQueued(racing, { now: T0, limit: 5, send }),
    ])

    assert.equal(sends, 1, 'the same draft is sent once')
    assert.equal(a.sent + b.sent, 1, 'one sender reports the send')
    assert.equal(a.skipped + b.skipped, 1, 'the other sender skips it')
    assert.equal(memory.state().publishStatus, 'sent', 'the row is sent')
    assert.equal(memory.state().attempts, 1, 'one attempt was recorded')
    console.log('ok 2: the same draft claimed twice sends once')
  }

  // 3. A failing send retries with a growing delay, then stores the error.
  {
    const memory = memoryPublish(seed({ publishStatus: 'queued', nextAttemptAt: T0.toISOString() }))
    const fail = async () => {
      throw new Error('email is not configured')
    }

    const first = await sendQueued(memory.store, { now: T0, limit: 5, send: fail })
    assert.deepEqual(first, { due: 1, sent: 0, failed: 0, retried: 1, skipped: 0 }, 'the first failure is a retry')
    assert.equal(memory.state().publishStatus, 'queued', 'it waits for the next attempt')
    assert.equal(memory.state().publishError, 'email is not configured', 'the error is on the draft')
    assert.equal(retryDelayMs(1), 30_000, 'the first wait is 30 seconds')

    const second = await sendQueued(memory.store, { now: new Date(T0.getTime() + 31_000), limit: 5, send: fail })
    assert.equal(second.retried, 1, 'the second failure is a retry too')
    assert.equal(memory.state().attempts, 2, 'two attempts are recorded')
    assert.equal(retryDelayMs(2), 120_000, 'the wait grows to 2 minutes')

    const third = await sendQueued(memory.store, { now: new Date(T0.getTime() + 31_000 + 121_000), limit: 5, send: fail })
    assert.deepEqual(third, { due: 1, sent: 0, failed: 1, retried: 0, skipped: 0 }, 'the last attempt fails for good')
    assert.equal(MAX_ATTEMPTS, 3, 'three attempts in total')
    assert.equal(memory.state().publishStatus, 'failed', 'the row is marked failed')
    assert.equal(memory.state().publishError, 'email is not configured', 'the error stays on the draft')
    assert.equal(memory.state().attempts, 3, 'three attempts were recorded')

    const later = await sendQueued(memory.store, { now: new Date(T0.getTime() + 86_400_000), limit: 5, send: fail })
    assert.equal(later.due, 0, 'a failed draft is not retried again')

    // The failed draft can be queued again, and the attempt count starts over.
    const retried = await queueDraft(memory.store, { userId: OWNER, id: 'draft-1', destination: 'team@example.com' })
    assert.equal(retried.ok, true, 'a failed draft can be retried by hand')
    assert.equal(memory.state().attempts, 0, 'a fresh queue clears the attempt count')
    console.log('ok 3: a failed send retries, then keeps the error')
  }

  // 4. A sent draft keeps the copy that went out.
  {
    const memory = memoryPublish(
      seed({ publishStatus: 'queued', nextAttemptAt: T0.toISOString(), body: 'The original text.' }),
    )
    let wire = ''
    const result = await sendQueued(memory.store, {
      now: T0,
      limit: 5,
      send: async (row) => {
        wire = row.sentCopy ?? ''
      },
    })
    assert.equal(result.sent, 1, 'the draft is sent')
    assert.equal(wire, 'The original text.', 'the sender gets the text from sent_copy')
    assert.equal(memory.state().sentCopy, 'The original text.', 'sent_copy is stored')
    assert.equal(memory.state().publishStatus, 'sent', 'the row is sent')
    assert.ok(memory.state().publishedAt, 'the send time is stored')

    memory.rows[0].body = 'Edited after the send.'
    assert.equal(memory.state().sentCopy, 'The original text.', 'a later edit does not change the sent copy')
    assert.ok(Number.isFinite(Date.parse(memory.state().publishedAt ?? '')), 'the send time stays')
    console.log('ok 4: a sent draft stores the exact copy')
  }

  // 5. Channels ship not connected, with a clear error.
  {
    await assert.rejects(
      () => senderFor('substack').send({ title: 't', body: 'b', destination: 'pub' }),
      /Substack is not connected/,
      'an unconnected channel says so',
    )
    assert.equal(senderFor('linkedin').connected(), false, 'LinkedIn is not connected')
    assert.equal(senderFor('x').connected(), false, 'X is not connected')

    const previous = { ...process.env }
    delete process.env.SMTP_HOST
    delete process.env.SMTP_PORT
    delete process.env.SMTP_USER
    delete process.env.SMTP_PASS
    delete process.env.SMTP_FROM
    await assert.rejects(
      () => senderFor('email').send({ title: 't', body: 'b', destination: 'team@example.com' }),
      /email is not configured/,
      'email without SMTP says what is missing',
    )
    process.env = previous
    console.log('ok 5: channels answer with their own clear error')
  }

  // 6. Another owner cannot queue or read the draft.
  {
    const memory = memoryPublish(seed())
    const refused = await queueDraft(memory.store, { userId: OTHER, id: 'draft-1', destination: 'x@y.co' })
    assert.equal(refused.ok, false, 'another owner cannot queue it')
    assert.equal(memory.state().publishStatus, 'not_queued', 'nothing changed')
    console.log('ok 6: the queue is scoped to one owner')
  }

  console.log('PASS: 6 checks')
}

main().catch((error) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
