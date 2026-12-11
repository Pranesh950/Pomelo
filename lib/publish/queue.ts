/**
 * The publish queue. Pure rules over a PublishStore, so the tests can prove
 * them with no database and no network. The tick and the Publish button both
 * call these functions, which is why one draft cannot go out twice.
 */

import type { PublishRow, PublishStore } from './types'

/** Three attempts in total, then the draft is marked failed with the error. */
export const MAX_ATTEMPTS = 3
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000]

/** The wait before the next attempt grows: 30 s, 2 min, 10 min. */
export function retryDelayMs(attempts: number): number {
  const index = Math.min(Math.max(attempts - 1, 0), RETRY_DELAYS_MS.length - 1)
  return RETRY_DELAYS_MS[index]
}

export type QueueResult = { ok: true; draft: PublishRow } | { ok: false; error: string }

/**
 * Queue one draft. Two checks stand here:
 * - this function refuses a draft that is not approved, and
 * - `store.queue` repeats the check inside its UPDATE, so a draft that was
 *   reopened in another tab cannot slip through.
 */
export async function queueDraft(
  store: PublishStore,
  input: { userId: string; id: string; destination: string; at?: Date },
): Promise<QueueResult> {
  const at = input.at ?? new Date()
  const destination = String(input.destination ?? '').trim()
  const draft = await store.get(input.userId, input.id)
  if (!draft) return { ok: false, error: 'That draft is not here.' }
  if (draft.status !== 'approved') return { ok: false, error: 'Only an approved draft can be published.' }
  if (draft.publishStatus === 'sent') return { ok: false, error: 'That draft was already sent.' }
  if (draft.publishStatus === 'sending') return { ok: false, error: 'That draft is sending now.' }
  if (!destination) return { ok: false, error: 'Add a destination first.' }

  const queued = await store.queue({ id: input.id, userId: input.userId, destination, at })
  if (!queued) return { ok: false, error: 'Only an approved draft can be published.' }
  return { ok: true, draft: queued }
}

export type SendResult = { due: number; sent: number; failed: number; retried: number; skipped: number }

/**
 * Send every due draft. Each row is claimed with one conditional UPDATE, and
 * the claim also copies the body into `sent_copy` before any network call.
 * A second tick sees the same row, fails the claim, and skips it.
 */
export async function sendQueued(
  store: PublishStore,
  options: { now: Date; limit: number; send: (row: PublishRow) => Promise<void> },
): Promise<SendResult> {
  const { now, limit, send } = options
  const due = await store.due(now, Math.max(1, limit))
  let sent = 0
  let failed = 0
  let retried = 0
  let skipped = 0

  for (const row of due) {
    const claimed = await store.claim(row.id, now)
    if (!claimed) {
      skipped += 1
      continue
    }

    try {
      await send(claimed)
      await store.markSent(claimed.id, new Date())
      sent += 1
    } catch (error) {
      const message = (error instanceof Error ? error.message : 'unknown error').slice(0, 500)
      const retryAt =
        claimed.attempts < MAX_ATTEMPTS ? new Date(now.getTime() + retryDelayMs(claimed.attempts)) : null
      await store.markFailed(claimed.id, message, new Date(), retryAt)
      if (retryAt) retried += 1
      else failed += 1
    }
  }

  return { due: due.length, sent, failed, retried, skipped }
}
