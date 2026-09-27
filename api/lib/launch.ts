// Shared launch-board logic for standalone Vercel functions.
// Mirrors the launch routes in server.ts but keeps dependencies light
// (built-ins only + optional firebase-admin) so each function builds and
// deploys the same way api/sitemap.ts does — no dependency on the Express
// bundle. HTML reading is intentionally dependency-free: cheerio 1.x pulls in
// undici 7, which requires Node >= 20.18, and Vercel functions can still run
// on Node 18 — a top-level cheerio import would crash every launch endpoint
// there. The tag/attribute scanners below are sufficient for badge
// verification, safety scanning and meta-tag reads.
import path from "path";
import fs from "fs";
import os from "os";
import crypto from "crypto";
// Dependency-free pure module (no npm imports), so it does not drag the
// Express bundle into the standalone function — see the note above.
import { isBoardLaunch, rankLaunches } from "../../src/launch-ranking.js";

const LAUNCH_COLLECTION = "launches";
const LAUNCH_BADGE_URL = "https://startupwiki.tech/badges/featured-on-startupwiki.svg";
const MAX_LAUNCH_TEXT = 300;
const MAX_LAUNCH_GALLERY = 5;
const AHREFS_API_KEY = process.env.AHREFS_API_KEY || "bn5xBy3GY1LaaNpOJFEQPNDotyBh-w_zyGBTBUIO";

// Vercel functions run on a read-only filesystem (except /tmp), so the local
// JSON fallback has to go to the OS temp dir there. Never throw at module
// scope — a crash here takes down every launch endpoint.
const IS_SERVERLESS = !!process.env.VERCEL;
const DATA_DIR = IS_SERVERLESS ? os.tmpdir() : process.cwd();
const LAUNCHES_FILE = path.join(DATA_DIR, "launches.json");

// Submitted images are stored inline in the launch document: this deployment
// has no object storage, so Firestore *is* the image store. Firestore caps a
// document at 1 MiB, and the browser downscales to these budgets before
// submitting (see src/launch-images.ts — keep the two in step).
export const MAX_INLINE_IMAGE_CHARS = 140_000; // per image, base64 characters
const MAX_LAUNCH_IMAGE_CHARS = 700_000; // logo + gallery, all images together
const MAX_IMAGE_URL_CHARS = 2_048;

/**
 * Follow redirects on an image URL and return the final URL.
 * Many startup websites serve images via CDNs that redirect
 * (e.g. http→https, domain moves, CDN migrations). Storing the
 * redirected URL means the image src on our pages points to a
 * working, non-redirecting URL — avoiding "page has redirected image" flags.
 */
export async function resolveImageUrl(imageUrl: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(imageUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "StartupWiki Image Resolve/1.0" },
    });
    clearTimeout(timeout);
    if (response.ok) {
      const finalUrl = response.url;
      // Only return the resolved URL if it actually changed (avoids
      // unnecessary work when the URL is already final).
      if (finalUrl !== imageUrl) {
        return finalUrl;
      }
    }
  } catch {
    // If we can't resolve, fall back to the original URL
  }
  return imageUrl;
}

export function normalizeLaunchUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length > 512) return null;
  try {
    const url = new URL(value.trim());
    const hostname = url.hostname.toLowerCase();
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (hostname === "localhost" || hostname === "metadata.google.internal" ||
        hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname === "::1" ||
        /^10\./.test(hostname) || /^192\.168\./.test(hostname) ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname)) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

// Parse the attributes of a single HTML open tag (`<a href="x" rel="y">`,
// `<img src="..." />`, ...) into a lowercased-name -> value map. Handles
// double quotes, single quotes, unquoted values and extra whitespace.
function parseTagAttrs(tagText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z][^\s=/>]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g;
  let match;
  while ((match = attrRe.exec(tagText)) !== null) {
    const name = match[1].toLowerCase();
    if (!name) continue;
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (!(name in attrs)) attrs[name] = value;
  }
  return attrs;
}

// Best-effort readable text from raw HTML — enough for the launch safety scan
// and AI autofill context, without pulling in an HTML parser dependency.
function htmlToText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, " ")
    .replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchLaunchPage(websiteUrl: string): Promise<{ html: string; text: string; finalUrl: string }> {
  // Raw fetch + lightweight tag scanning. A browser (Playwright) is not
  // available inside Vercel functions, so client-side-rendered SPAs need the
  // badge in static HTML.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(websiteUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "StartupWiki Launch Verification/1.0" },
      redirect: "follow",
    });
    if (!response.ok) throw new Error(`Website returned ${response.status}`);
    const html = (await response.text()).slice(0, 2_000_000);
    return { html, text: htmlToText(html), finalUrl: response.url || websiteUrl };
  } finally {
    clearTimeout(timeout);
  }
}

function launchHostnameWithoutWww(value: string): string {
  return value.toLowerCase().replace(/^www\./, "");
}

function isLaunchBoardLink(href: string | undefined, baseUrl: string): boolean {
  if (!href) return false;
  try {
    const url = new URL(href, baseUrl);
    if (launchHostnameWithoutWww(url.hostname) !== "startupwiki.tech") return false;
    const pathname = url.pathname.toLowerCase();
    return pathname === "/launch" || pathname.startsWith("/launch/");
  } catch {
    return false;
  }
}

function isStartupWikiBadgeImage(src: string | undefined, baseUrl: string): boolean {
  if (!src) return false;
  try {
    const url = new URL(src, baseUrl);
    if (launchHostnameWithoutWww(url.hostname) !== "startupwiki.tech") return false;
    return /\/featured-on-startupwiki[^/]*\.svg$/.test(url.pathname.toLowerCase());
  } catch {
    return false;
  }
}

export function hasLaunchBadge(page: { html: string; finalUrl: string }): boolean {
  const html = page.html;
  const anchorRe = /<a\b[^>]*>/gi;
  let anchor;
  while ((anchor = anchorRe.exec(html)) !== null) {
    const attrs = parseTagAttrs(anchor[0]);
    const rel = (attrs.rel || "").toLowerCase().split(/\s+/);
    if (rel.includes("nofollow") || rel.includes("ugc")) continue;
    if (!isLaunchBoardLink(attrs.href, page.finalUrl)) continue;
    // HTML forbids nested anchors, so the badge image (if any) sits between
    // this <a ...> and its matching </a>.
    const after = html.slice(anchor.index + anchor[0].length);
    const end = after.search(/<\/a/i);
    if (end === -1) continue;
    const inner = after.slice(0, end);
    const imgRe = /<img\b[^>]*>/gi;
    let img;
    while ((img = imgRe.exec(inner)) !== null) {
      const imgAttrs = parseTagAttrs(img[0]);
      if (isStartupWikiBadgeImage(imgAttrs.src, page.finalUrl)) return true;
    }
  }
  return false;
}

function launchRootDomain(websiteUrl: string): string {
  try {
    return new URL(websiteUrl).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export async function getAhrefsDomainRating(websiteUrl: string): Promise<number | null> {
  const target = launchRootDomain(websiteUrl);
  if (!target) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const url = `https://api.ahrefs.com/v3/public/domain-rating-free?target=${encodeURIComponent(target)}&output=json`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${AHREFS_API_KEY}`, Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = await response.json();
    const domainRating = data?.domain_rating?.domain_rating;
    return typeof domainRating === "number" ? domainRating : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

const LAUNCH_BLOCK_PATTERNS = [
  /\b(child sexual abuse|sexual exploitation|pornograph|xxx|hardcore porn|sex cam|escort service)\b/i,
  /\b(online casino|casino game|sportsbook|sports betting|betting site|slot machine|poker room|roulette|blackjack|wagering)\b/i,
  /\b(bet now|place your bet|real money gambling|crypto casino|gambling platform)\b/i,
];

export function findLaunchSafetyIssue(values: unknown[]): string | null {
  const content = values.filter((value): value is string => typeof value === "string").join(" ");
  if (LAUNCH_BLOCK_PATTERNS.some((pattern) => pattern.test(content))) {
    return "Launches involving adult sexual content or gambling are not eligible for the public board.";
  }
  return null;
}

// A submitted image is either an inline data URL (an uploaded file, already
// downscaled by the browser) or an absolute https URL (a logo or screenshot the
// submitter's site already hosts). Anything else — most importantly a relative
// path like the old `/uploads/...` references — is dropped: those URLs exist
// only on a dev machine and rendered as broken images in production.
export function launchImageReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.startsWith("data:image/")) return value.length <= MAX_INLINE_IMAGE_CHARS ? value : null;
  if (/^https?:\/\//i.test(value)) return value.length <= MAX_IMAGE_URL_CHARS ? value : null;
  return null;
}

function launchErrMsg(error: unknown): string {
  if (error instanceof Error) return error.message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

// Service-account credentials for the launch endpoints. Local dev keeps them in
// firebase-service-account.json; on Vercel that file is gitignored and never
// deployed, so the same JSON has to arrive through FIREBASE_SERVICE_ACCOUNT_JSON
// (raw or base64) — the convention scripts/sync-json-to-firestore.mjs already
// uses. Returns null when nothing is configured so callers fall back to the
// local JSON file instead of hanging ~10s on credential discovery.
function loadServiceAccount(): any | null {
  try {
    const saPath = path.join(process.cwd(), "firebase-service-account.json");
    if (fs.existsSync(saPath)) return JSON.parse(fs.readFileSync(saPath, "utf-8"));
  } catch { /* unreadable file — fall through to the env var */ }
  const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (envJson && envJson.trim()) {
    // A value that parses to a string is JSON wrapped in extra quotes (or
    // base64 of that) — unwrap it instead of handing a string to cert().
    const unwrap = (parsed: any) => (typeof parsed === "string" ? JSON.parse(parsed) : parsed);
    try {
      return unwrap(JSON.parse(envJson));
    } catch {
      try {
        return unwrap(JSON.parse(Buffer.from(envJson, "base64").toString("utf-8")));
      } catch {
        console.warn("[Launches] FIREBASE_SERVICE_ACCOUNT_JSON is neither valid JSON nor base64-encoded JSON.");
      }
    }
  }
  return null;
}

// True when a write actually survives a cold start: either Firestore is
// reachable, or we are running somewhere with a real disk (local dev). On
// serverless without credentials the only fallback is /tmp, which is per
// instance — that is the path that used to swallow submissions.
function hasDurableLaunchStorage(): boolean {
  return !!loadServiceAccount() || !!process.env.GOOGLE_APPLICATION_CREDENTIALS || !IS_SERVERLESS;
}

// Firestore's settings() may be called only once per instance — every later
// call throws "Firestore has already been initialized". Calling it on each
// request used to make this function return null from the second request on a
// warm instance onward, which silently dropped every later write into /tmp.
const configuredDatabases = new WeakSet<any>();

export async function getFirestoreDb(): Promise<any | null> {
  try {
    // Without credentials, attempting Firestore on serverless hangs on
    // credential discovery before failing — skip it and write to the local
    // JSON fallback so endpoints respond instantly.
    const serviceAccount = loadServiceAccount();
    if (!serviceAccount && !process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
    const { getApps, initializeApp, cert } = await import("firebase-admin/app");
    if (getApps().length === 0) {
      if (serviceAccount) {
        initializeApp({ credential: cert(serviceAccount) });
      } else {
        initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "startupwiki-bf552" });
      }
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    const db = getFirestore();
    if (!configuredDatabases.has(db)) {
      try {
        db.settings({ ignoreUndefinedProperties: true });
      } catch {
        // Already initialized with settings we can no longer change — the
        // instance is still usable, so keep going instead of falling back.
      }
      configuredDatabases.add(db);
    }
    return db;
  } catch (error) {
    console.warn("[Launches] Firestore unavailable:", launchErrMsg(error));
    return null;
  }
}

async function readLaunches(): Promise<any[]> {
  const firestoreDb = await getFirestoreDb();
  if (firestoreDb) {
    try {
      const snapshot = await firestoreDb.collection(LAUNCH_COLLECTION).get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.warn("[Launches] Firestore read failed, using local fallback:", launchErrMsg(error));
    }
  }
  try {
    if (fs.existsSync(LAUNCHES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LAUNCHES_FILE, "utf-8"));
      return Array.isArray(parsed) ? parsed : [];
    }
    return [];
  } catch {
    return [];
  }
}

async function writeLaunch(record: any): Promise<void> {
  const firestoreDb = await getFirestoreDb();
  if (firestoreDb) {
    try {
      await firestoreDb.collection(LAUNCH_COLLECTION).doc(record.id).set(record);
      return;
    } catch (error) {
      console.warn("[Launches] Firestore write failed:", launchErrMsg(error));
      // Reject the submission rather than "succeeding" into /tmp and losing the
      // launch the moment a different instance answers the next request.
      if (IS_SERVERLESS) throw error;
    }
  } else if (IS_SERVERLESS) {
    // Same rule when Firestore is unreachable at all: on serverless the only
    // fallback is per-instance /tmp storage that vanishes on the next cold
    // start. Refuse loudly instead of pretending the launch was saved.
    throw new Error("Firestore is unavailable; refusing to store the launch in ephemeral storage.");
  }
  try {
    const records = await readLaunches();
    const next = records.filter((item: any) => item.id !== record.id);
    next.unshift(record);
    fs.writeFileSync(LAUNCHES_FILE, JSON.stringify(next, null, 2), "utf-8");
  } catch (error) {
    console.warn("[Launches] Local write failed:", launchErrMsg(error));
  }
}

// Vercel pre-parses JSON bodies into req.body; this also reads the stream for
// local testing where the handler is wrapped in a plain http server.
export async function readJsonBody(req: any): Promise<any> {
  const body = req.body;
  // Depending on the runtime, a pre-parsed body may be an object, a Buffer or
  // a raw string — only the object case can be returned as-is.
  if (Buffer.isBuffer(body)) {
    try {
      return body.length ? JSON.parse(body.toString("utf-8")) : {};
    } catch {
      return {};
    }
  }
  if (typeof body === "string") {
    try {
      return body ? JSON.parse(body) : {};
    } catch {
      return {};
    }
  }
  if (body && typeof body === "object") return body;
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk: Buffer) => { data += chunk; });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

export async function verifyUser(req: any, res: any): Promise<any | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid authorization token" });
    return null;
  }
  const idToken = authHeader.slice(7);
  try {
    const { getApps, initializeApp, cert, getApp } = await import("firebase-admin/app");
    if (getApps().length === 0) {
      const serviceAccount = loadServiceAccount();
      if (serviceAccount) {
        initializeApp({ credential: cert(serviceAccount) });
      } else {
        initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "startupwiki-bf552" });
      }
    }
    const { getAuth } = await import("firebase-admin/auth");
    const decoded = await getAuth(getApp()).verifyIdToken(idToken);
    req.user = decoded;
    return decoded;
  } catch (error: any) {
    // Surface the real Firebase error code (auth/argument-error, auth/id-token-expired,
    // auth/user-not-found, …) instead of collapsing every failure into one message.
    console.error("[Launches] Token verification failed:", error?.code || error?.message || error);
    res.status(401).json({ error: "Invalid or expired authorization token", ...(error?.code ? { code: error.code } : {}) });
    return null;
  }
}

// Public board shape: never expose submitter emails or internal user IDs. The
// board renders one image per launch, so ship only that one — the rest of the
// gallery stays in Firestore instead of riding along on every board request.
function toPublicBoardLaunch(launch: any): any {
  const { submitterEmail, createdBy, gallery, mainImageIndex, ...publicLaunch } = launch;
  const images: string[] = Array.isArray(gallery) ? gallery : [];
  const mainImage = images[Number(mainImageIndex) || 0] || images[0];
  return { ...publicLaunch, gallery: mainImage ? [mainImage] : [], mainImageIndex: 0 };
}

export async function handleListLaunches(_req: any, res: any): Promise<void> {
  try {
    // Every verified launch stays on the board; ranking gives upvotes priority
    // and a decaying freshness edge to newer launches (see src/launch-ranking.ts).
    const launches = rankLaunches((await readLaunches()).filter(isBoardLaunch)).map(toPublicBoardLaunch);
    // Vercel's function response has no Express-style res.set(); use whatever
    // header API the runtime provides so this works both locally and on Vercel.
    if (typeof res.set === "function") {
      res.set("Cache-Control", "public, max-age=600, s-maxage=600");
    } else if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "public, max-age=600, s-maxage=600");
    }
    res.json(launches);
  } catch (error: any) {
    console.error("[Launches] Failed to list launches:", error);
    res.status(500).json({ error: "Failed to load launches" });
  }
}

// Archive search for the board. Kept separate from the list above: this matches
// launches by text instead of returning the whole board. Only verified
// launches, public fields only, newest first.
export async function handleSearchLaunches(req: any, res: any): Promise<void> {
  const query = (typeof req.query?.q === "string" ? req.query.q : "").trim().toLowerCase().slice(0, 100);
  if (!query) {
    res.json([]);
    return;
  }
  try {
    const matches = (await readLaunches())
      .filter((launch: any) => {
        if (!launch.verifiedAt) return false;
        const haystack = [launch.name, launch.tagline, launch.category, launch.about]
          .filter((value: any) => typeof value === "string")
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((a: any, b: any) => new Date(b.launchDate).getTime() - new Date(a.launchDate).getTime())
      .slice(0, 24)
      .map(toPublicBoardLaunch);
    if (typeof res.set === "function") {
      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
    } else if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
    }
    res.json(matches);
  } catch (error: any) {
    console.error("[Launches] Failed to search launches:", error);
    res.status(500).json({ error: "Failed to search launches" });
  }
}

// Single launch, for its own page. Unlike the board list this ships the whole
// gallery, because that page is where a submitter's screenshots belong — but
// never the submitter's email or uid. Expired launches stay reachable so a
// shared link keeps working after the week is up; the page says so itself.
export async function handleGetLaunch(req: any, res: any): Promise<void> {
  const id = typeof req.query?.id === "string" ? req.query.id.trim() : "";
  if (!id || id.length > 128) {
    res.status(400).json({ error: "A launch id is required." });
    return;
  }
  try {
    const launch = (await readLaunches()).find((item: any) => item.id === id && item.verifiedAt);
    if (!launch) {
      res.status(404).json({ error: "That launch could not be found. It may have been removed." });
      return;
    }
    const { submitterEmail, createdBy, ...publicLaunch } = launch;
    if (typeof res.set === "function") {
      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
    } else if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
    }
    res.json(publicLaunch);
  } catch (error: any) {
    console.error("[Launches] Failed to load launch:", error);
    res.status(500).json({ error: "That launch could not be loaded right now." });
  }
}

export async function handleVerifyLaunch(req: any, res: any): Promise<void> {
  const body = await readJsonBody(req);
  const websiteUrl = normalizeLaunchUrl(body?.websiteUrl);
  if (!websiteUrl) {
    res.status(400).json({ verified: false, code: "INVALID_URL", message: "Enter a valid public website URL." });
    return;
  }
  try {
    let page;
    try {
      page = await fetchLaunchPage(websiteUrl);
    } catch (fetchErr: any) {
      const msg = fetchErr?.message || "";
      if (msg.includes("abort") || msg.includes("timeout") || msg.includes("fetch")) {
        res.status(422).json({ verified: false, code: "SITE_UNREACHABLE", message: `Could not reach ${websiteUrl}. Make sure the URL is correct and the site is live, then try again.` });
        return;
      }
      res.status(422).json({ verified: false, code: "SITE_UNREACHABLE", message: `Could not access ${websiteUrl}: ${msg || "unknown error"}. Check the URL and try again.` });
      return;
    }
    const verified = hasLaunchBadge(page);
    if (!verified) {
      res.status(422).json({ verified: false, code: "BADGE_NOT_FOUND", message: "We could not find the Featured on StartupWiki badge in your website's index.html. Add the badge embed below to the index.html your server loads first — not only inside a JavaScript-rendered component — as a do-follow link to https://startupwiki.tech/launch, then try again." });
      return;
    }
    const domainRating = await getAhrefsDomainRating(websiteUrl);
    if (domainRating === null) {
      res.status(502).json({ verified: false, code: "DR_UNAVAILABLE", message: "We could not look up your domain rating right now. Please try again in a few minutes." });
      return;
    }
    if (domainRating === 0) {
      res.status(422).json({ verified: false, code: "DR_ZERO", message: "Your website has a Domain Rating (DR) of 0. A Domain Rating above 0 is required before you can launch." });
      return;
    }
    res.json({ verified: true, code: "OK", verifiedUrl: page.finalUrl, badgeUrl: LAUNCH_BADGE_URL, domainRating });
  } catch (error: any) {
    res.status(422).json({ verified: false, code: "UNKNOWN", message: error.message || "Verification failed. Please try again." });
  }
}

export async function handleSubmitLaunch(req: any, res: any): Promise<void> {
  const user = await verifyUser(req, res);
  if (!user) return;
  if (user.email_verified === false) {
    res.status(403).json({ error: "Verify your email before submitting a launch." });
    return;
  }
  // Refuse work we cannot store. Accepting a launch that only lives in /tmp is
  // how submissions used to look saved and then vanish.
  if (!hasDurableLaunchStorage()) {
    console.error("[Launches] Rejecting submission: no durable launch storage configured.");
    res.status(503).json({ error: "The launch board can't store submissions right now. Set FIREBASE_SERVICE_ACCOUNT_JSON (or GOOGLE_APPLICATION_CREDENTIALS) on this deployment and redeploy." });
    return;
  }
  const body = await readJsonBody(req);
  const websiteUrl = normalizeLaunchUrl(body.websiteUrl);
  const name = typeof body.productName === "string" ? body.productName.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const tagline = typeof body.tagline === "string" ? body.tagline.trim() : "";
  const about = typeof body.about === "string" ? body.about.trim() : "";
  const longDescription = typeof body.longDescription === "string" ? body.longDescription.trim() : "";
  const problem = typeof body.problem === "string" ? body.problem.trim() : "";
  const marketingToolCategory = typeof body.marketingToolCategory === "string" ? body.marketingToolCategory.trim() : "";
  const allowedCategories = new Set(["AI & Machine Learning", "Developer Tools", "Design & Creative", "Marketing", "Productivity", "FinTech", "Health & Wellness", "Other"]);
  const effectiveLongDescription = longDescription || about;
  if (!websiteUrl || !name || !category || !allowedCategories.has(category) || !tagline || !about) {
    res.status(400).json({ error: "Complete all required launch fields with a valid public website URL." });
    return;
  }
  if (name.length > 120 || tagline.length > 60 || about.length > 1000 || effectiveLongDescription.length > MAX_LAUNCH_TEXT || problem.length > 160) {
    res.status(400).json({ error: "One or more launch fields are too long." });
    return;
  }
  if (body.verified !== true && !body.verifiedAt) {
    res.status(400).json({ error: "Verify the Featured on StartupWiki button before launching." });
    return;
  }

  try {
    const page = await fetchLaunchPage(websiteUrl);
    if (!hasLaunchBadge(page)) {
      res.status(422).json({ error: "We could not find the Featured on StartupWiki badge in your website's index.html. Add the badge embed to the index.html your server loads first — not only inside a JavaScript-rendered component — as a do-follow link to https://startupwiki.tech/launch, then re-verify." });
      return;
    }
    const domainRating = await getAhrefsDomainRating(websiteUrl);
    if (domainRating === null) {
      res.status(502).json({ error: "We could not verify your domain authority right now. Please try again in a few minutes." });
      return;
    }
    if (domainRating === 0) {
      res.status(422).json({ error: "Your website has a Domain Rating (DR) of 0. A Domain Rating above 0 is required before you can launch." });
      return;
    }
    const safetyIssue = findLaunchSafetyIssue([name, category, tagline, about, effectiveLongDescription, problem, marketingToolCategory, page.text]);
    if (safetyIssue) {
      res.status(422).json({ error: safetyIssue });
      return;
    }

    const logoUrl = launchImageReference(body.logoUrl);
    const galleryInput = Array.isArray(body.gallery) ? body.gallery.slice(0, MAX_LAUNCH_GALLERY) : [];
    const gallery = galleryInput.map(launchImageReference).filter((value: string | null): value is string => !!value);
    // Inline images live inside the document, so refuse anything that would
    // push it past Firestore's 1 MiB limit rather than losing the write.
    const imageChars = (logoUrl?.length || 0) + gallery.reduce((total, image) => total + image.length, 0);
    if (imageChars > MAX_LAUNCH_IMAGE_CHARS) {
      res.status(400).json({ error: "Those images are too large to store. Remove a screenshot or upload smaller files, then try again." });
      return;
    }
    const mainImageIndex = Math.max(0, Math.min(Number(body.mainImageIndex) || 0, gallery.length - 1));
    const launchDate = new Date().toISOString();
    const launch: any = {
      id: crypto.randomUUID(), websiteUrl, name, category, tagline, about, longDescription: effectiveLongDescription,
      problem: problem || undefined, marketingToolCategory: marketingToolCategory || undefined,
      logoUrl, gallery, mainImageIndex, maker: user.name || "Independent maker",
      launchDate, launchUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      verifiedAt: new Date().toISOString(), createdBy: user.uid, submitterEmail: user.email || undefined, votes: 0,
    };
    try {
      await writeLaunch(launch);
    } catch (error: any) {
      // Storage is the one failure we can name precisely, and the one the
      // submitter must know about: nothing was saved.
      console.error("[Launches] Failed to store launch:", error);
      res.status(500).json({ error: "Your launch could not be saved, so it was not published. Please try again in a minute." });
      return;
    }
    res.status(201).json(launch);
  } catch (error: any) {
    console.error("[Launches] Failed to publish launch:", error);
    res.status(500).json({ error: "Launch could not be published right now. Please try again." });
  }
}

// Deleting a launch is admin-only: the caller's verified token email must match
// this address. The same address gates the delete button in LaunchPage.tsx and
// the requireAdmin middleware in server.ts.
const LAUNCH_ADMIN_EMAIL = "pranesh.shivaraj.k@gmail.com";

async function deleteLaunchRecord(id: string): Promise<void> {
  const firestoreDb = await getFirestoreDb();
  if (firestoreDb) {
    try {
      await firestoreDb.collection(LAUNCH_COLLECTION).doc(id).delete();
      return;
    } catch (error) {
      console.warn("[Launches] Firestore delete failed:", launchErrMsg(error));
      if (IS_SERVERLESS) throw error;
    }
  } else if (IS_SERVERLESS) {
    throw new Error("Firestore is unavailable; cannot delete the launch.");
  }
  try {
    const records = await readLaunches();
    fs.writeFileSync(LAUNCHES_FILE, JSON.stringify(records.filter((item: any) => item.id !== id), null, 2), "utf-8");
  } catch (error) {
    console.warn("[Launches] Local delete failed:", launchErrMsg(error));
    throw error;
  }
}

export async function handleDeleteLaunch(req: any, res: any): Promise<void> {
  const user = await verifyUser(req, res);
  if (!user) return;
  if (String(user.email || "").toLowerCase().trim() !== LAUNCH_ADMIN_EMAIL) {
    res.status(403).json({ error: "Unauthorized: admin access required" });
    return;
  }
  const id = typeof req.query?.id === "string" ? req.query.id.trim() : "";
  if (!id || id.length > 128) {
    res.status(400).json({ error: "A launch id is required." });
    return;
  }
  try {
    await deleteLaunchRecord(id);
    res.status(204).end();
  } catch (error: any) {
    console.error("[Launches] Failed to delete launch:", error);
    res.status(500).json({ error: "The launch could not be deleted right now. Please try again." });
  }
}

// First <meta ...> whose `name`/`property` equals `value` — returns the raw
// `content` attribute (cheerio's .attr() equivalent — no entity decoding).
function getMetaContent(html: string, attr: "name" | "property", value: string): string {
  const metaRe = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaRe.exec(html)) !== null) {
    const attrs = parseTagAttrs(match[0]);
    if ((attrs[attr] || "").toLowerCase() === value.toLowerCase() && typeof attrs.content === "string") {
      return attrs.content.trim();
    }
  }
  return "";
}

// <title> inner text — mirrors cheerio's $("title").text().trim().
function getTitle(html: string): string {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  return match ? htmlToText(match[1]) : "";
}

// First <link rel="...icon..."> href — mirrors $("link[rel*='icon']").first().attr("href").
function getIconHref(html: string): string {
  const linkRe = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkRe.exec(html)) !== null) {
    const attrs = parseTagAttrs(match[0]);
    if (attrs.href && (attrs.rel || "").toLowerCase().includes("icon")) {
      return attrs.href.trim();
    }
  }
  return "";
}

export async function handleAutofillLaunch(req: any, res: any): Promise<void> {
  const body = await readJsonBody(req);
  const websiteUrl = normalizeLaunchUrl(body?.websiteUrl);
  if (!websiteUrl) {
    res.status(400).json({ error: "Enter a valid public website URL." });
    return;
  }
  try {
    const page = await fetchLaunchPage(websiteUrl);
    const description = getMetaContent(page.html, "name", "description");
    const ogDescription = getMetaContent(page.html, "property", "og:description");
    const ogImage = getMetaContent(page.html, "property", "og:image");
    const rawLogoUrl = getIconHref(page.html) || ogImage;
    const rawGallery: string[] = [ogImage].filter(Boolean);
    const metadata: any = {
      websiteUrl,
      productName: getMetaContent(page.html, "property", "og:site_name") || getTitle(page.html),
      tagline: description || ogDescription,
      about: ogDescription || description,
      longDescription: description,
      logoUrl: rawLogoUrl,
      gallery: rawGallery,
    };
    // Resolve all external image URLs to their final non-redirecting form
    // so the img src on our pages doesn't trigger "redirected image" flags.
    if (metadata.logoUrl) {
      if (!metadata.logoUrl.startsWith("http")) {
        metadata.logoUrl = new URL(metadata.logoUrl, page.finalUrl).toString();
      }
      metadata.logoUrl = await resolveImageUrl(metadata.logoUrl);
    }
    metadata.gallery = await Promise.all(metadata.gallery.map(async (image: string) => {
      if (!image.startsWith("http")) image = new URL(image, page.finalUrl).toString();
      return resolveImageUrl(image);
    }));
    res.json(metadata);
  } catch (error: any) {
    res.status(422).json({ error: error.message || "The website could not be read." });
  }
}

export async function handleCaptureLaunch(req: any, res: any): Promise<void> {
  const body = await readJsonBody(req);
  const websiteUrl = normalizeLaunchUrl(body?.websiteUrl);
  if (!websiteUrl) {
    res.status(400).json({ error: "Enter a valid public website URL." });
    return;
  }
  try {
    const page = await fetchLaunchPage(websiteUrl);
    const ogImage = getMetaContent(page.html, "property", "og:image") || getIconHref(page.html);
    if (ogImage) {
      let imageUrl = ogImage.startsWith("http") ? ogImage : new URL(ogImage, page.finalUrl).toString();
      imageUrl = await resolveImageUrl(imageUrl);
      res.json({ imageUrl, source: "website metadata" });
      return;
    }
    res.status(422).json({ error: "No preview image was found. Add a screenshot manually." });
  } catch (error: any) {
    res.status(422).json({ error: error.message || "Website capture failed." });
  }
}