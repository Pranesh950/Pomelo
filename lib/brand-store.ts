import type { BrandProfile, BrandStore, BrandVersion } from './brand'
import { EMPTY_BRAND, sanitiseBrand } from './brand'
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

/** One profile per owner, plus one row per save. Every query carries user_id. */
export function brandStore(sql: Sql): BrandStore {
  return {
    async get(userId) {
      const rows = await sql`
        select name, "does", audience, voice, offer, proof, banned, sample, channel_notes
        from brand_profiles
        where user_id = ${userId}
        limit 1
      `
      return rows[0] ? brandFromRow(rows[0]) : null
    },

    async save(userId, profile, at) {
      const rows = await sql`
        insert into brand_profiles (user_id, name, "does", audience, voice, offer, proof, banned, sample, channel_notes, updated_at)
        values (
          ${userId},
          ${profile.name},
          ${profile.does},
          ${profile.audience},
          ${profile.voice},
          ${profile.offer},
          ${profile.proof},
          ${profile.banned},
          ${profile.sample},
          ${profile.channelNotes},
          ${at.toISOString()}
        )
        on conflict (user_id) do update set
          name = excluded.name,
          "does" = excluded."does",
          audience = excluded.audience,
          voice = excluded.voice,
          offer = excluded.offer,
          proof = excluded.proof,
          banned = excluded.banned,
          sample = excluded.sample,
          channel_notes = excluded.channel_notes,
          updated_at = excluded.updated_at
        returning name, "does", audience, voice, offer, proof, banned, sample, channel_notes
      `

      // Every save is a version, including a restore. Old versions are kept.
      await sql`
        insert into brand_profile_versions (user_id, snapshot, saved_at)
        values (${userId}, ${JSON.stringify(profile)}::jsonb, ${at.toISOString()})
      `

      return brandFromRow(rows[0])
    },

    async versions(userId) {
      const rows = await sql`
        select id, snapshot, saved_at from brand_profile_versions
        where user_id = ${userId}
        order by saved_at desc
        limit 20
      `
      return rows.map(versionFromRow)
    },

    async getVersion(userId, id) {
      const rows = await sql`
        select id, snapshot, saved_at from brand_profile_versions
        where user_id = ${userId} and id = ${id}
        limit 1
      `
      return rows[0] ? versionFromRow(rows[0]) : null
    },
  }
}

/** For the office page. Null means the owner has not written a brief yet. */
export async function loadBrand(sql: Sql, userId: string): Promise<BrandProfile | null> {
  return brandStore(sql).get(userId)
}
