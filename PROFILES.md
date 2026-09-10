# Startup Profile Data — Single-Source Rule

## The rule

**All startup profiles live exclusively in `startups.json`** (at the repo root).

Do **NOT** create or keep standalone profile files at the repo root such as
`<name>-profile.json` (e.g. `nebius-profile.json`, `deepl-profile.json`).
If you ever find `*-profile.json` files sitting at the repo root:

1. Merge each file's contents into `startups.json` as a full record
   (id, name, industry, tagline, elevatorPitch, logoEmoji, websiteUrl,
   foundedYear, location, founders, lastUpdated, schemaVersion, profile).
   If a record with that `id` already exists, keep the newer content only
   (update in place, no duplicates).
2. Delete the root-level `*-profile.json` file.
3. Do not bypass validation — keep `startups.json` parseable as strict JSON
   (it is read via `JSON.parse` by the server, Vercel build, and CLI).

## Why

`startups.json` is the single source of truth. The server
(`server.ts`), the CLI (`src/cli/index.ts`), the storage layer
(`src/pipelines/storage/transactional.ts`), prerender/sitemap scripts
(`scripts/prerender.mjs`, `api/sitemap.ts`), and Firestore sync
(`scripts/sync-json-to-firestore.mjs`, `vercel-build`) all read only this file.
Duplicate copies drift and cause stale/broken data.

## The `_meta` comment record

JSON has no comments. `startups.json` must remain strictly parseable, so the
rule is also documented **inside the file itself** via a reserved first element:

```json
{
  "id": "_meta",
  "name": "README...",
  "visibility": "admin_only",
  "schemaVersion": 1,
  "_comment": "..."
}
```

- It is **not a startup** — it is a file-level documentation placeholder.
- `visibility: "admin_only"` and `id: "_meta"` are the markers used to skip it.
- Keep it as element `[0]`. Do not remove it, and never treat it as real data.
- Every loader/sync path filters it out (see guard points below).

### Guard points (keep in sync if editing loaders)

Records with `id === "_meta"`, `_meta === true`, or
`visibility === "admin_only"` are skipped in:

- `server.ts` — `readStartups()` / `writeStartups()` (re-injects `_meta` on write)
- `src/pipelines/storage/transactional.ts` — `readStartups()` and both writers
- `src/cli/index.ts` — `runSync`
- `scripts/sync-json-to-firestore.mjs`
- `scripts/seed-firestore.cjs`
- `scripts/check-firebase.mjs`
- `scripts/prerender.mjs` — page + api-json loops (via `isPublicStartup`)
- `api/sitemap.ts`, `scripts/links.mjs`, `scripts/audit-links.mjs` — via the
  `admin_only` visibility check

## How to add/update a profile

1. Edit `startups.json` directly (append new records, or update an existing
   record's `profile`).
2. Run `node -e "JSON.parse(require('fs').readFileSync('startups.json','utf8'))"`
   to confirm the file still parses.
3. Run `npm run lint` (`tsc --noEmit`) after TypeScript changes.
4. Optionally run `node scripts/audit-links.mjs` to verify link integrity.