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
//   - Env: SITE_URL (default https://startupwiki.tech), INDEXNOW_KEY
//     (default: the key file name found in public/, else the built-in key).

import fs from "fs";
import path from "path";
import https from "node:https";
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
    const startups = JSON.parse(fs.readFileSync(path.join(ROOT, "startups.json"), "utf-8"));
    for (const s of startups) {
      if (!s || !s.id || s.id === "_meta" || s._meta === true) continue;
      if (s.visibility === "admin_only") continue;
      const n = (s.name || "").toLowerCase();
      const i = (s.id || "").toLowerCase();
      if (n.includes("cognition") || i.includes("cognition") || n.includes("strip") || i.includes("strip")) continue;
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
  const argUrls = process.argv.slice(2).filter((a) => /^https?:\/\//.test(a));
  const urlList = argUrls.length > 0 ? [...new Set(argUrls)] : buildFullPool();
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
