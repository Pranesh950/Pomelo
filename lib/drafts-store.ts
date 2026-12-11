import type { Sql } from './db'
import type { DraftChannel, DraftRecord, DraftStatus, DraftStore, DraftToolkit } from './drafts'
import { PUBLISH_STATUSES, type PublishStatus } from './publish/types'
import { brandBlock } from './brand'
import { brandStore } from './brand-store'
import { validChannel } from './drafts'

type Row = Record<string, any>

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function draftFromRow(row: Row): DraftRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    brandId: row.brand_id ? String(row.brand_id) : null,
    jobId: row.job_id === null || row.job_id === undefined ? null : String(row.job_id),
    role: String(row.role ?? ''),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    channel: validChannel(row.channel),
    status:
      row.status === 'approved' || row.status === 'archived' ? (String(row.status) as DraftStatus) : 'draft',
    plannedAt: row.planned_at ? iso(row.planned_at) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    approvedAt: row.approved_at ? iso(row.approved_at) : null,
    publishStatus: publishStatus(row.publish_status),
    publishError: row.publish_error ? String(row.publish_error) : null,
    publishedAt: row.published_at ? iso(row.published_at) : null,
    sentCopy: row.sent_copy === null || row.sent_copy === undefined ? null : String(row.sent_copy),
    destination: row.destination === null || row.destination === undefined ? null : String(row.destination),
    attempts: Number(row.publish_attempts ?? 0),
    nextAttemptAt: row.next_attempt_at ? iso(row.next_attempt_at) : null,
    brandName: row.brand_name ? String(row.brand_name) : null,
    brandSnapshot: row.brand_snapshot === null || row.brand_snapshot === undefined ? null : String(row.brand_snapshot),
  }
}

function publishStatus(value: unknown): PublishStatus {
  const text = String(value ?? '')
  return (PUBLISH_STATUSES as string[]).includes(text) ? (text as PublishStatus) : 'not_queued'
}

export function draftStore(sql: Sql): DraftStore {
  return {
    async create({ userId, brandId, jobId, role, title, body, channel, plannedAt, brandName, brandSnapshot }) {
      const rows = await sql`
        insert into drafts (user_id, brand_id, job_id, role, title, body, channel, planned_at, brand_name, brand_snapshot)
        values (
          ${userId},
          ${brandId ?? null},
          ${jobId ?? null},
          ${role ?? ''},
          ${title},
          ${body},
          ${channel},
          ${plannedAt ? plannedAt.toISOString() : null},
          ${brandName ?? null},
          ${brandSnapshot ?? null}
        )
        returning id, user_id, brand_id, job_id, role, title, body, channel, status, planned_at, created_at, updated_at, approved_at, brand_name, brand_snapshot, publish_status, publish_error, published_at, sent_copy, destination, publish_attempts, next_attempt_at
      `
      return draftFromRow(rows[0])
    },

    async list(userId, brandId) {
      const rows = await sql`
        select id, user_id, brand_id, job_id, role, title, body, channel, status, planned_at, created_at, updated_at, approved_at, brand_name, brand_snapshot, publish_status, publish_error, published_at, sent_copy, destination, publish_attempts, next_attempt_at from drafts
        where user_id = ${userId} and brand_id = ${brandId} and status <> 'archived'
        order by created_at desc
        limit 80
      `
      return rows.map(draftFromRow)
    },

    async get(userId, id) {
      const rows = await sql`
        select id, user_id, brand_id, job_id, role, title, body, channel, status, planned_at, created_at, updated_at, approved_at, brand_name, brand_snapshot, publish_status, publish_error, published_at, sent_copy, destination, publish_attempts, next_attempt_at from drafts
        where user_id = ${userId} and id = ${id}
        limit 1
      `
      return rows[0] ? draftFromRow(rows[0]) : null
    },

    async update(userId, id, patch, at) {
      const title = patch.title === undefined ? null : patch.title
      const body = patch.body === undefined ? null : patch.body
      const rows = await sql`
        update drafts set
          title = coalesce(${title}, title),
          body = coalesce(${body}, body),
          updated_at = ${at.toISOString()}
        where user_id = ${userId} and id = ${id}
        returning id, user_id, brand_id, job_id, role, title, body, channel, status, planned_at, created_at, updated_at, approved_at, brand_name, brand_snapshot, publish_status, publish_error, published_at, sent_copy, destination, publish_attempts, next_attempt_at
      `
      return rows[0] ? draftFromRow(rows[0]) : null
    },

    async setStatus(userId, id, status, at) {
      const approvedAt = status === 'approved' ? at.toISOString() : null
      const rows = await sql`
        update drafts set
          status = ${status},
          approved_at = ${approvedAt},
          updated_at = ${at.toISOString()}
        where user_id = ${userId} and id = ${id}
        returning id, user_id, brand_id, job_id, role, title, body, channel, status, planned_at, created_at, updated_at, approved_at, brand_name, brand_snapshot, publish_status, publish_error, published_at, sent_copy, destination, publish_attempts, next_attempt_at
      `
      return rows[0] ? draftFromRow(rows[0]) : null
    },
  }
}

/** Drafts for one brand, newest first, for the office page. */
export async function loadDrafts(sql: Sql, userId: string, brandId: string): Promise<DraftRecord[]> {
  return draftStore(sql).list(userId, brandId)
}

/** The CMO's save_draft tool: it writes into the current brand's drafts only. */
export function draftToolkit(sql: Sql, userId: string, brandId: string): DraftToolkit {
  const store = draftStore(sql)
  return {
    async save({ title, body, channel }) {
      const cleanTitle = String(title ?? '').trim().slice(0, 120) || 'Untitled draft'
      const cleanBody = String(body ?? '').trim().slice(0, 20_000)
      if (!cleanBody) throw new Error('A draft needs some text.')
      // Keep the brief the CMO was reading, so the draft records its source.
      const brand = await brandStore(sql).get(userId, brandId)
      const cleanChannel = validChannel(channel) as DraftChannel
      return store.create({
        userId,
        brandId,
        role: 'cmo',
        title: cleanTitle,
        body: cleanBody,
        channel: cleanChannel,
        brandName: brand?.name?.trim() || null,
        brandSnapshot: brandBlock(brand, cleanChannel) || null,
      })
    },
  }
}
