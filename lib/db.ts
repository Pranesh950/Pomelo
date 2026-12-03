import { neon } from '@neondatabase/serverless'

type Row = Record<string, any>
type Sql = (strings: TemplateStringsArray, ...values: any[]) => Promise<Row[]>

const globalForDb = globalThis as unknown as { pixelDeptSql?: Sql }

export function db(): Sql {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  if (!globalForDb.pixelDeptSql) {
    globalForDb.pixelDeptSql = neon(url) as unknown as Sql
  }
  return globalForDb.pixelDeptSql
}

export function hasDb(): boolean {
  return Boolean(process.env.DATABASE_URL)
}
