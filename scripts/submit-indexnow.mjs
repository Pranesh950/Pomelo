#!/usr/bin/env node
// IndexNow submission: notifies Bing/Yandex about new/updated URLs so the
// "Changed pages not submitted to IndexNow" audit flag stays clear.
//
// Verification: the key file public/<KEY>.txt is served from the site root
// (Vite copies public/ -> dist/ on build; /api + rewrites don't intercept it).
//
// Usage:
//   node scripts/submit-indexnow.mjs [url...]
//   - With explicit URLs: submits just those.
//   - Without args: submits every public URL (core + categories + startups + blog).
//   - --dry-run: print what would be submitted, send nothing.
//   - --changed [base]: submit only the URLs this branch changed, derived from
//     `git diff --name-only <base>`. `base` defaults to $INDEXNOW_BASE, else
//     HEAD~1 (i.e. the commit being deployed). This is the mode that clears the
//     "changed pages not submitted to IndexNow" audit flag without re-pinging
//     the whole directory on every deploy.
//   - Env: SITE_URL (default https://startupwiki.tech), INDEXNOW_KEY
//     (default: the key file name found in public/, else the built-in key).

import fs from "fs";
import path from "path";
import https from "node:https";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

const SITE_URL = (process.env.SITE_URL || "https://startupwiki.tech").replace(/\/+$/, "");
const HOST = new URL(SITE_URL).hostname;

function resolveKey() {
  if (process.env.INDEXNOW_KEY && process.env.INDEXNOW_KEY.trim()) {
    return process.env.INDEXNOW_KEY.trim();
  }
  // Discover the key from public/<32-hex>.txt (IndexNow key format)
  if (fs.existsSync(PUBLIC_DIR)) {
    for (const f of fs.readdirSync(PUBLIC_DIR)) {
      if (/^[a-f0-9]{32}\.txt$/i.test(f)) {
        const content = fs.readFileSync(path.join(PUBLIC_DIR, f), "utf-8").trim();
        if (content) return content;
      }
    }
  }
  throw new Error("IndexNow key not found: set INDEXNOW_KEY or add public/<key>.txt");
}

const CATEGORY_SLUGS = [
  "ai-machine-learning",
  "cloud-infrastructure",
  "developer-tools",
  "biotech-life-sciences",
  "aerospace-defense",
  "robotics-automation",
  "fintech",
  "cybersecurity",
  "hr-productivity",
  "creative-design-tools",
  "cleantech-climate",
  "quantum-computing",
];

// Public-visibility filter — mirrors `isPublicStartup()` in scripts/links.mjs so
// we never submit a URL that has no page (and so never train IndexNow to send
// crawlers at a 404).
function isPublicProfile(s) {
  if (!s || !s.id || s.id === "_meta" || s._meta === true) return false;
  if (s.visibility === "admin_only") return false;
  const n = (s.name || "").toLowerCase();
  const i = (s.id || "").toLowerCase();
  const isStrip = n === "strip" || i === "strip" || n.includes("stripchat") || i.includes("stripchat");
  return !(n.includes("cognition") || i.includes("cognition") || isStrip);
}

function readStartups() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "startups.json"), "utf-8"));
}

// Blog slug for a content file: front-matter `slug:` wins, filename is the fallback.
function postSlug(file) {
  try {
    const raw = fs.readFileSync(path.join(ROOT, file), "utf-8");
    const fromFrontMatter = raw.match(/^slug:\s*["']?([^"'\n]+)/m)?.[1]?.trim();
    if (fromFrontMatter) return fromFrontMatter;
  } catch {}
  return path.basename(file).replace(/\.mdx?$/, "");
}

function buildFullPool() {
  const urls = new Set([
    `${SITE_URL}/`,
    `${SITE_URL}/about`,
    `${SITE_URL}/api-docs`,
    `${SITE_URL}/blog`,
    `${SITE_URL}/startups`,
    `${SITE_URL}/launch`,
  ]);
  for (const slug of CATEGORY_SLUGS) urls.add(`${SITE_URL}/category/${slug}`);
  try {
    const startups = readStartups();
    for (const s of startups) {
      if (!isPublicProfile(s)) continue;
      urls.add(`${SITE_URL}/startup/${encodeURIComponent(s.id)}`);
    }
  } catch (e) {
    console.warn(`[IndexNow] Could not read startups.json: ${e.message}`);
  }
  try {
    const postsDir = path.join(ROOT, "content", "posts");
    if (fs.existsSync(postsDir)) {
      for (const f of fs.readdirSync(postsDir).filter((f) => f.endsWith(".md") || f.endsWith(".mdx"))) {
        const raw = fs.readFileSync(path.join(postsDir, f), "utf-8");
        if (/^draft:\s*true/m.test(raw)) continue;
        const slug = raw.match(/^slug:\s*["']?([^"'\n]+)/m)?.[1]?.trim() || f.replace(/\.mdx?$/, "");
        if (slug) urls.add(`${SITE_URL}/blog/${slug}`);
      }
    }
  } catch {}
  return [...urls];
}

// URLs whose rendered output a changed file affects.
//
//   content/posts/<file>.md  -> that post's page
//   startups.json            -> every profile whose record changed (diffed
//                               against the base commit, not just mtime)
//   index.html, src/App.tsx, src/components/**, src/home-*.json
//                            -> the two index pages that compose them
//
// Build-only files (scripts/, api/, vercel.json) render nothing a crawler can
// read, so they map to no URL.
const SITEWIDE_SOURCES = /^(index\.html|src\/App\.tsx|src\/components\/.*|src\/home-[^/]+\.json)$/;

function changedStartupUrls(base) {
  let before;
  try {
    before = JSON.parse(execFileSync("git", ["show", `${base}:startups.json`], {
      cwd: ROOT,
      encoding: "utf-8",
      maxBuffer: 256 * 1024 * 1024,
    }));
  } catch (e) {
    throw new Error(`Cannot read startups.json at ${base}: ${e.message}`);
  }
  const beforeById = new Map(before.map((s) => [s && s.id, s]));
  const urls = [];
  for (const s of readStartups()) {
    if (!isPublicProfile(s)) continue;
    const prev = beforeById.get(s.id);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(s)) {
      urls.push(`${SITE_URL}/startup/${encodeURIComponent(s.id)}`);
    }
  }
  return urls;
}

function buildChangedPool(base) {
  let files;
  try {
    files = execFileSync("git", ["diff", "--name-only", "--diff-filter=ACMR", base, "--"], {
      cwd: ROOT,
      encoding: "utf-8",
    })
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean);
  } catch (e) {
    throw new Error(`git diff against ${base} failed: ${e.message}`);
  }

  const urls = new Set();
  let startupsChanged = false;
  for (const file of files) {
    if (file === "startups.json") {
      startupsChanged = true;
    } else if (/^content\/posts\/.+\.mdx?$/.test(file)) {
      urls.add(`${SITE_URL}/blog/${postSlug(file)}`);
    } else if (SITEWIDE_SOURCES.test(file)) {
      urls.add(`${SITE_URL}/`);
      urls.add(`${SITE_URL}/startups`);
    }
  }
  if (startupsChanged) {
    for (const url of changedStartupUrls(base)) urls.add(url);
  }
  return { urls: [...urls], files: files.length };
}

function postJson(hostname, reqPath, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = https.request(
      { hostname, path: reqPath, method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, data }));
      }
    );
    req.on("error", reject);
    req.setTimeout(20000, () => req.destroy(new Error("timeout")));
    req.write(body);
    req.end();
  });
}

async function main() {
  const key = resolveKey();
  const args = process.argv.slice(2);
  const changed = args.includes("--changed");
  const argUrls = args.filter((a) => /^https?:\/\//.test(a));

  let urlList;
  if (argUrls.length > 0) {
    urlList = [...new Set(argUrls)];
  } else if (changed) {
    const base = process.env.INDEXNOW_BASE || args.find((a) => !a.startsWith("--") && !/^https?:/.test(a)) || "HEAD~1";
    const result = buildChangedPool(base);
    urlList = result.urls;
    console.log(`[IndexNow] --changed vs ${base}: ${result.files} changed file(s), ${urlList.length} affected URL(s)`);
    if (urlList.length === 0) {
      console.log("[IndexNow] Nothing to submit.");
      return;
    }
  } else {
    urlList = buildFullPool();
  }
  if (args.includes("--dry-run")) {
    console.log(`[IndexNow] --dry-run: would submit ${urlList.length} URL(s):`);
    for (const url of urlList) console.log(`  ${url}`);
    return;
  }

  console.log(`[IndexNow] Submitting ${urlList.length} URL(s) for host ${HOST}`);

  // IndexNow allows up to 10k URLs per request; keep batches small and safe.
  const BATCH = 1000;
  const endpoints = [
    { hostname: "www.bing.com", path: "/indexnow" },
    { hostname: "yandex.com", path: "/indexnow" },
  ];
  let failures = 0;
  for (let i = 0; i < urlList.length; i += BATCH) {
    const batch = urlList.slice(i, i + BATCH);
    const payload = { host: HOST, key, keyLocation: `${SITE_URL}/${key}.txt`, urlList: batch };
    for (const ep of endpoints) {
      try {
        const res = await postJson(ep.hostname, ep.path, payload);
        if (res.status === 200 || res.status === 202) {
          console.log(`[IndexNow] OK ${ep.hostname} batch ${i / BATCH + 1} (${batch.length} urls, HTTP ${res.status})`);
        } else {
          failures++;
          console.error(`[IndexNow] FAIL ${ep.hostname} batch ${i / BATCH + 1}: HTTP ${res.status} ${res.data.slice(0, 200)}`);
        }
      } catch (e) {
        failures++;
        console.error(`[IndexNow] ERROR ${ep.hostname} batch ${i / BATCH + 1}: ${e.message}`);
      }
    }
  }
  if (failures > 0) {
    console.error(`[IndexNow] Done with ${failures} failed request(s).`);
    process.exit(1);
  }
  console.log("[IndexNow] All submissions accepted.");
}

main().catch((err) => {
  console.error(`[IndexNow] ${err.message}`);
  process.exit(1);
});
