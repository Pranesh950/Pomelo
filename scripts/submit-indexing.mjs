import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

const SERVICE_ACCOUNT_PATH =
  process.env.INDEXING_SERVICE_ACCOUNT ||
  path.join(ROOT, "startupwiki-bf552-c0763b4e95a6.json");
const SITE_URL = (process.env.SITE_URL || "https://startupwiki.tech").replace(/\/+$/, "");
const GSC_SITE_URL =
  process.env.GSC_SITE_URL || `sc-domain:${new URL(SITE_URL).hostname}`;
const MAX_SUBMIT = parseInt(process.env.MAX_SUBMIT || "30", 10);

const INDEXING_SCOPE = "https://www.googleapis.com/auth/indexing";
const WEBMASTERS_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const STATE_PATH = path.join(ROOT, "scripts", "indexing-state.json");
const RE_NOTIFY_MS = parseInt(process.env.RE_NOTIFY_HOURS || "144", 10) * 3600 * 1000;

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

function httpsRequest(method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      u,
      {
        method,
        headers: { "Content-Type": "application/json", ...headers },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let parsed = data;
          try {
            parsed = JSON.parse(data);
          } catch {
            /* keep raw text */
          }
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(typeof body === "string" ? body : JSON.stringify(body));
    req.end();
  });
}

async function getAccessToken(scope) {
  const sa = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
  const now = Math.floor(Date.now() / 1000);
  const claims = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope,
      aud: sa.token_uri,
      iat: now,
      exp: now + 3600,
    })
  ).toString("base64url");
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const signature = crypto
    .sign("RSA-SHA256", Buffer.from(`${header}.${claims}`), sa.private_key)
    .toString("base64url");
  const jwt = `${header}.${claims}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: jwt,
  }).toString();

  const res = await new Promise((resolve, reject) => {
    const req = https.request(
      sa.token_uri,
      { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } },
      (r) => {
        let d = "";
        r.on("data", (c) => (d += c));
        r.on("end", () => resolve(JSON.parse(d)));
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
  if (!res.access_token) throw new Error(`Failed to get access token: ${res.error || JSON.stringify(res)}`);
  return res.access_token;
}

async function isIndexed(token, url) {
  const res = await httpsRequest(
    "POST",
    "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
    { inspectionUrl: url, siteUrl: GSC_SITE_URL },
    { Authorization: `Bearer ${token}` }
  );
  if (res.status !== 200) {
    throw new Error(`urlInspection ${res.status}: ${JSON.stringify(res.data?.error || res.data)}`);
  }
  const verdict = res.data?.inspectionResult?.indexStatusResult?.verdict;
  const coverage = res.data?.inspectionResult?.indexStatusResult?.coverageState;
  return { indexed: verdict === "INDEXING_STATE_VERDICT_OK", coverage, verdict };
}

async function publish(token, url) {
  const res = await httpsRequest(
    "POST",
    "https://indexing.googleapis.com/v3/urlNotifications:publish",
    { url, type: "URL_UPDATED" },
    { Authorization: `Bearer ${token}` }
  );
  if (res.status !== 200) {
    throw new Error(`publish ${res.status}: ${JSON.stringify(res.data?.error || res.data)}`);
  }
  return res.data?.urlNotificationMetadata?.urlNotification?.notifyTime;
}

function buildPool() {
  const pool = [];
  pool.push({ url: `${SITE_URL}/`, kind: "core" });
  for (const slug of CATEGORY_SLUGS) {
    pool.push({ url: `${SITE_URL}/category/${slug}`, kind: "category" });
  }
  const startups = JSON.parse(fs.readFileSync(path.join(ROOT, "startups.json"), "utf-8"));
  for (const s of startups) {
    if (s && (s._meta === true || s.id === "_meta")) continue;
    if (!s || !s.id) continue;
    if (s.visibility === "admin_only") continue;
    pool.push({ url: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`, kind: "startup" });
  }
  return pool;
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

async function main() {
  const token = await getAccessToken(INDEXING_SCOPE);
  const siteToken = await getAccessToken(WEBMASTERS_SCOPE);

  const pool = buildPool();
  const state = loadState();
  console.log(`Candidates: ${pool.length} | limit: ${MAX_SUBMIT}`);

  let submitted = 0;
  let skippedRecent = 0;
  let skippedIndexed = 0;
  let errors = 0;
  let inspectionsAvailable = true;

  for (const item of pool) {
    if (submitted >= MAX_SUBMIT) break;
    const url = item.url;
    try {
      const prev = state[url];
      if (prev && Date.now() - prev.lastNotifiedAt < RE_NOTIFY_MS) {
        skippedRecent++;
        console.log(`[skip recently notified] ${url} (${new Date(prev.lastNotifiedAt).toISOString()})`);
        continue;
      }
      if (inspectionsAvailable) {
        try {
          const insp = await isIndexed(siteToken, url);
          if (insp.indexed) {
            skippedIndexed++;
            console.log(`[skip already indexed] ${url} (${insp.coverage})`);
            continue;
          }
        } catch (err) {
          inspectionsAvailable = false;
          console.warn(`[inspection disabled, falling back to submit-without-check]: ${err.message}`);
        }
      }
      const notifyTime = await publish(token, url);
      submitted++;
      state[url] = { lastNotifiedAt: Date.now(), notifiedAt: notifyTime || new Date().toISOString() };
      saveState(state);
      console.log(`[SUBMITTED ${submitted}/${MAX_SUBMIT}] ${url}`);
    } catch (err) {
      errors++;
      console.error(`[ERROR] ${url}: ${err.message}`);
    }
  }

  console.log(
    `\nDone. submitted=${submitted}, recentlyNotified=${skippedRecent}, alreadyIndexed=${skippedIndexed}, errors=${errors}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});