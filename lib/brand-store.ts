import type { BrandProfile, BrandStore, BrandVersion } from './brand'
import { EMPTY_BRAND, sanitiseBrand } from './brand'
import { cleanBrandName, type BrandListStore, type BrandRecord, type BrandRow } from './brands'
import type { Sql } from './db'

type Row = Record<string, any>

function brandFromRow(row: Row | undefined): BrandProfile {
  if (!row) return { ...EMPTY_BRAND }
  return sanitiseBrand({
    name: row.name,
    does: row.does,
    audience: row.audience,
    voice: row.voice,
    offer: row.offer,
    proof: row.proof,
    banned: row.banned,
    sample: row.sample,
    channelNotes: row.channel_notes,
  })
}

/** A stored snapshot is jsonb: an object, a JSON string, or nothing usable. */
function brandFromSnapshot(value: unknown): BrandProfile {
  let parsed: unknown = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return { ...EMPTY_BRAND }
    }
  }
  if (!parsed || typeof parsed !== 'object') return { ...EMPTY_BRAND }
  return sanitiseBrand(parsed as Partial<Record<keyof BrandProfile, unknown>>)
}

function versionFromRow(row: Row): BrandVersion {
  return {
    id: String(row.id),
    savedAt: new Date(String(row.saved_at)).toISOString(),
    snapshot: brandFromSnapshot(row.snapshot),
  }
}

function brandRow(row: Row): BrandRow {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name ?? ''),
    createdAt: new Date(String(row.created_at)).toISOString(),
    archivedAt: row.archived_at ? new Date(String(row.archived_at)).toISOString() : null,
  }
}

/** One brief per brand, plus one version row per save. Every query carries user_id. */
export function brandStore(sql: Sql): BrandStore {
  return {
    async get(userId, brandId) {
      const rows = await sql`
        select name, "does", audience, voice, offer, proof, banned, sample, channel_notes
        from brands
        where id = ${brandId} and user_id = ${userId}
        limit 1
      `
      return rows[0] ? brandFromRow(rows[0]) : null
    },

    async save(userId, brandId, profile, at) {
      const rows = await sql`
        update brands set
          name = ${profile.name},
          "does" = ${profile.does},
          audience = ${profile.audience},
          voice = ${profile.voice},
          offer = ${profile.offer},
          proof = ${profile.proof},
          banned = ${profile.banned},
          sample = ${profile.sample},
          channel_notes = ${profile.channelNotes},
          updated_at = ${at.toISOString()}
        where id = ${brandId} and user_id = ${userId}
        returning name, "does", audience, voice, offer, proof, banned, sample, channel_notes
      `
      if (!rows[0]) throw new Error('That brand is not here.')

      // Every save is a version, including a restore. Old versions are kept.
      await sql`
        insert into brand_profile_versions (user_id, brand_id, snapshot, saved_at)
        values (${userId}, ${brandId}, ${JSON.stringify(profile)}::jsonb, ${at.toISOString()})
      `

      return brandFromRow(rows[0])
    },

    async versions(userId, brandId) {
      const rows = await sql`
        select id, snapshot, saved_at from brand_profile_versions
        where user_id = ${userId} and brand_id = ${brandId}
        order by saved_at desc
        limit 20
      `
      return rows.map(versionFromRow)
    },

    async getVersion(userId, brandId, id) {
      const rows = await sql`
        select id, snapshot, saved_at from brand_profile_versions
        where user_id = ${userId} and brand_id = ${brandId} and id = ${id}
        limit 1
      `
      return rows[0] ? versionFromRow(rows[0]) : null
    },
  }
}

/** The list behind the switcher, and the remembered choice. */
export function brandListStore(sql: Sql): BrandListStore {
  return {
    async list(userId, options) {
      const rows = options?.archived
        ? await sql`
            select id, user_id, name, created_at, archived_at from brands
            where user_id = ${userId} and archived_at is not null
            order by archived_at desc
            limit 50
          `
        : await sql`
            select id, user_id, name, created_at, archived_at from brands
            where user_id = ${userId} and archived_at is null
            order by created_at asc
            limit 50
          `
      return rows.map(brandRow)
    },

    async create(userId, input, at) {
      const brief = sanitiseBrand(input)
      const rows = await sql`
        insert into brands (user_id, name, "does", audience, voice, offer, proof, banned, sample, channel_notes, created_at, updated_at)
        values (
          ${userId},
          ${cleanBrandName(brief.name)},
          ${brief.does},
          ${brief.audience},
          ${brief.voice},
          ${brief.offer},
          ${brief.proof},
          ${brief.banned},
          ${brief.sample},
          ${brief.channelNotes},
          ${at.toISOString()},
          ${at.toISOString()}
        )
        returning id, user_id, name, "does", audience, voice, offer, proof, banned, sample, channel_notes, created_at, archived_at
      `
      const row = rows[0]
      return { ...brandRow(row), ...brandFromRow(row) }
    },

    async archive(userId, id, at) {
      const rows = await sql`
        update brands set archived_at = ${at.toISOString()}
        where id = ${id} and user_id = ${userId} and archived_at is null
        returning id, user_id, name, created_at, archived_at
      `
      return rows[0] ? brandRow(rows[0]) : null
    },

    async restore(userId, id) {
      const rows = await sql`
        update brands set archived_at = null
        where id = ${id} and user_id = ${userId} and archived_at is not null
        returning id, user_id, name, created_at, archived_at
      `
      return rows[0] ? brandRow(rows[0]) : null
    },

    async remembered(userId) {
      const rows = await sql`select current_brand_id from users where id = ${userId} limit 1`
      return rows[0]?.current_brand_id ? String(rows[0].current_brand_id) : null
    },

    async select(userId, id) {
      const rows = await sql`
        select id, user_id, name, created_at, archived_at from brands
        where id = ${id} and user_id = ${userId} and archived_at is null
        limit 1
      `
      if (!rows[0]) return null
      await sql`update users set current_brand_id = ${id} where id = ${userId}`
      return brandRow(rows[0])
    },

    async get(userId, id) {
      const rows = await sql`
        select id, user_id, name, created_at, archived_at from brands
        where id = ${id} and user_id = ${userId}
        limit 1
      `
      return rows[0] ? brandRow(rows[0]) : null
    },
  }
}

/** The brand the office shows: the remembered one when it is still active. */
export async function currentBrand(sql: Sql, userId: string): Promise<BrandRecord | null> {
  const list = brandListStore(sql)
  const active = await list.list(userId)
  const remembered = await list.remembered(userId).catch(() => null)
  const picked = active.find((row) => row.id === remembered) ?? active[0] ?? null
  if (!picked) return null
  const profile = await brandStore(sql).get(userId, picked.id)
  return { ...picked, ...(profile ?? EMPTY_BRAND) }
}

/** The current brand's brief. Null when the owner has no brand yet. */
export async function loadBrand(sql: Sql, userId: string): Promise<BrandProfile | null> {
  const brand = await currentBrand(sql, userId)
  return brand ? { ...EMPTY_BRAND, ...brand } : null
}
