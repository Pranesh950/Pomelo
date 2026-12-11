/**
 * Proves brand memory without a database:
 * 1. the prompt carries voice and audience, and is empty when no profile exists;
 * 2. banned words and the no-invented-number rule reach the prompt;
 * 3. a draft keeps the exact brief it was written with;
 * 4. another user_id cannot read or edit the profile;
 * 5. the helpers hold (credit line, complete, thin, cut fields);
 * 6. the writing sample reaches the prompt, cut to its first 600 characters;
 * 7. a channel note appears only for its own channel;
 * 8. history keeps every save, and a restore adds a fourth version;
 * 9. a failed import leaves the form untouched.
 *
 *   npm run test:brand
 */

import assert from 'node:assert/strict'
import {
  brandBlock,
  brandComplete,
  brandCredit,
  brandPrompt,
  brandThin,
  channelNote,
  cutFields,
  EMPTY_BRAND,
  mergeImportedBrief,
  restoreBrand,
  SAMPLE_PROMPT_CHARS,
  sanitiseBrand,
  saveBrand,
  type BrandProfile,
  type BrandStore,
  type BrandVersion,
} from '../lib/brand.ts'
import { createDraftFromRun, type DraftRecord, type DraftStore } from '../lib/drafts.ts'
import type { JobRecord } from '../lib/jobs.ts'

const OWNER = '11111111-1111-1111-1111-111111111111'
const BRAND_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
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
  channelNotes: 'linkedin: 2 short paragraphs, no hashtags.\nx: one line, no thread.',
}

const JOB: JobRecord = {
  id: 'job-1',
  userId: OWNER,
  brandId: BRAND_ID,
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
  const saved: (BrandVersion & { userId: string; brandId: string })[] = []
  const key = (userId: string, brandId: string) => `${userId}:${brandId}`

  const store: BrandStore = {
    async get(userId, brandId) {
      const row = rows.get(key(userId, brandId))
      return row ? { ...row } : null
    },
    async save(userId, brandId, profile, at) {
      rows.set(key(userId, brandId), { ...profile })
      saved.push({
        id: `version-${saved.length + 1}`,
        savedAt: at.toISOString(),
        snapshot: { ...profile },
        userId,
        brandId,
      })
      return { ...profile }
    },
    async versions(userId, brandId) {
      return saved
        .filter((version) => version.userId === userId && version.brandId === brandId)
        .slice()
        .reverse()
        .map((version) => ({ ...version, snapshot: { ...version.snapshot } }))
    },
    async getVersion(userId, brandId, id) {
      const version = saved.find(
        (item) => item.id === id && item.userId === userId && item.brandId === brandId,
      )
      return version ? { ...version, snapshot: { ...version.snapshot } } : null
    },
  }
  return { store, rows, saved }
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
        brandId: input.brandId ?? null,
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
    async list(userId, brandId) {
      return rows
        .filter((row) => row.userId === userId && row.brandId === brandId)
        .map((row) => ({ ...row }))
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
    assert.equal(draft.brandSnapshot, brandBlock(brand, 'substack'), 'the draft keeps the exact brief text')
    assert.match(draft.brandSnapshot ?? '', /Audience: Homeowners/, 'the snapshot carries the audience')

    // The owner rewrites the profile later. History does not change.
    const changed = sanitiseBrand({ ...BRAND, audience: 'Facilities managers at offices.' })
    assert.notEqual(brandBlock(changed), draft.brandSnapshot, 'the new brief differs')
    assert.equal(
      (await drafts.store.get(OWNER, draft.id))?.brandSnapshot,
      brandBlock(brand, 'substack'),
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
    await saveBrand(brands.store, OWNER, BRAND_ID, BRAND)

    const mine = await brands.store.get(OWNER, BRAND_ID)
    assert.equal(mine?.name, 'Northwind', 'the owner reads their profile')
    assert.equal(await brands.store.get(OTHER, BRAND_ID), null, 'the other owner has no profile')

    await saveBrand(brands.store, OTHER, BRAND_ID, { name: 'Other Co', audience: 'Someone else' })
    assert.equal((await brands.store.get(OWNER, BRAND_ID))?.name, 'Northwind', 'the first profile is unchanged')
    assert.equal((await brands.store.get(OTHER, BRAND_ID))?.name, 'Other Co', 'the second profile is its own row')

    const edited = await saveBrand(brands.store, OTHER, BRAND_ID, { name: 'Other Co', audience: 'Edited elsewhere' })
    assert.equal(edited.audience, 'Edited elsewhere', 'the other owner can edit their own')
    assert.equal((await brands.store.get(OWNER, BRAND_ID))?.audience, BRAND.audience, 'the first owner is untouched')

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

    // A long paste is named as cut, not trimmed in silence.
    assert.deepEqual(cutFields({ name: 'x'.repeat(81) }), ['name'], 'an over-long field is named')
    assert.deepEqual(cutFields({ name: 'x'.repeat(80) }), [], 'a field at the cap is not named')
    assert.equal(sanitiseBrand({ name: 'x'.repeat(200) }).name.length, 80, 'the field is cut at its cap')

    // A thin brief still saves, but the panel says so.
    const thin = sanitiseBrand({ name: 'Acme', audience: 'Short', voice: BRAND.voice })
    assert.equal(brandThin(thin), true, 'a short audience makes the brief thin')
    assert.equal(brandThin(sanitiseBrand(BRAND)), false, 'a full brief is not thin')
    console.log('ok 5: the helpers hold')
  }

  // 6. The writing sample reaches the prompt, cut to its first 600 characters.
  {
    const tail = 'TAILMARKER-' + 'y'.repeat(200)
    const longSample = 'x'.repeat(SAMPLE_PROMPT_CHARS + 40) + tail
    const filled = sanitiseBrand({ ...BRAND, sample: longSample })
    const prompt = brandPrompt(filled)

    assert.match(prompt, /Style sample: "/, 'the sample is in the prompt')
    assert.ok(prompt.includes('x'.repeat(SAMPLE_PROMPT_CHARS)), 'the first 600 characters are kept')
    assert.doesNotMatch(prompt, /TAILMARKER/, 'the rest of the sample is cut')
    assert.match(prompt, /Copy that, never its topic/, 'the rule says to copy rhythm, not topic')
    assert.match(prompt, /…/, 'the cut is marked')

    const short = brandPrompt(BRAND)
    assert.match(short, /Your pipe is leaking/, 'a short sample is kept whole')
    assert.doesNotMatch(brandBlock(BRAND), /Your pipe is leaking/, 'the stored snapshot stays free of the sample')
    console.log('ok 6: the sample is in the prompt and capped')
  }

  // 7. A channel note appears only for its own channel.
  {
    const brand = sanitiseBrand(BRAND)
    const linkedin = brandPrompt(brand, 'linkedin')
    assert.match(linkedin, /Channel note \(LinkedIn\): 2 short paragraphs/, 'the LinkedIn note is used')
    assert.doesNotMatch(linkedin, /no thread/, 'the X note stays out of the LinkedIn prompt')
    assert.doesNotMatch(brandPrompt(brand, 'email'), /Channel note/, 'a channel with no note adds nothing')
    assert.doesNotMatch(brandPrompt(brand), /Channel note/, 'a prompt with no channel adds nothing')
    assert.equal(channelNote(brand, 'substack_note'), null, 'a note for another channel is not returned')
    assert.equal(channelNote(brand, 'linkedin')?.channel, 'linkedin', 'the channel is matched, not guessed')

    // A draft with a channel keeps that channel's line in its snapshot.
    const drafts = memoryDrafts()
    const linkedinJob: JobRecord = { ...JOB, title: 'Write a LinkedIn post · 9:00 AM' }
    const post = await createDraftFromRun(drafts.store, {
      userId: OWNER,
      job: linkedinJob,
      output: '# Two paragraphs\n\nFixed fee, booked in ten minutes.',
      plannedAt: new Date('2026-12-11T09:00:00.000Z'),
      brand,
    })
    assert.equal(post.channel, 'linkedin', 'the draft has the LinkedIn channel')
    assert.match(post.brandSnapshot ?? '', /Channel note \(LinkedIn\)/, 'the draft keeps its channel note')
    assert.doesNotMatch(post.brandSnapshot ?? '', /no thread/, 'another channel note is not kept')

    const substack = await createDraftFromRun(drafts.store, {
      userId: OWNER,
      job: JOB,
      output: '# A note\n\nFixed fee.',
      plannedAt: new Date('2026-12-11T09:00:00.000Z'),
      brand,
    })
    assert.doesNotMatch(substack.brandSnapshot ?? '', /Channel note/, 'a channel with no note keeps none')
    console.log('ok 7: a channel note appears only for its channel')
  }

  // 8. History keeps every save, and a restore is a new version.
  {
    const brands = memoryBrand()
    await saveBrand(brands.store, OWNER, BRAND_ID, { ...BRAND, name: 'First' }, new Date('2026-12-01T10:00:00.000Z'))
    await saveBrand(brands.store, OWNER, BRAND_ID, { ...BRAND, name: 'Second' }, new Date('2026-12-02T10:00:00.000Z'))
    await saveBrand(brands.store, OWNER, BRAND_ID, { ...BRAND, name: 'Third' }, new Date('2026-12-03T10:00:00.000Z'))

    const versions = await brands.store.versions(OWNER, BRAND_ID)
    assert.equal((await brands.store.versions(OWNER, 'another-brand')).length, 0, 'another brand has its own history')
    assert.equal(versions.length, 3, 'three saves make three versions')
    assert.equal(versions[0].snapshot.name, 'Third', 'the newest version is first')
    assert.equal(versions[2].snapshot.name, 'First', 'the oldest version is still here')
    assert.equal(versions[2].savedAt, '2026-12-01T10:00:00.000Z', 'a version keeps its saved time')

    assert.equal(await brands.store.getVersion(OTHER, BRAND_ID, versions[2].id), null, 'another owner cannot open a version')

    const restored = await restoreBrand(brands.store, OWNER, BRAND_ID, versions[2].id, new Date('2026-12-04T10:00:00.000Z'))
    assert.equal(restored?.name, 'First', 'restore writes the old brief back')
    assert.equal((await brands.store.versions(OWNER, BRAND_ID)).length, 4, 'restore makes a fourth version')
    assert.equal((await brands.store.get(OWNER, BRAND_ID))?.name, 'First', 'the profile is the restored brief')
    assert.equal(await restoreBrand(brands.store, OWNER, BRAND_ID, 'missing-version'), null, 'an unknown version restores nothing')
    console.log('ok 8: history keeps 3 versions and restore makes a 4th')
  }

  // 9. A failed import leaves the form untouched.
  {
    const form = sanitiseBrand(BRAND)

    // A failed read passes null, and the form comes back by reference.
    const after = mergeImportedBrief(form, null)
    assert.equal(after, form, 'a failed import returns the same form object')
    assert.deepEqual(after, form, 'a failed import changes no field')

    // A successful read fills only what it found.
    const filled = mergeImportedBrief(form, { name: 'Imported Co', audience: '', voice: 'Brisk and plain.' })
    assert.equal(filled.name, 'Imported Co', 'a read field replaces the form value')
    assert.equal(filled.voice, 'Brisk and plain.', 'a second read field replaces its value')
    assert.equal(filled.audience, form.audience, 'an empty imported field keeps what the owner typed')
    assert.equal(filled.does, form.does, 'a field the model left out is unchanged')
    assert.notEqual(filled, form, 'a successful import returns a new form')
    console.log('ok 9: a failed import leaves the form untouched')
  }

  console.log('PASS: 9 checks')
}

main().catch((error) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
