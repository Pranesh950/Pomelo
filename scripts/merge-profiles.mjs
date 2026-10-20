// Merge the 5 new profiles into startups.json (single source of truth), keeping _meta at [0].
// Skips records whose id already exists, and normalizes the record shape.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      'scripts/new-profiles/convex.json',
      'scripts/new-profiles/bun.json',
      'scripts/new-profiles/railway.json',
      'scripts/new-profiles/tavily.json',
      'scripts/new-profiles/fly-io.json',
    ];

const raw = readFileSync('startups.json', 'utf8');
const arr = JSON.parse(raw);
const existingIds = new Set(arr.map((s) => s.id));

let added = 0;
let updated = 0;
for (const f of files) {
  if (!existsSync(f)) { console.log(`SKIP (missing): ${f}`); continue; }
  const rec = JSON.parse(readFileSync(f, 'utf8'));
  // minimal shape validation
  const requiredTop = ['id', 'name', 'industry', 'schemaVersion', 'tagline', 'elevatorPitch', 'logoEmoji', 'websiteUrl', 'foundedYear', 'location', 'founders', 'lastUpdated', 'profile'];
  const missing = requiredTop.filter((k) => rec[k] === undefined);
  if (missing.length) throw new Error(`${f}: missing ${missing.join(', ')}`);
  const p = rec.profile;
  const requiredProfile = ['header', 'theTake', 'quickStats', 'about', 'latestSignal', 'fundingRounds', 'valuationHistory', 'keyFinancialMetrics', 'revenueStatus', 'capTableSummary', 'investorCards', 'roundByRound', 'notableAngels', 'products', 'pricingModel', 'integrationEcosystem', 'techStack', 'proprietaryTech', 'coreIP', 'differentiationFlags', 'marketSize', 'marketDrivers', 'competitiveMatrix', 'riskRegister', 'regulatoryEnvironment', 'leadership', 'boardOfDirectors', 'keyHiresDepartures', 'orgSizeByFunction', 'gtmMotion', 'targetCustomerSegments', 'distributionChannels', 'salesCycleSignal', 'knownCustomers', 'partnershipEcosystem', 'timeline', 'news', 'sources', 'jobs'];
  const missingP = requiredProfile.filter((k) => p[k] === undefined);
  if (missingP.length) throw new Error(`${f}: profile missing ${missingP.join(', ')}`);
  // header subfields
  const hdrRequired = ['logo', 'name', 'tagline', 'foundedYear', 'hq', 'employeeCount', 'website', 'stage'];
  const missingH = hdrRequired.filter((k) => p.header[k] === undefined);
  if (missingH.length) throw new Error(`${f}: header missing ${missingH.join(', ')}`);

  if (existingIds.has(rec.id)) {
    const idx = arr.findIndex((s) => s.id === rec.id);
    arr[idx] = rec;
    updated++;
    console.log(`UPDATED: ${rec.name} (${rec.id})`);
  } else {
    arr.push(rec);
    existingIds.add(rec.id);
    added++;
    console.log(`ADDED: ${rec.name} (${rec.id})`);
  }
}

writeFileSync('startups.json', JSON.stringify(arr, null, 2) + '\n');
console.log(`\nDone. ${added} added, ${updated} updated. Total records: ${arr.length}`);
