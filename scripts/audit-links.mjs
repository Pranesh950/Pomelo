#!/usr/bin/env node
// Link-graph audit: runs after the prerender and FAILS the build if
//
//   1. any similarStartupIds entry (in data or on a prerendered page) points
//      at a startup that does not exist — the "Similar companies" bar would
//      render a 404 link, or
//   2. any prerendered startup page is an ORPHAN — i.e. the crawl graph of
//      static HTML pages has no inbound links to it.
//
// Usage: node scripts/audit-links.mjs [distDir] [--fix]
//   --fix: rewrite startups.json with pruned + backfilled similarStartupIds.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildLinkSets, SIMILAR_COUNT, isPublicStartup } from './links.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const FIX = args.includes('--fix');
const DIST = args.find(a => !a.startsWith('--')) || path.join(process.cwd(), 'dist');
const STARTUPS_JSON = path.join(process.cwd(), 'startups.json');

let failures = 0;

function fail(msg) {
  failures++;
  console.error(`  ✗ ${msg}`);
}

function warn(msg) {
  console.warn(`  ⚠ ${msg}`);
}

// ---------- Load data ----------

let startups = [];
try {
  startups = JSON.parse(fs.readFileSync(STARTUPS_JSON, 'utf-8'));
} catch (e) {
  console.error(`✗ Cannot read startups.json: ${e.message}`);
  process.exit(1);
}

const byId = new Map(startups.filter(s => s.id).map(s => [s.id, s]));

// ---------- 1. Dangling similarStartupIds in the data ----------

console.log('\n[1/3] Checking similarStartupIds in startups.json...');
let danglingIds = 0;
for (const s of startups) {
  // Non-public startups have no page, so their similar lists are irrelevant.
  if (!isPublicStartup(s)) continue;
  const ids = Array.isArray(s.similarStartupIds) ? s.similarStartupIds : [];
  for (const id of ids) {
    const target = byId.get(id);
    if (!target || !isPublicStartup(target)) {
      fail(`${s.id}: similarStartupIds references missing/non-public startup "${id}"`);
      danglingIds++;
    } else if (id === s.id) {
      fail(`${s.id}: similarStartupIds references itself`);
      danglingIds++;
    }
  }
}
if (danglingIds === 0) console.log('  ✓ No dangling similarStartupIds in data.');

// ---------- 2. Prerendered pages exist for every startup ----------

console.log('\n[2/3] Checking prerendered pages in dist/...');
const startupDir = path.join(DIST, 'startup');
const missingPages = [];
for (const s of startups) {
  // Only public startups are supposed to have pages.
  if (!isPublicStartup(s)) continue;
  const page = path.join(startupDir, encodeURIComponent(s.id), 'index.html');
  if (!fs.existsSync(page)) missingPages.push(s.id);
}
if (missingPages.length > 0) {
  fail(`${missingPages.length} startup(s) have no prerendered page: ${missingPages.slice(0, 10).join(', ')}${missingPages.length > 10 ? ' …' : ''}`);
} else {
  console.log(`  ✓ All ${byId.size} startup pages prerendered.`);
}

// ---------- 3. Orphan pages in the crawl graph ----------

// Simulate a crawler over the static HTML in dist/: start from the homepage,
// follow <a href> links that stay on-site, and verify every prerendered
// startup page is reachable. This catches real orphans (no inbound links),
// regardless of which page should have linked to them.

console.log('\n[3/3] Crawling static HTML for orphan startup pages...');

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.name === 'index.html') yield full;
  }
}

const SITE_URL = process.env.SITE_URL || 'https://startupwiki.tech';

function extractLinks(html, baseUrl) {
  const links = new Set();
  const re = /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    let href = m[1].trim();
    if (!href || href.startsWith('#') || /^(mailto|javascript|tel):/i.test(href)) continue;
    try {
      const u = new URL(href, baseUrl);
      if (u.origin !== new URL(SITE_URL).origin) continue;
      let p = u.pathname;
      if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
      if (p.endsWith('/index.html')) p = p.replace(/\/index\.html$/, '') || '/';
      links.add(p);
    } catch {
      // relative href with weird syntax — resolve against base path
      if (href.startsWith('/')) links.add(href.replace(/\/$/, '') || '/');
    }
  }
  return links;
}

// Crawl graph nodes: every prerendered index.html
const pages = new Map(); // path -> Set<path> outbound links
for (const file of walk(DIST)) {
  const rel = '/' + path.relative(DIST, file).split(path.sep).join('/');
  const urlPath = rel.replace(/\/index\.html$/, '') || '/';
  const html = fs.readFileSync(file, 'utf-8');
  pages.set(urlPath, extractLinks(html, SITE_URL + urlPath));
}

// BFS from the homepage, following only links that resolve to known pages
const queue = ['/'];
const visited = new Set(['/']);
while (queue.length > 0) {
  const cur = queue.shift();
  const out = pages.get(cur) || new Set();
  for (const next of out) {
    if (!visited.has(next) && pages.has(next)) {
      visited.add(next);
      queue.push(next);
    }
  }
}

const orphanStartupPages = [];
for (const s of startups) {
  if (!isPublicStartup(s)) continue;
  const pagePath = `/startup/${encodeURIComponent(s.id)}`;
  if (pages.has(pagePath) && !visited.has(pagePath)) {
    orphanStartupPages.push(s.id);
  }
}

if (orphanStartupPages.length > 0) {
  fail(`${orphanStartupPages.length} ORPHAN startup page(s) — no crawlable inbound links: ${orphanStartupPages.slice(0, 10).join(', ')}${orphanStartupPages.length > 10 ? ' …' : ''}`);
} else {
  console.log(`  ✓ No orphan startup pages — all ${byId.size} reachable via static links.`);
}

// ---------- 3b. Internal links that resolve to nothing ----------

// Every on-site <a href> above is a link the site publishes about itself. If it
// has no prerendered page and no file behind it, that is a 404 — so one bad
// href in a shared template or content file becomes hundreds of broken links.
// Routes the SPA owns are exempt: they are rendered client-side from the URL.
const SPA_ONLY_ROUTES = [/^\/admin$/, /^\/launch\/[^/]+$/];
function isStaticFile(urlPath) {
  return fs.existsSync(path.join(DIST, urlPath.replace(/^\//, '')));
}

const brokenTargets = new Map(); // urlPath -> number of pages linking to it
for (const [from, out] of pages) {
  for (const href of out) {
    if (pages.has(href) || isStaticFile(href)) continue;
    if (href.startsWith('/api/')) continue;
    if (SPA_ONLY_ROUTES.some((re) => re.test(href))) continue;
    brokenTargets.set(href, (brokenTargets.get(href) || 0) + 1);
  }
}

if (brokenTargets.size > 0) {
  const sample = [...brokenTargets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([href, n]) => `${href} (linked from ${n} page${n === 1 ? '' : 's'})`)
    .join(', ');
  fail(`${brokenTargets.size} internal link target(s) have no page and no file: ${sample}${brokenTargets.size > 10 ? ' …' : ''}`);
} else {
  console.log('  ✓ No internal links to missing pages.');
}

// Reachability of the safety-net pages
for (const p of ['/startups', '/blog', '/about']) {
  if (pages.has(p) && !visited.has(p)) warn(`Safety-net page ${p} is not reachable from / (add it to the homepage noscript).`);
}

// ---------- 4. Data sanity: every startup has a usable similar set ----------

console.log('\n[4/4] Checking similar-set coverage (validated + backfilled)...');
const sets = buildLinkSets(startups, null);
let thin = 0;
for (const [id, similar] of sets) {
  if (similar.length < 2) {
    warn(`${id}: only ${similar.length} similar link(s) available`);
    thin++;
  }
}
if (thin === 0) {
  console.log(`  ✓ Every startup has at least 2 similar links (target ${SIMILAR_COUNT}).`);
}

// ---------- Optional --fix: write back the validated/backfilled ids ----------

if (FIX) {
  let changed = 0;
  for (const s of startups) {
    if (!s.id) continue;
    const next = sets.get(s.id) || [];
    const prev = Array.isArray(s.similarStartupIds) ? s.similarStartupIds : [];
    if (JSON.stringify([...prev].sort()) !== JSON.stringify([...next].sort())) {
      if (next.length > 0) s.similarStartupIds = next;
      else delete s.similarStartupIds;
      changed++;
    }
  }
  if (changed > 0) {
    fs.writeFileSync(STARTUPS_JSON, JSON.stringify(startups, null, 2), 'utf-8');
    console.log(`\n--fix: rewrote similarStartupIds for ${changed} startups in startups.json.`);
  } else {
    console.log('\n--fix: startups.json already consistent.');
  }
}

// ---------- Summary ----------

console.log('');
if (failures > 0) {
  console.error(`✗ Link audit FAILED with ${failures} problem(s).`);
  process.exit(1);
} else {
  console.log('✓ Link audit passed: no dangling similar links, no orphan startup pages.');
}
