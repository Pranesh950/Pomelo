/**
 * Proves brand memory without a database:
 * 1. the prompt carries voice and audience, and is empty when no profile exists;
 * 2. banned words and the no-invented-number rule reach the prompt;
 * 3. a draft keeps the exact brief it was written with;
 * 4. another user_id cannot read or edit the profile.
 *
 *   npm run test:brand
 */

import assert from 'node:assert/strict'
import {
  brandBlock,
  brandComplete,
  brandCredit,
  brandPrompt,
  EMPTY_BRAND,
  saveBrand,
  sanitiseBrand,
  type BrandProfile,
  type BrandStore,
} from '../lib/brand.ts'
import { createDraftFromRun, type DraftRecord, type DraftStore } from '../lib/drafts.ts'
import type { JobRecord } from '../lib/jobs.ts'

const OWNER = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'

const BRAND: BrandProfile = {
  name: 'Northwind',
  does: 'Books a plumber in under ten minutes.',
  audience: 'Homeowners with a burst pipe, usually after 6 pm.',
  voice: 'Plain words. Short sentences.\nNo hype, no exclamation marks.',
  offer: 'A booked plumber for a fixed call-out fee.',
  proof: '1,250 jobs booked last month.\nAverage arrival under 40 minutes.',
  banned: 'game-changing, revolutionary, disrupt',
  sample: 'Your pipe is leaking. We can have someone there tonight.',
}

const JOB: JobRecord = {
  id: 'job-1',
  userId: OWNER,
  title: 'Post a Substack note · 9:00 AM',
  instruction: 'Write one short note about the fixed fee.',
  role: 'content',
  cadence: 'daily',
  minute: 0,
  hour: 9,
  days: null,
  timezone: 'UTC',
  status: 'active',
  nextRunAt: '2026-12-11T09:00:00.000Z',
  lastRunAt: null,
  createdAt: '2026-12-10T08:00:00.000Z',
}

function memoryBrand() {
  const rows = new Map<string, BrandProfile>()
  const store: BrandStore = {
    async get(userId) {
      const row = rows.get(userId)
      return row ? { ...row } : null
    },
    async save(userId, profile) {
      rows.set(userId, { ...profile })
      return { ...profile }
    },
  }
  return { store, rows }
}

/** A draft store that keeps the fields the test cares about. */
function memoryDrafts() {
  let seq = 0
  const rows: DraftRecord[] = []
  const store: DraftStore = {
    async create(input) {
      seq += 1
      const at = '2026-12-11T09:00:00.000Z'
      const row: DraftRecord = {
        id: `draft-${seq}`,
        userId: input.userId,
        jobId: input.jobId ?? null,
        role: input.role ?? '',
        title: input.title,
        body: input.body,
        channel: input.channel,
        status: 'draft',
        plannedAt: input.plannedAt ? input.plannedAt.toISOString() : null,
        createdAt: at,
        updatedAt: at,
        approvedAt: null,
        brandName: input.brandName ?? null,
        brandSnapshot: input.brandSnapshot ?? null,
        publishStatus: 'not_queued',
        publishError: null,
        publishedAt: null,
        sentCopy: null,
        destination: null,
        attempts: 0,
        nextAttemptAt: null,
      }
      rows.push(row)
      return { ...row }
    },
    async list(userId) {
      return rows.filter((row) => row.userId === userId).map((row) => ({ ...row }))
    },
    async get(userId, id) {
      const row = rows.find((item) => item.userId === userId && item.id === id)
      return row ? { ...row } : null
    },
    async update(userId, id, patch, at) {
      const row = rows.find((item) => item.userId === userId && item.id === id)
      if (!row) return null
      if (patch.title !== undefined) row.title = patch.title
      if (patch.body !== undefined) row.body = patch.body
      row.updatedAt = at.toISOString()
      return { ...row }
    },
    async setStatus(userId, id, status) {
      const row = rows.find((item) => item.userId === userId && item.id === id)
      if (!row) return null
      row.status = status
      return { ...row }
    },
  }
  return { store, rows }
}

async function main() {
  // 1. The prompt carries the brief, and no profile changes nothing.
  {
    const prompt = brandPrompt(BRAND)
    assert.match(prompt, /Northwind/, 'the name is in the prompt')
    assert.match(prompt, /Homeowners with a burst pipe/, 'the audience is in the prompt')
    assert.match(prompt, /Plain words\. Short sentences\./, 'the voice rules are in the prompt')
    assert.match(prompt, /fixed call-out fee/, 'the offer is in the prompt')

    assert.equal(brandPrompt(null), '', 'no profile means no brand block')
    assert.equal(brandPrompt(EMPTY_BRAND), '', 'an empty profile means no brand block')
    assert.equal(brandPrompt(undefined), '', 'a missing profile means no brand block')

    // A half-filled profile still speaks, but only about the fields it has.
    const partial = brandPrompt(sanitiseBrand({ name: 'Acme', audience: 'Founders' }))
    assert.match(partial, /Audience: Founders/, 'a partial brief carries what exists')
    assert.doesNotMatch(partial, /Offer:/, 'empty fields are left out')
    console.log('ok 1: the prompt carries the brief, and stays empty without one')
  }

  // 2. Banned words and the number rule reach every agent.
  {
    const prompt = brandPrompt(BRAND)
    assert.match(prompt, /Never use these words: game-changing, revolutionary, disrupt/, 'the banned words are listed')
    assert.match(prompt, /Never invent a number/, 'the number rule is stated')
    assert.match(prompt, /proof points/, 'the rule names the proof points')
    assert.match(prompt, /Open question:/, 'a missing number has a stated fallback')
    assert.match(brandBlock(BRAND), /Proof \(the only numbers you may quote\)/, 'the proof list is labelled')
    console.log('ok 2: banned words and the number rule reach the prompt')
  }

  // 3. A draft keeps the brief it was written with, even after an edit.
  {
    const drafts = memoryDrafts()
    const brand = sanitiseBrand(BRAND)
    const draft = await createDraftFromRun(drafts.store, {
      userId: OWNER,
      job: JOB,
      output: '# A booked plumber\n\nWe booked 1,250 jobs last month.',
      plannedAt: new Date('2026-12-11T09:00:00.000Z'),
      brand,
    })

    assert.equal(draft.brandName, 'Northwind', 'the draft records the brand name')
    assert.equal(draft.brandSnapshot, brandBlock(brand), 'the draft keeps the exact brief text')
    assert.match(draft.brandSnapshot ?? '', /Audience: Homeowners/, 'the snapshot carries the audience')

    // The owner rewrites the profile later. History does not change.
    const changed = sanitiseBrand({ ...BRAND, audience: 'Facilities managers at offices.' })
    assert.notEqual(brandBlock(changed), draft.brandSnapshot, 'the new brief differs')
    assert.equal(
      (await drafts.store.get(OWNER, draft.id))?.brandSnapshot,
      brandBlock(brand),
      'the stored snapshot is unchanged',
    )

    // A draft written with no profile records no credit.
    const bare = await createDraftFromRun(drafts.store, {
      userId: OWNER,
      job: JOB,
      output: '# No brief\n\nPlain text.',
      plannedAt: new Date('2026-12-11T09:00:00.000Z'),
    })
    assert.equal(bare.brandName, null, 'a draft with no brief has no name')
    assert.equal(bare.brandSnapshot, null, 'a draft with no brief has no snapshot')
    assert.equal(brandCredit(bare.brandName), '', 'no credit line without a name')
    console.log('ok 3: a draft keeps the brief it was written with')
  }

  // 4. One profile per owner, and one owner cannot touch another's.
  {
    const brands = memoryBrand()
    await saveBrand(brands.store, OWNER, BRAND)

    const mine = await brands.store.get(OWNER)
    assert.equal(mine?.name, 'Northwind', 'the owner reads their profile')
    assert.equal(await brands.store.get(OTHER), null, 'the other owner has no profile')

    await saveBrand(brands.store, OTHER, { name: 'Other Co', audience: 'Someone else' })
    assert.equal((await brands.store.get(OWNER))?.name, 'Northwind', 'the first profile is unchanged')
    assert.equal((await brands.store.get(OTHER))?.name, 'Other Co', 'the second profile is its own row')

    const edited = await saveBrand(brands.store, OTHER, { name: 'Other Co', audience: 'Edited elsewhere' })
    assert.equal(edited.audience, 'Edited elsewhere', 'the other owner can edit their own')
    assert.equal((await brands.store.get(OWNER))?.audience, BRAND.audience, 'the first owner is untouched')

    assert.equal(brands.rows.size, 2, 'one row per owner')
    console.log('ok 4: another user_id cannot read or edit the profile')
  }

  // 5. Helpers that the UI and the panel rely on.
  {
    assert.equal(brandCredit('Northwind'), "Written with Northwind's brief", 'the credit line reads well')
    assert.equal(brandComplete(sanitiseBrand({ name: 'Acme' })), false, 'a name alone is not complete')
    assert.equal(brandComplete(sanitiseBrand({ name: 'Acme', does: 'Sells taps.' })), true, 'name and one line is complete')
    const cleaned = sanitiseBrand({ name: '  Acme  ', voice: 'Line one\r\nLine two' })
    assert.equal(cleaned.name, 'Acme', 'fields are trimmed')
    assert.equal(cleaned.voice, 'Line one\nLine two', 'line endings are normalised')
    console.log('ok 5: the helpers hold')
  }

  console.log('PASS: 5 checks')
}

main().catch((error) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
