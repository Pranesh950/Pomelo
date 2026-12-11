# Brands

One owner can run more than one brand: two newsletters and a podcast, for
example. Each brand has its own brief, jobs and drafts. The office shows one
brand at a time, and a job run always writes for its own brand.

## Data

`brands` in `lib/db.ts` holds one row per brand:

| Column | Used for |
| --- | --- |
| `id` | The key on every job, draft and saved version. |
| `user_id` | The owner. Every query carries it. |
| `name` | The switcher, the panel title and the draft credit line. |
| `does`, `audience`, `voice`, `offer`, `proof`, `banned`, `sample`, `channel_notes` | The brief. Same fields as before (`docs/brand-memory.md`). |
| `created_at`, `updated_at` | Order and freshness. |
| `archived_at` | Set when the owner archives the brand. Null while it is live. |

Related tables:

- `users.current_brand_id` remembers the last brand the owner chose.
- `jobs.brand_id` and `drafts.brand_id` say which brand the row belongs to.
- `brand_profile_versions.brand_id` keeps each brand's history apart.
- `brand_profiles` is the old single-brief table. It is no longer read. It stays
  so the migration can run once.

### Migration

The schema step copies each old `brand_profiles` row into `brands` when the
owner has no brand yet. The name is the profile name, or `My brand` when it was
empty. `lib/brands.ts` holds the same rule in `legacyFirstBrand`, so the test
proves it without a database.

The migration also backfills `brand_id` on old jobs, drafts and versions to the
owner's first brand, and sets `users.current_brand_id` to it. Every statement is
idempotent: `where not exists` and `where brand_id is null`.

## Current brand

`currentBrand` in `lib/brand-store.ts` reads the remembered id. It uses that
brand only when the brand is the owner's and not archived. Otherwise it picks
the oldest active brand. `pickBrand` in `lib/brands.ts` is the same rule, and
the test covers an archived memory and an unknown memory.

## Switcher

The sidebar has one row above Jobs: the brand name, with a chevron. It opens a
flat list:

- every active brand, with a tick on the current one,
- `×` on a row to archive, with an inline `Archive? Yes / No` confirm,
- `New brand` at the bottom,
- `Show archived` lists archived brands, each with `Restore`.

Choosing a brand calls `brand-select`, which writes `users.current_brand_id`.
The page then reloads, so jobs, drafts, the brief and its history are all for
that brand. Archive and restore do the same.

## Scoping

- The page loads `loadJobsWithRuns(sql, userId, brandId)` and
  `loadDrafts(sql, userId, brandId)` for the current brand only.
- The Brand panel reads and writes the current brand's brief, and lists only its
  versions.
- A job run reads `job.brandId`, loads that brief and writes the draft under it,
  even when another brand is on screen. The tick does this per job.
- The chat's CMO call reads the current brand's brief, and `save_draft` writes
  into the current brand.
- The composer shows one 11 px line: `Talking as Northwind`.

## New brand

`New brand` opens the same panel in a new mode: name field, then the brief form
and the Read site button. The name is required. The brief is not: a brand with a
name and nothing else is allowed, and the panel says the brief is thin.
`brand-create` makes the brand, selects it, and returns the new brand's office
data, which the page swaps in place.

## Archive

Archiving sets `archived_at` and leaves every row alone. The brand leaves the
switcher, its jobs and drafts stop appearing, and its history stays. If the
archived brand was current, the owner is moved to the oldest active brand and
that brand is swapped in. `Restore` clears `archived_at`, and the brand is back
with all its work.

An archived brand has no panel of its own. Restore it first, then edit it.

## Switching in place

A switch is a fetch, not a page load. `brand-select`, `brand-create`,
`brand-archive` and `brand-unarchive` all answer with the same slice
`loadBrandSlice` builds for a page load: the brand's brief, versions, jobs,
drafts, the month's calendar, and the brand lists.

`applyBrandSlice` in the office page puts that slice into state. The composer
keeps what you typed, because nothing remounts. Open draft, open job, the
selected day and the drag are cleared, since they belong to the old brand.

If the fetch fails, the current brand stays and one 11 px line appears under
the switcher: `Could not switch. Try again.` Nothing else changes.

## Tests

`npm run test:brands` covers:

1. two brands under one owner keep separate jobs, drafts and briefs,
2. another owner cannot list, open, read or archive either brand,
3. a job run writes its draft under its own brand while another brand is current,
4. archive hides a brand and restore brings it back with its drafts and history,
5. the old single profile becomes a brand named from its `name` field,
6. the composer line names the brand.

## Limits

- A brand cannot be deleted. Archive is the only exit.
- There is no cross-brand view: no "all drafts" list and no total count.
- The brief is still one per brand. There is no per-agent or per-job voice.
- A switch clears the open draft and the selected calendar day. The composer
  text is the only thing kept on purpose.
- The CMO's job tool creates a job under the current brand only. Moving an
  existing job to another brand needs a new job.
