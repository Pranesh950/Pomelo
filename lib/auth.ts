import { cookies } from 'next/headers'
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { db, ensureSchema, hasDb } from './db'

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>

export const SESSION_COOKIE = 'pixel_dept_session'
const SESSION_DAYS = 30

export type User = {
  id: string
  email: string
  company: string
  budget: number
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scrypt(password, salt, 64)).toString('hex')
  return `scrypt:${salt}:${hash}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split(':')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const candidate = await scrypt(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  const sql = db()
  await sql`insert into sessions (token, user_id, expires_at) values (${token}, ${userId}, ${expires.toISOString()})`
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  })
}

export async function destroySession(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token && hasDb()) {
    try {
      await db()`delete from sessions where token = ${token}`
    } catch {
      // session table may be unreachable; clearing the cookie is enough to sign out
    }
  }
  jar.delete(SESSION_COOKIE)
}

export async function currentUser(): Promise<User | null> {
  if (!hasDb()) return null
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  try {
    await ensureSchema()
    const sql = db()
    const rows = await sql`
      select u.id, u.email, u.company, u.budget
      from sessions s
      join users u on u.id = s.user_id
      where s.token = ${token} and s.expires_at > now()
      limit 1
    `
    const row = rows[0]
    if (!row) return null
    return { id: row.id as string, email: row.email as string, company: row.company as string, budget: Number(row.budget) }
  } catch {
    return null
  }
}
