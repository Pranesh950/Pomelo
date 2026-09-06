// Backfills startups.json with validated + backfilled similarStartupIds.
// Delegates to scripts/links.mjs so the data, the prerender, and the
// audit all share one implementation. Prerender already computes this
// on the fly — run this to persist the sets into the JSON data file.
//
// Usage: node scripts/backfill-similar.mjs

import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildLinkSets } from "./links.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, "..", "startups.json");

console.log("Reading startups.json...");
const startups = JSON.parse(readFileSync(DATA_FILE, "utf-8"));
console.log(`Loaded ${startups.length} startups.`);

const sets = buildLinkSets(startups, null);

let updatedCount = 0;
let skippedCount = 0;

for (const s of startups) {
  if (!s.id) continue;
  const next = sets.get(s.id) || [];
  const existing = Array.isArray(s.similarStartupIds) ? s.similarStartupIds : [];

  const same =
    [...existing].sort().join(",") === [...next].sort().join(",") &&
    existing.length === next.length;

  if (!same) {
    if (next.length > 0) s.similarStartupIds = next;
    else delete s.similarStartupIds;
    updatedCount++;
  } else {
    skippedCount++;
  }
}

console.log(`Updated ${updatedCount} startups with similarStartupIds.`);
console.log(`Skipped ${skippedCount} startups (no change needed).`);

writeFileSync(DATA_FILE, JSON.stringify(startups, null, 2), "utf-8");
console.log("Saved updated startups.json ✓");
