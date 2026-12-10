import type { Sql } from './db'
import { pickName, ROLES } from './roles'

/**
 * The floor is full from day one: every desk already has a worker, so there is
 * no hire step. Any desk missing (an older account) is added on the next visit.
 */
export async function ensureRoster(sql: Sql, userId: string): Promise<void> {
  const rows = await sql`select role, name from agents where user_id = ${userId}`
  const have = new Set(rows.map((row) => String(row.role)))
  const names = rows.map((row) => String(row.name))
  let seat = rows.length

  for (const role of ROLES) {
    if (have.has(role.slug)) continue
    const name = pickName(role.slug, names)
    names.push(name)
    await sql`
      insert into agents (user_id, role, name, sprite)
      values (${userId}, ${role.slug}, ${name}, ${seat % 9})
      on conflict (user_id, role) do nothing
    `
    seat += 1
  }
}
