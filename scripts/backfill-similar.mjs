import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, "..", "startups.json");

console.log("Reading startups.json...");
const raw = readFileSync(DATA_FILE, "utf-8");
const startups = JSON.parse(raw);

console.log(`Loaded ${startups.length} startups.`);

function normalizeIndustry(ind) {
  return (ind || "").toLowerCase().trim();
}

function industriesOverlap(indA, indB) {
  if (!indA || !indB) return false;
  const a = normalizeIndustry(indA);
  const b = normalizeIndustry(indB);
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const aParts = a.split(/[&,]/).map(p => p.trim());
  const bParts = b.split(/[&,]/).map(p => p.trim());
  return aParts.some(ap => bParts.some(bp => ap.includes(bp) || bp.includes(ap)));
}

function findSimilar(all, currentName, currentIndustry, maxCount = 3) {
  const currentNameLower = (currentName || "").toLowerCase().trim();
  const candidates = [];

  for (const s of all) {
    const sName = (s.name || "").toLowerCase().trim();
    if (!sName || sName === currentNameLower) continue;
    if (!industriesOverlap(s.industry, currentIndustry)) continue;

    candidates.push({
      id: s.id,
      quality: s.profileQuality ?? 0,
    });
  }

  candidates.sort((a, b) => b.quality - a.quality);
  return candidates.slice(0, maxCount).map(c => c.id);
}

let updatedCount = 0;
let skippedCount = 0;

for (let i = 0; i < startups.length; i++) {
  const s = startups[i];
  const name = s.name || "";
  const industry = s.industry || "";

  if (!industry) {
    skippedCount++;
    continue;
  }

  const similarIds = findSimilar(startups, name, industry, 3);

  if (similarIds.length > 0) {
    // Check if already populated correctly
    const existing = s.similarStartupIds || [];
    const existingSorted = [...existing].sort().join(",");
    const newSorted = [...similarIds].sort().join(",");

    if (existingSorted !== newSorted) {
      s.similarStartupIds = similarIds;
      updatedCount++;
    } else {
      skippedCount++;
    }
  } else {
    // No similar found — set empty to mark as processed
    if (s.similarStartupIds !== undefined && s.similarStartupIds.length !== 0) {
      delete s.similarStartupIds;
      updatedCount++;
    } else {
      skippedCount++;
    }
  }
}

console.log(`Updated ${updatedCount} startups with similarStartupIds.`);
console.log(`Skipped ${skippedCount} startups (no change needed).`);

writeFileSync(DATA_FILE, JSON.stringify(startups, null, 2), "utf-8");
console.log("Saved updated startups.json ✓");
