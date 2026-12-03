import { readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

function readEnvFile(path) {
  try {
    const raw = readFileSync(path, 'utf8')
    for (const line of raw.split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
      }
    }
  } catch {
    // no env file, rely on the process environment
  }
}

readEnvFile('.env.local')

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is missing. Add it to .env.local first.')
  process.exit(1)
}

const sql = neon(url)
const schema = readFileSync('lib/schema.sql', 'utf8')
const statements = schema
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean)

for (const statement of statements) {
  await sql.query(statement)
  console.log('ok:', statement.split('\n')[0].slice(0, 70))
}

console.log(`applied ${statements.length} statements`)
