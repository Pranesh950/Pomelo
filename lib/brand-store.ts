import type { BrandProfile, BrandStore } from './brand'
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
  })
}

/** One profile per owner. Every query carries user_id. */
export function brandStore(sql: Sql): BrandStore {
  return {
    async get(userId) {
      const rows = await sql`
        select name, "does", audience, voice, offer, proof, banned, sample
        from brand_profiles
        where user_id = ${userId}
        limit 1
      `
      return rows[0] ? brandFromRow(rows[0]) : null
    },

    async save(userId, profile, at) {
      const rows = await sql`
        insert into brand_profiles (user_id, name, "does", audience, voice, offer, proof, banned, sample, updated_at)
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
          updated_at = excluded.updated_at
        returning name, "does", audience, voice, offer, proof, banned, sample
      `
      return brandFromRow(rows[0])
    },
  }
}

/** For the office page. Null means the owner has not written a brief yet. */
export async function loadBrand(sql: Sql, userId: string): Promise<BrandProfile | null> {
  return brandStore(sql).get(userId)
}
