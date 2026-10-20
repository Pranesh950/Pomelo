import express, { Response as ExpressResponse } from "express";
import path from "path";
import fs from "fs";
import os from "os";
import zlib from "zlib";
import crypto from "crypto";
import { execSync } from "child_process";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import matter from "gray-matter";
import { marked } from "marked";
import multer from "multer";
import { isMetaRecord, META_RECORD } from "./src/pipelines/storage/transactional";
import { isBoardLaunch, rankLaunches } from "./src/launch-ranking";
import mcpHandler from "./api/mcp";

dotenv.config();

// Serverless platforms (Vercel functions) mount a read-only filesystem except
// for /tmp, so any file writes must go to the OS temp dir there. Never throw at
// module scope — an import-time crash here would take down every route.
const IS_SERVERLESS = !!process.env.VERCEL;

// The AI research stack (@langchain/*, @google/genai, cheerio) and the interactive
// CLI are only needed by the generation/scraping routes. Loading them lazily keeps
// the read-only endpoints — which serve every page view — free of a multi-second
// cold start on serverless.
let cheerioModule: any = null;
async function loadCheerio(): Promise<{ load: (html: string) => any }> {
  if (!cheerioModule) {
    const mod: any = await import("cheerio");
    cheerioModule = mod?.load ? mod : mod?.default;
  }
  return cheerioModule;
}

let geminiModule: any = null;
async function loadGeminiClientClass(): Promise<any> {
  if (!geminiModule) {
    const mod: any = await import("@google/genai");
    geminiModule = mod?.GoogleGenAI ? mod : mod?.default;
  }
  return geminiModule.GoogleGenAI;
}

// Firebase Admin SDK — write to Firestore examples collection
const SERVICE_ACCOUNT_PATH = path.join(process.cwd(), "firebase-service-account.json");
let firestoreDb: any = null;
let firebaseProjectId = "startupwiki-bf552";

async function initFirebase() {
  try {
    const { getApps, initializeApp, cert } = await import("firebase-admin/app");
    if (getApps().length === 0) {
      if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
        const serviceAccount = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
        firebaseProjectId = serviceAccount.project_id || firebaseProjectId;
        initializeApp({ credential: cert(serviceAccount) });
        console.log("[Firebase] Initialized with service account.");
      } else {
        initializeApp({ projectId: firebaseProjectId });
        console.log("[Firebase] Initialized with default credentials.");
      }
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    firestoreDb = getFirestore();
    firestoreDb.settings({ ignoreUndefinedProperties: true });
    console.log("[Firebase] Firestore ready.");

    // Auto-create Firestore database if it doesn't exist (long-running server only)
    if (!IS_SERVERLESS) {
      await ensureFirestoreExists();
    }

    // Sync startups.json to Firestore on startup (non-blocking). Skipped on
    // serverless: rewriting ~600 documents on every cold start slows down the
    // very request that triggered it and burns quota for nothing.
    if (!IS_SERVERLESS) {
      syncStartupsToFirestore().catch(err => {
        console.warn("[Firebase] Background sync failed:", err.message);
      });
    }
  } catch (e: any) {
    console.warn("[Firebase] Not available — skipping Firestore writes:", e.message);
  }
}

/**
 * Syncs all startups from startups.json to Firestore.
 * Runs in the background so it doesn't block server startup.
 */
async function syncStartupsToFirestore() {
  if (!firestoreDb) {
    console.warn("[Firebase Sync] Skipped — Firestore not initialized.");
    return;
  }



  const startups = readStartups();
  if (!Array.isArray(startups) || startups.length === 0) {
    console.warn("[Firebase Sync] Skipped — no startups found in startups.json.");
    return;
  }

  console.log(`[Firebase Sync] Syncing ${startups.length} startups to Firestore...`);
  
  let synced = 0;
  let failed = 0;
  const batchSize = 50;

  for (let i = 0; i < startups.length; i += batchSize) {
    const batch = startups.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (startup: any) => {
        const id = startup.id;
        if (!id) return;
        await firestoreDb.collection("startups").doc(id).set({
          ...startup,
          schemaVersion: startup.schemaVersion || 1,
          createdBy: startup.createdBy || "sync-script",
          creatorEmail: startup.creatorEmail || "sync@system",
          lastUpdated: startup.lastUpdated || new Date().toISOString(),
        });
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        synced++;
      } else {
        failed++;
      }
    }
  }

  console.log(`[Firebase Sync] ✅ ${synced} synced, ${failed} failed`);
}

async function ensureFirestoreExists() {
  try {
    if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) return;
    const sa = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));

    // Get OAuth2 token using the service account
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: await makeJwtAssertion(sa),
      }),
    });
    if (!tokenRes.ok) return;
    const { access_token } = await tokenRes.json();
    if (!access_token) return;

    // Try to create the Firestore database (idempotent - 409 if exists)
    const createRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: `projects/${firebaseProjectId}/databases/(default)`,
          locationId: "us-central1",
          type: "FIRESTORE_NATIVE",
        }),
      }
    );
    if (createRes.ok || createRes.status === 409) {
      console.log(`[Firebase] Firestore database ready. (status=${createRes.status})`);
    }
  } catch (err: any) {
    console.warn("[Firebase] Error ensuring Firestore exists:", err?.message);
  }
}

async function makeJwtAssertion(sa: any): Promise<string> {
  const { private_key, client_email } = sa;
  const header = { alg: "RS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const claim = {
    iss: client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 300,
  };
  const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const sign = (str: string) => {
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(str);
    return signer.sign(private_key, "base64url");
  };
  const msg = `${b64(header)}.${b64(claim)}`;
  return `${msg}.${sign(msg)}`;
}

initFirebase();

const GROUNDING_KNOWLEDGE_BASE: Record<string, any> = {
  "stripe": {
    logoEmoji: "💳",
    summary: "Stripe develops financial and payment processing software allowing developers and enterprises to accept payments easily on the internet. Known worldwide for developer payments dominance, Stripe has established an exceptional market position through developer-focused APIs, extensive documentation, and a highly streamlined onboarding experience.",
    editorialSpotlight: {
      paragraphs: [
        "Stripe revolutionized the digital billing sector by shifting focus away from traditional corporate merchant accounts directly to developers. By offering a clean, single-snippet API code structure back in 2011, founders Patrick and John Collison enabled startups to build and process advanced recurring charges, cards, and payouts in minutes without tedious banking clearances.",
        "A primary driver of Stripe's massive success is its developer-first approach. From its detailed docs, comprehensive sandboxes, and community brand fidelity, the company bypasses expensive sales processes, instead fostering bottom-up advocacy that ensures developers always recommend Stripe when planning payment systems."
      ],
      verdict: "Verdict — Stripe is the premier digital payment gateway on the internet, enjoying deep customer locks powered by developer preference and robust platform tools."
    },
    metrics: [
      { label: "STAGE", value: "Late Stage (Private)", context: "Verified" },
      { label: "VALUATION", value: "$70 Billion", context: "Verified" },
      { label: "MEMBERS", value: "7,000+", context: "Verified" },
      { label: "FOUNDED", value: "2010", context: "Verified" },
      { label: "HQ", value: "South San Francisco, CA & Dublin, Ireland", context: "Verified" },
      { label: "BACKERS", value: "Sequoia, Andreessen Horowitz, Founders Fund, Tiger Global", context: "Verified" }
    ],
    features: [
      { name: "Developer-First Payment APIs", description: "Intuitive, clean, and extremely flexible API lines setup to process card payments, currencies, and bank transfers instantly." },
      { name: "Stripe Billing & Subscriptions", description: "Out-of-the-box infrastructure to deploy flexible customer recurring billing, tiers, and SaaS schedules rapidly." },
      { name: "Streamlined Connect Marketplace Payouts", description: "Complex multi-party split payouts and ledger configurations for online marketplaces and peer platforms." },
      { name: "Stripe Checkout & Elements", description: "Pre-built, highly optimized, and responsive checkout forms customized for global payment schemes." }
    ],
    swotAnalysis: {
      strengths: [
        "Absolute market dominance in payment processing mindshare among developers",
        "Remarkable sign-up experience and painless developer onboarding",
        "Deep platform tool extensions like Stripe Connect creating major customer lock-in"
      ],
      weaknesses: [
        "Standard pricing fees are higher than legacy low-volume merchant bank connections",
        "Susceptibility to card testing, chargeback penalties, and compliance friction",
        "Dependency on traditional underlying clearing banks"
      ],
      opportunities: [
        "Expanded integration of global regional payment rails to bypass credit card processing networks",
        "Automating sales tax, revenue reporting, and financial auditing globally",
        "Adding integrated business banking options directly into developer accounts"
      ],
      threats: [
        "Global bank transfer rails lowering standard processing cost margins",
        "Shifting national financial transmission licensing laws across different regions",
        "Pricing battles from focused national processing alternatives"
      ]
    },
    bullCase: [
      "Developer brand devotion creates a persistent organic growth engine that reduces client acquisition costs.",
      "Stripe Connect establishes a large competitive moat because high-volume marketplace platforms are deeply integrated into its ledger.",
      "Auxiliary revenue lines like Radar fraud screening and Stripe Billing offer additional high-margin opportunities."
    ],
    bearCase: [
      "Processing margins continue to compress as large corporate accounts negotiate for bulk discounts.",
      "Operating costs are high to satisfy diverse and fluctuating financial compliance conditions worldwide.",
      "The potential expansion of bank transfer models reduces reliant credit card commission fees."
    ],
    competitors: [
      { name: "Adyen", description: "Unified merchant checkout platform built for giant international companies.", differentiation: "Adyen prioritizes large traditional enterprise entities, whilst Stripe centers digital developer onboarding and agile tech systems." },
      { name: "PayPal (Braintree)", description: "Legacy billing network and recognizable client checkout system.", differentiation: "Stripe excels in developer-guided single API controls, whereas PayPal historically anchors consumer-wallet interactions." }
    ],
    timeline: [
      { date: "2010", event: "Establishment", description: "Patrick and John Collison founded Stripe in Palo Alto, California." },
      { date: "September 2011", event: "Public Release", description: "Stripe launched its payment API publicly, bypassing old merchant portal setups." }
    ],
    team: [
      { name: "Patrick Collison", role: "Co-Founder & CEO", bioSnippet: "Irish tech builder, engineer, and executive. Focused on stripe's long-term technical direction.", linkedinUrl: "https://www.linkedin.com/in/patrickcollison" },
      { name: "John Collison", role: "Co-Founder & President", bioSnippet: "Fostered stripe's operational structures, merchant banking connections, and growth outlines.", linkedinUrl: "https://www.linkedin.com/in/johncollison" }
    ],
    fundingRounds: [
      { roundName: "Series I", amount: "$6.5 Billion", date: "March 2023", leadInvestors: "GIC, Temasek, Andreessen Horowitz, Founders Fund" }
    ],
    news: [
      { headline: "Stripe Introduces Modular Checkout Styling Features", abstract: "A updated developer framework designed to let companies customize responsive online checkouts seamlessly.", publisher: "Developer Fintech Daily", date: "April 2023", url: "https://www.google.com/search?q=Stripe+Checkout+developer+news" }
    ],
    businessModel: {
      revenueStreams: ["Transaction fees (2.9% + 30c flat base alongside bulk discounts)", "Corporate SaaS licenses for billing, taxes, ledger, and registrations", "Interest yields and merchant financial credit services"],
      customerSegments: ["E-commerce stores and agile software-as-a-service startups", "Multi-party peer digital marketplaces (e.g. Shopify, Uber)", "Global software conglomerates needing multi-currency billing handling."],
      pricingStrategy: "Developer-accessible pay-as-you-grow transparency with custom discounting formulas reserved for ultra-high transaction users."
    },
    marketSize: {
      tam: "Unknown",
      sam: "Unknown",
      som: "Unknown",
      cagr: "Unknown",
      growthDrivers: [
        "Continuing global increase in online billing and internet-based transactions.",
        "Startups demanding single-line API widgets to simplify complex operations.",
        "Platform marketplaces needing multi-country payout calculations."
      ]
    },
    unitEconomics: {
      expectedLtv: "Unknown",
      cac: "Unknown",
      paybackPeriodMonths: "Unknown",
      grossMarginPercent: "Unknown",
      monthlyBurnRate: "Unknown",
      runwayMonths: "Unknown"
    },
    riskMitigation: [
      { riskCategory: "Regulatory Oversight", threatDescription: "Dynamic localized money laundering rules.", mitigationTactic: "Employing expert global compliance counsel and automated validation filters." }
    ],
    goToMarket: {
      targetSegments: ["Internet businesses of all scales", "Custom marketplace developers"],
      channels: ["Exquisite API documentation", "Developer sandboxes", "Developer advocacy and hacker forums"],
      salesCycle: "Instant (self-serve developer signup) to 45 Days (enterprise connector suites)",
      description: "Organic word-of-mouth developer advocacy combined with effortless signups, supplemented by custom account executive support for high-volume enterprise transitions."
    },
    capitalAllocation: [
      { category: "API Infrastructure & Core Security Engine", percentage: "50%", details: "Maintaining flawless uptime, credit-card compliance, and transaction throughput layers." },
      { category: "Interbank Clearance Partnership Setup", percentage: "30%", details: "Establishing localized payment structures and regulatory clearing in new territories." },
      { category: "Outreach & Developer Advocacy", percentage: "20%", details: "Supporting hacker communities, documentation updates, and technical user onboarding." }
    ],
    founded_year_confidence: "VERIFIED",
    founded_year_source: "https://www.crunchbase.com/organization/stripe",
    founded_year_quote: "Stripe was founded in 2010 by Irish entrepreneur brothers John and Patrick Collison.",
    total_funding_confidence: "VERIFIED",
    total_funding_source: "https://techcrunch.com/2023/03/15/stripe-raises-6-5b-at-a-50b-valuation/",
    total_funding_quote: "Stripe raised a massive $6.5 billion Series I funding round in March 2023, bringing cumulative financing past $8.5 billion.",
    founders_confidence: "VERIFIED",
    founders_source: "https://www.forbes.com/profile/patrick-collison/",
    founders_quote: "Patrick and John Collison started Stripe, the software platform that lets businesses accept payments online.",
    headquarters_confidence: "VERIFIED",
    headquarters_source: "https://www.stripe.com/contact",
    headquarters_quote: "Dual-headquartered in South San Francisco, California and Dublin, Ireland, with regional offices worldwide.",
    revenue_model_confidence: "VERIFIED",
    revenue_model_source: "https://stripe.com/pricing",
    revenue_model_quote: "Stripe publishes pay-as-you-go pricing rates starting at 2.9% plus 30 cents per successful card charge."
  }
};

const app = express();
app.set('trust proxy', 1);
const PORT = 3000;

// Serverless platforms (Vercel functions) mount a read-only filesystem except
// for /tmp, so any file writes must go to the OS temp dir there. Never throw at
// module scope — an import-time crash here would take down every route.
const DATA_DIR = IS_SERVERLESS ? os.tmpdir() : process.cwd();
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
} catch { /* read-only FS — uploads fall back to external URLs only */ }

app.use(express.json({ limit: "25mb" }));
app.use(helmet({ contentSecurityPolicy: false }));
app.use("/api/", (req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});
app.use("/api/", apiLimiter);
app.use("/uploads", express.static(UPLOADS_DIR));

// --- AGENT-READABLE SERVING (Markdown twins + discovery files) ---------------
// scripts/prerender.mjs writes a Markdown twin beside every page — the same
// path with a `.md` suffix — holding the headings and the body copy and none
// of the navigation or the footer. Three ways to reach it:
//   1. the literal `<path>.md` URL (also served by express.static),
//   2. the page's own URL with `Accept: text/markdown` (content negotiation),
//   3. `/.md` for the homepage twin.
// The well-known discovery files and the OpenAPI document are served
// explicitly because express.static skips dotfiles.
const DIST_PATH = path.join(process.cwd(), "dist");
const PUBLIC_PATH = path.join(process.cwd(), "public");

function acceptsMarkdownHeader(header?: string): boolean {
  if (!header) return false;
  let mdQ = -1;
  let htmlQ = -1;
  for (const part of header.split(",")) {
    const [type, ...params] = part.trim().split(";");
    const qParam = params.map((p) => p.trim()).find((p) => p.toLowerCase().startsWith("q="));
    const quality = qParam ? parseFloat(qParam.slice(2)) : 1;
    if (Number.isNaN(quality)) continue;
    const t = type.trim().toLowerCase();
    if (t === "text/markdown" || t === "text/x-markdown") mdQ = Math.max(mdQ, quality);
    else if (t === "text/html" || t === "application/xhtml+xml") htmlQ = Math.max(htmlQ, quality);
  }
  // Wildcards never trigger Markdown: plain curl (Accept: */*) and browsers
  // (text/html,…) want the page itself.
  return mdQ > 0 && mdQ >= htmlQ;
}

function sendMarkdownTwin(res: ExpressResponse, relFile: string): boolean {
  if (relFile.includes("..")) return false;
  for (const dir of [DIST_PATH, PUBLIC_PATH]) {
    const full = path.join(dir, relFile);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      res.sendFile(full);
      return true;
    }
  }
  return false;
}

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const pathname = req.path;

  // Discovery files (express.static ignores dotfiles).
  if (pathname === "/.well-known/api-catalog" || pathname === "/.well-known/mcp.json" || pathname === "/openapi.json") {
    const rel = pathname.replace(/^\//, "");
    for (const dir of [DIST_PATH, PUBLIC_PATH]) {
      const full = path.join(dir, rel);
      if (fs.existsSync(full)) return res.sendFile(full);
    }
    return next();
  }

  // Homepage Markdown twin: /index.md, plus the /.md alias.
  if (pathname === "/.md" || pathname === "/index.md") {
    if (sendMarkdownTwin(res, pathname === "/.md" ? ".md" : "index.md")) return;
    if (pathname === "/.md" && sendMarkdownTwin(res, "index.md")) return;
    return next();
  }

  // Literal twin path for any other page.
  if (pathname.endsWith(".md")) {
    if (sendMarkdownTwin(res, pathname.replace(/^\//, ""))) return;
    return next();
  }

  // Content negotiation on the page's own route.
  if (acceptsMarkdownHeader(req.headers.accept)) {
    const rel = (pathname === "/" ? "index" : pathname.replace(/\/$/, "").replace(/^\//, "")) + ".md";
    if (sendMarkdownTwin(res, rel)) return;
  }
  return next();
});

// MCP endpoint advertised at /.well-known/mcp.json — same handler Vercel
// serves as the /api/mcp function, so dev and production agree.
app.post("/api/mcp", (req, res) => mcpHandler(req, res));

const DATA_FILE = path.join(process.cwd(), "startups.json");

function saveDataUrlAsFile(dataUrl: string): string | null {
  if (!dataUrl || !dataUrl.startsWith("data:image")) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/);
  if (!match) return null;
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const base64Data = match[2];
  const filename = `img_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
  return `/uploads/${filename}`;
}

/**
 * Follow redirects on an image URL and return the final URL.
 * Startup websites often serve images via CDNs that redirect
 * (http->https, domain moves, CDN migrations). Storing the
 * redirected URL means our img src points to a working,
 * non-redirecting URL — fixing "page has redirected image" flags.
 */
async function resolveImageUrl(imageUrl: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(imageUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "StartupWiki Image Resolve/1.0" },
    });
    clearTimeout(timeout);
    if (response.ok && response.url !== imageUrl) {
      return response.url;
    }
  } catch {
    // If we can't resolve, fall back to the original URL
  }
  return imageUrl;
}

function stripImageDataUrls(obj: any): any {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripImageDataUrls);
  const cleaned: any = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === "string" && val.startsWith("data:image")) {
      const fileUrl = saveDataUrlAsFile(val);
      cleaned[key] = fileUrl || val;
    } else if (typeof val === "object" && val !== null) {
      cleaned[key] = stripImageDataUrls(val);
    } else {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

// Helper to safely read and write startup entries.
// startups.json is a multi-megabyte pretty-printed ledger: re-reading and
// re-parsing it on every request dominates /api latency on warm lambdas, so the
// parsed list is cached and revalidated against the file's mtime + size.
let startupsFileCache: { key: string; list: any[] } | undefined;
// Memoised /api/startups payloads (declared here so writeStartups can invalidate
// it); the list route refreshes it on a TTL.
let startupsListCache: { at: number; full: string; summary: string } | undefined;

function readStartups(): any[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const stat = fs.statSync(DATA_FILE);
      const cacheKey = `${stat.mtimeMs}:${stat.size}`;
      if (startupsFileCache && startupsFileCache.key === cacheKey) {
        return startupsFileCache.list;
      }
      const content = fs.readFileSync(DATA_FILE, "utf-8");
      const list = JSON.parse(content);
      if (Array.isArray(list)) {
        // Skip the reserved _meta documentation record (see PROFILES.md)
        const noMeta = list.filter((s: any) => !isMetaRecord(s));
        // Automatically filter out the blocked strip/Stripchat entries from the local JSON ledger
        // (cognition re-instated as public in Sept 2026). Match exact names so Stripe is kept.
        const cleanedList = noMeta.filter((s: any) => {
          const nameLower = (s.name || "").toLowerCase();
          const idLower = (s.id || "").toLowerCase();
          const shouldRemove = nameLower === "strip" || idLower === "strip" || nameLower.includes("stripchat") || idLower.includes("stripchat");
          return !shouldRemove;
        });

        // Deduplicate Solugen (keep only the original/best matched or id === "solugen")
        const solugenItems = cleanedList.filter((s: any) => (s.name || "").toLowerCase().trim() === "solugen");
        let listToReturn = cleanedList;
        if (solugenItems.length > 1) {
          const keepItem = solugenItems.find((s: any) => s.id === "solugen") || solugenItems[0];
          listToReturn = cleanedList.filter((s: any) => (s.name || "").toLowerCase().trim() !== "solugen" || s.id === keepItem.id);
        }

        if (listToReturn.length !== noMeta.length) {
          console.log(`[Local Ledger Cleanup] Removed unwanted items or duplicates. Size from ${noMeta.length} to ${listToReturn.length}`);
          writeStartups(listToReturn);
        }
        // Re-stat after a cleanup write so the cached key matches the new file.
        const refreshed = fs.statSync(DATA_FILE);
        startupsFileCache = { key: `${refreshed.mtimeMs}:${refreshed.size}`, list: listToReturn };
        return listToReturn;
      }
      startupsFileCache = { key: cacheKey, list };
      return list;
    }
  } catch (error) {
    console.error("Error reading startups data file:", error);
  }
  return [];
}

function writeStartups(data: any[]) {
  try {
    // Strip data URLs and trim oversized agentLogs before writing
    const cleaned = data.map(s => {
      const stripped = stripImageDataUrls(s);
      // Trim agentLogs: keep only the last 50 entries, truncate messages over 2000 chars
      if (stripped.agentLogs && Array.isArray(stripped.agentLogs)) {
        const trimmed = stripped.agentLogs.slice(-50).map((log: any) => ({
          ...log,
          message: typeof log.message === "string" && log.message.length > 2000
            ? log.message.substring(0, 2000) + "... [truncated]"
            : log.message
        }));
        stripped.agentLogs = trimmed;
      }
      return stripped;
    }).filter((s: any) => !isMetaRecord(s));
    // Always keep the reserved _meta documentation record as element [0] (see PROFILES.md)
    fs.writeFileSync(DATA_FILE, JSON.stringify([META_RECORD, ...cleaned], null, 2), "utf-8");
    // The file changed — drop the parsed cache so the next read revalidates.
    startupsFileCache = undefined;
    startupsListCache = undefined;
  } catch (error) {
    console.error("Error writing startups data file:", error);
  }
}

let aiClient: any = null;
let currentGeminiKey: string = "";

function resetGeminiClient() {
  aiClient = null;
  currentGeminiKey = "";
}

async function getGeminiClient(overrideKey?: string) {
  const key = overrideKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not defined. Please configure your key in Settings > Secrets.");
  }
  if (!aiClient || key !== currentGeminiKey) {
    const { GoogleGenAI } = await loadGeminiClientClass();
    currentGeminiKey = key;
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

/**
 * Extracts unique, valid website links and their page titles from raw search results.
 * Excludes search engine queries and internal hubs to capture actual visited sources.
 */
function extractSourcesFromSearchResults(resultsString: string, defaultType: string = "Research Document"): Array<{title: string; url: string; type: string}> {
  const sources: Array<{title: string; url: string; type: string}> = [];
  if (!resultsString) return sources;

  const lines = resultsString.split("\n");
  let currentTitle = "";
  let currentUrl = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const titleMatch = line.match(/^(?:Title|title)\s*:\s*(.*)$/);
    if (titleMatch) {
      currentTitle = titleMatch[1].trim().replace(/^\[|\]$/g, "");
      continue;
    }
    const urlMatch = line.match(/^(?:URL|url)\s*:\s*(.*)$/);
    if (urlMatch) {
      currentUrl = urlMatch[1].trim().replace(/^\[|\]$/g, "");
      if (currentUrl && !currentUrl.startsWith("http")) {
        if (currentUrl.startsWith("www")) {
          currentUrl = "https://" + currentUrl;
        }
      }
      if (currentUrl && currentUrl.startsWith("http")) {
        try {
          const hostname = new URL(currentUrl).hostname.toLowerCase();
          if (!hostname.includes("google.com") && !hostname.includes("duckduckgo.com") && !currentUrl.includes("serper.dev")) {
            sources.push({
              title: currentTitle || `Research Source (${hostname})`,
              url: currentUrl,
              type: defaultType
            });
          }
        } catch (e) {}
      }
      currentTitle = "";
      currentUrl = "";
    }
  }

  // Fallback RegExp to capture any missed raw inline URLs
  const urlRegexp = /https?:\/\/[^\s'"\][)]+/g;
  let matches;
  while ((matches = urlRegexp.exec(resultsString)) !== null) {
    const foundUrl = matches[0];
    if (!sources.some(s => s.url === foundUrl)) {
      try {
        const urlObj = new URL(foundUrl);
        const hostname = urlObj.hostname.toLowerCase();
        if (!hostname.includes("google.com") && !hostname.includes("duckduckgo.com") && !foundUrl.includes("serper.dev")) {
          // Clean hostname for title
          let cleanHost = hostname.replace("www.", "");
          sources.push({
            title: `Visited Page (${cleanHost})`,
            url: foundUrl,
            type: defaultType
          });
        }
      } catch (e) {}
    }
  }

  return sources;
}


// Dynamically fetch and filter free models from OpenRouter (price is 0)
async function fetchFreeOpenRouterModels(): Promise<string[]> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models");
    if (res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.data)) {
        const freeModels = json.data
          .filter((m: any) => {
            const promptPrice = parseFloat(m.pricing?.prompt || "0");
            const compPrice = parseFloat(m.pricing?.completion || "0");
            // Models with exactly 0.0 pricing are free
            return promptPrice === 0 && compPrice === 0;
          })
          .map((m: any) => m.id);
        if (freeModels.length > 0) {
          console.log(`[OpenRouter Discover] Dynamically discovered ${freeModels.length} active free models:`, freeModels.slice(0, 8));
          return freeModels;
        }
      }
    }
  } catch (err: any) {
    console.error("[OpenRouter Discover] Failed to dynamically fetch free models:", err.message || err);
  }
  return [];
}

// Global in-memory storage for real-time progress of startup compile jobs
const generationProgresses = new Map<string, {
  name: string;
  stage: string;
  status: "running" | "completed" | "failed";
  percent: number;
  logs: Array<{
    type: string;
    agent: string;
    message: string;
    timestamp: string;
    metadata?: any;
  }>;
  error?: string;
}>();

// SSE connections for live-streaming profile generation to frontend
const profileStreams = new Map<string, Set<ExpressResponse>>();

function broadcastStream(tempId: string, event: string, data: any) {
  const conns = profileStreams.get(tempId);
  if (!conns) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of conns) {
    try {
      res.write(payload);
    } catch {
      conns.delete(res);
    }
  }
  if (conns.size === 0) profileStreams.delete(tempId);
}

function closeStream(tempId: string) {
  const conns = profileStreams.get(tempId);
  if (!conns) return;
  for (const res of conns) {
    try {
      res.end();
    } catch { /* ignore */ }
  }
  profileStreams.delete(tempId);
}

// Simple semaphore for throttling concurrent operations
class Semaphore {
  private permits: number;
  private waitQueue: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    return new Promise(resolve => this.waitQueue.push(resolve));
  }

  release(): void {
    this.permits++;
    if (this.waitQueue.length > 0) {
      const next = this.waitQueue.shift();
      if (next) {
        this.permits--;
        next();
      }
    }
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}

// Global search semaphore: max 4 concurrent searches
const SEARCH_SEMAPHORE = new Semaphore(4);

// Helper: read a stream chunk with a timeout, properly cleaning up the timer
async function readStreamChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number
): Promise<ReadableStreamReadResult<Uint8Array>> {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      console.warn(`[readStreamChunk] TIMEOUT after ${timeoutMs}ms (started ${Date.now() - startTime}ms ago)`);
      reject(new Error(`Stream read timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    reader.read().then(
      (result) => {
        clearTimeout(timer);
        const elapsed = Date.now() - startTime;
        if (elapsed > 5000) console.warn(`[readStreamChunk] SLOW READ: ${elapsed}ms, done=${result.done}, size=${result.value?.byteLength || 0}`);
        resolve(result);
      },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

let isOpenRouterExhausted = false;

// Tracking for broken or rate-limited OpenRouter models to prevent cascading wait-time bottlenecks
const brokenOpenRouterModels = new Set<string>();
const rateLimitedOpenRouterModels = new Map<string, number>(); // model -> timestamp when it can be retried
const successfulOpenRouterModels = new Set<string>(); // prioritize models that recently succeeded

// Tracking for Gemini API keys that have failed permanently
const brokenGeminiKeys = new Set<string>();

// Tracks which provider (gemini/openrouter) worked for a pipeline, keyed by tempId
// Once a provider succeeds, subsequent calls in the same pipeline skip to it directly
const preferredProviderForPipeline = new Map<string, 'gemini' | 'openrouter'>();
// Tracks pipelines where Gemini has already been tried and all keys failed
const geminiExhaustedPipelines = new Set<string>();
// When OpenRouter is preferred, remembers the exact key+model that worked so we skip directly to it
const workingOpenRouterConfig = new Map<string, {key: string; model: string}>();

// Lazy/Run-time calling of OpenRouter models with robust fallback routing
async function executeDirectGemini(options: {
  systemPrompt?: string;
  userPrompt: string;
  responseJson?: boolean;
  temperature?: number;
  maxTokens?: number;
  tempId?: string;
}): Promise<string> {
  const allKeys = [
    { key: process.env.GEMINI_API_KEY, label: "primary" },
    { key: process.env.GEMINI_API_KEY_BACKUP, label: "backup" },
  ].filter(k => k.key && k.key.trim() !== "");

  // If this pipeline already exhausted Gemini, skip
  if (options.tempId && geminiExhaustedPipelines.has(options.tempId)) {
    throw new Error("Gemini already exhausted for this pipeline. Fall through to OpenRouter.");
  }

  const candidateKeys = allKeys.filter(k => !brokenGeminiKeys.has(k.key!));

  if (candidateKeys.length === 0) {
    if (options.tempId) geminiExhaustedPipelines.add(options.tempId);
    throw new Error("All Gemini keys have been exhausted/broken. Fall through to OpenRouter.");
  }

  for (const {key, label} of candidateKeys) {
    console.log(`[Gemini] Trying ${label} key...`);
    if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `Gemini ${label} key — attempting...` });
    resetGeminiClient();
    const result = await tryGeminiKey(options, key!, label);
    if (result !== null) return result;
  }

  if (options.tempId) geminiExhaustedPipelines.add(options.tempId);
  const keyLabels = candidateKeys.map(k => k.label).join(" and ");
  throw new Error(`Gemini ${keyLabels} key(s) exhausted.`);
}

async function tryGeminiKey(
  options: {
    systemPrompt?: string;
    userPrompt: string;
    responseJson?: boolean;
    temperature?: number;
    maxTokens?: number;
    tempId?: string;
  },
  apiKey: string,
  keyLabel: string
): Promise<string | null> {
  try {
    console.log(`[Gemini SDK Direct API] Querying model "gemini-2.5-flash" with ${keyLabel} key...`);
    const client = await getGeminiClient(apiKey);
    const config: any = {
      temperature: options.temperature ?? 0.6,
    };
    if (options.systemPrompt) {
      config.systemInstruction = options.systemPrompt;
    }
    if (options.responseJson) {
      config.responseMimeType = "application/json";
    }

    const response = await client.models.generateContent({
      model: "gemini-2.5-flash",
      contents: options.userPrompt,
      config
    });

    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned empty text response.");
    }
    return text;
  } catch (err: any) {
    const errStr = getErrorMessage(err);
    const status = err.status || err.code || (err.error && err.error.code) || (err.error && err.error.status === "INVALID_ARGUMENT" && 400);
    console.error(`[Gemini ${keyLabel}] Key failed: ${errStr.substring(0, 200)}`);
    if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `Gemini ${keyLabel} key failed` });

    if (errStr.includes("API_KEY_INVALID") || errStr.includes("API key not valid")) {
      brokenGeminiKeys.add(apiKey);
    }

    const isQuotaExceeded = status === 402 ||
                            errStr.toLowerCase().includes("exceeded your current quota") ||
                            errStr.toLowerCase().includes("billing details") ||
                            errStr.toLowerCase().includes("check your plan") ||
                            errStr.toLowerCase().includes("out of credits") ||
                            errStr.toLowerCase().includes("quota limit");

    if (isQuotaExceeded) {
      brokenGeminiKeys.add(apiKey);
      if (options.tempId) {
        const existing = generationProgresses.get(options.tempId);
        if (existing) {
          existing.logs = [...existing.logs, {
            type: "system",
            agent: "System Orchestrator",
            message: `❌ Gemini ${keyLabel} API quota exceeded. ${errStr.substring(0, 150)}`,
            timestamp: new Date().toISOString()
          }];
          generationProgresses.set(options.tempId, existing);
        }
      }
    }
  }
  return null;
}

function getErrorMessage(err: any): string {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  const msg = err.message;
  if (typeof msg === "string" && msg.trim()) return msg;
  if (typeof msg === "object" && msg !== null) return JSON.stringify(msg);
  if (err.error && typeof err.error === "object") return JSON.stringify(err.error);
  return String(err);
}

// Make a single OpenRouter API call with a given key and model
async function callOpenRouterSingle(
  apiKey: string,
  model: string,
  messages: any[],
  options: { temperature?: number; maxTokens?: number; responseJson?: boolean }
): Promise<string> {
  const url = "https://openrouter.ai/api/v1/chat/completions";
  const headers = {
    "Authorization": `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "https://ai.studio/build",
    "X-Title": "StartupWiki Info"
  };
  const payload: any = {
    model,
    messages,
    temperature: options.temperature ?? 0.6,
    max_tokens: options.maxTokens ?? 4096,
  };
  if (options.responseJson) payload.response_format = { type: "json_object" };
  const controller = new AbortController();
  // Keep the timeout alive for the full operation (fetch + body read)
  const timeoutId = setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!response.ok) {
      clearTimeout(timeoutId);
      const errorText = await response.text();
      if (response.status === 401) throw new Error(`OpenRouter Key Invalid (401).`);
      if (response.status === 402 || errorText.includes("credits") || errorText.includes("afford")) throw new Error("OpenRouter out of credits (402).");
      throw new Error(`OpenRouter API failed for model ${model} (${response.status}): ${errorText}`);
    }
    const data = await response.json();
    clearTimeout(timeoutId);
    if (data?.error) {
      const errMsg = data.error.message || JSON.stringify(data.error);
      const errCode = data.error.code;
      if (errCode === 401) throw new Error(`OpenRouter Key Invalid (401).`);
      if (errCode === 402 || errMsg.toLowerCase().includes("credits") || errMsg.toLowerCase().includes("afford") || errMsg.toLowerCase().includes("billing")) throw new Error("OpenRouter out of credits (402).");
      throw new Error(`OpenRouter API Error (Code: ${errCode || 'Unknown'}): ${errMsg}`);
    }
    let choiceText = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text;
    if (!choiceText && data?.choices?.[0]?.message) {
      const msgObj = data.choices[0].message;
      choiceText = msgObj.reasoning || msgObj.reasoning_content || msgObj.reasoning_details;
    }
    if (!choiceText) throw new Error(`OpenRouter returned empty content for model ${model}.`);
    return choiceText;
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw err;
  }
}

// Lazy/Run-time calling of OpenRouter models with robust fallback routing
async function callOpenRouter(options: {
  systemPrompt?: string;
  userPrompt: string;
  responseJson?: boolean;
  temperature?: number;
  maxTokens?: number;
  tempId?: string;
}): Promise<string> {
  const hasGeminiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== "";
  const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
  console.log(`[callOpenRouter] Keys - OpenRouter: ${hasOpenRouterKey ? 'set' : 'missing'}, Gemini: ${hasGeminiKey ? 'set' : 'missing'}`);

  let openRouterFailureMsg = "";
  const preferred = options.tempId ? preferredProviderForPipeline.get(options.tempId) : undefined;

  // PRIMARY: Try OpenRouter first (owl-alpha by default)
  if (hasOpenRouterKey && preferred !== 'gemini') {
    const openRouterKeys = [
      process.env.OPENROUTER_API_KEY,
      process.env.OPENROUTER_API_KEY_BACKUP,
    ].filter((k): k is string => !!k && k.trim() !== "");

    const defaultModel = "openrouter/owl-alpha";
    const model = process.env.OPENROUTER_MODEL || defaultModel;

    const messages: any[] = [];
    if (options.systemPrompt) messages.push({ role: "system", content: options.systemPrompt });
    messages.push({ role: "user", content: options.userPrompt });

    // Reuse previously working config if available
    if (options.tempId && workingOpenRouterConfig.has(options.tempId)) {
      const wrk = workingOpenRouterConfig.get(options.tempId)!;
      const keyLabel = wrk.key === process.env.OPENROUTER_API_KEY ? "primary" : "backup";
      console.log(`[OpenRouter] Reusing previously working config: ${keyLabel} key, model ${wrk.model}`);
      if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `OpenRouter ${keyLabel} key — reusing ${wrk.model} (previously worked)` });
      try {
        const directResult = await callOpenRouterSingle(wrk.key, wrk.model, messages, options);
        return directResult;
      } catch (err: any) {
        console.warn(`[OpenRouter] Previously working config failed: ${keyLabel} / ${wrk.model} — ${getErrorMessage(err)}`);
        workingOpenRouterConfig.delete(options.tempId);
      }
    }

    let lastError: Error | null = null;
    let lastKeyLabel = "";

    // Build attempts: custom model first (if set), then owl-alpha, then free fallback
    const primaryKey = openRouterKeys[0];
    const backupKey = openRouterKeys.length > 1 ? openRouterKeys[1] : undefined;
    const favModel = process.env.OPENROUTER_MODEL || "openrouter/owl-alpha";
    const fallbackModels = [
      favModel,
      "openrouter/owl-alpha",
      "openrouter/free",
      "openai/gpt-4o-mini",
      "anthropic/claude-3-5-haiku",
      "meta-llama/llama-3.2-3b-instruct"
    ].filter((m, i, a) => a.indexOf(m) === i && m && m.trim() !== "");
    const allKeys = [primaryKey, backupKey].filter((k): k is string => !!k);
    const attempts: { key: string; label: string; model: string }[] = [];
    for (const k of allKeys) {
      const label = k === primaryKey ? "primary" : "backup";
      for (const m of fallbackModels) {
        attempts.push({ key: k, label, model: m });
      }
    }

    for (const { key: apiKey, label: keyLabel, model: attemptModel } of attempts) {
      lastKeyLabel = keyLabel;
      let timeoutId: any = null;
      try {
        console.log(`[OpenRouter ${keyLabel}] Attempting generation with model: ${attemptModel}`);
        if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `OpenRouter ${keyLabel} key — trying ${attemptModel}...` });

        const url = "https://openrouter.ai/api/v1/chat/completions";
        const headers: Record<string, string> = {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://ai.studio/build",
          "X-Title": "StartupWiki Info"
        };

        const payload: any = {
          model: attemptModel,
          messages,
          temperature: options.temperature ?? 0.6,
          max_tokens: options.maxTokens ?? 4096,
        };
        if (options.responseJson) payload.response_format = { type: "json_object" };

        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), 60000);
        const response = await fetch(url, {
          method: "POST", headers, body: JSON.stringify(payload), signal: controller.signal
        });
        if (timeoutId) clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          if (response.status === 401) throw new Error(`OpenRouter Key Invalid (401).`);
          if (response.status === 402 || errorText.includes("credits") || errorText.includes("afford")) throw new Error("OpenRouter out of credits (402).");
          throw new Error(`OpenRouter API failed for model ${attemptModel} (${response.status}): ${errorText}`);
        }

        const data = await response.json();
        if (data?.error) {
          const errMsg = data.error.message || JSON.stringify(data.error);
          const errCode = data.error.code;
          if (errCode === 401) throw new Error(`OpenRouter Key Invalid (401).`);
          if (response.status === 402 || errCode === 402 || errMsg.toLowerCase().includes("credits") || errMsg.toLowerCase().includes("afford") || errMsg.toLowerCase().includes("billing"))
            throw new Error("OpenRouter out of credits (402).");
          throw new Error(`OpenRouter API Error (Code: ${errCode || 'Unknown'}): ${errMsg}`);
        }

        let choiceText = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text;
        if (!choiceText && data?.choices?.[0]?.message) {
          const msgObj = data.choices[0].message;
          choiceText = msgObj.reasoning || msgObj.reasoning_content || msgObj.reasoning_details;
        }
        if (!choiceText) throw new Error(`OpenRouter returned empty content for model ${attemptModel}.`);

        console.log(`[OpenRouter ${keyLabel}] Generation succeeded using model: ${attemptModel}`);
        if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `OpenRouter ${keyLabel} key — ${attemptModel} succeeded!` });
        successfulOpenRouterModels.add(attemptModel);
        if (options.tempId) {
          preferredProviderForPipeline.set(options.tempId, 'openrouter');
          workingOpenRouterConfig.set(options.tempId, {key: apiKey, model: attemptModel});
        }
        return choiceText;
      } catch (err: any) {
        if (timeoutId) clearTimeout(timeoutId);
        lastError = err;
        const errText = String(err.message || err);
        if (errText.includes("Key Invalid") || errText.includes("401")) {
          console.warn(`[OpenRouter ${keyLabel}] Invalid API key (401). Skipping remaining attempts with this key.`);
          continue;
        }
        if (errText.includes("404") || errText.toLowerCase().includes("no endpoints found") || errText.toLowerCase().includes("unavailable") || errText.toLowerCase().includes("not found")) {
          brokenOpenRouterModels.add(attemptModel);
          successfulOpenRouterModels.delete(attemptModel);
        } else if (errText.includes("429") || errText.toLowerCase().includes("rate limit") || errText.toLowerCase().includes("rate-limited")) {
          rateLimitedOpenRouterModels.set(attemptModel, Date.now() + 45000);
          successfulOpenRouterModels.delete(attemptModel);
        }
        const shortReason = errText.substring(0, 80);
        if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `OpenRouter ${keyLabel} — ${attemptModel} failed: ${shortReason}` });
        if (errText.includes("out of credits") || errText.includes("402")) continue;
        console.warn(`[OpenRouter ${keyLabel}] Call failed for model ${attemptModel}:`, errText);
      }
    }

    if (options.tempId) {
      workingOpenRouterConfig.delete(options.tempId);
      // Clear preferred flag so Gemini isn't blocked by stale 'openrouter' preference
      if (preferred === 'openrouter') preferredProviderForPipeline.delete(options.tempId);
    }
    openRouterFailureMsg = lastError?.message || 'Unknown error';
    console.warn(`[Priority] OpenRouter failed (${openRouterFailureMsg}), falling back to Gemini...`);
    if (options.tempId) broadcastStream(options.tempId, "agent", { agent: "System Orchestrator", content: `OpenRouter failed, trying Gemini...` });
  }

  // FALLBACK: Try Gemini if OpenRouter failed or was skipped
  // Re-read preferred from map (may have been cleared by OpenRouter failure above)
  const currentPreferred = options.tempId ? preferredProviderForPipeline.get(options.tempId) : undefined;
  const geminiExhausted = options.tempId ? geminiExhaustedPipelines.has(options.tempId) : false;
  if (hasGeminiKey && currentPreferred !== 'openrouter' && !geminiExhausted) {
    try {
      console.log("[Priority] Attempting Gemini as fallback...");
      const result = await executeDirectGemini(options);
      if (options.tempId) preferredProviderForPipeline.set(options.tempId, 'gemini');
      return result;
    } catch (geminiErr: any) {
      const geminiMsg = getErrorMessage(geminiErr);
      console.warn("[Priority] Gemini fallback also failed:", geminiMsg);
      if (options.tempId && preferred === 'gemini') preferredProviderForPipeline.delete(options.tempId);
      const combinedMsg = openRouterFailureMsg
        ? `Both APIs failed. OpenRouter: ${openRouterFailureMsg} | Gemini: ${geminiMsg}`
        : `Gemini fallback failed: ${geminiMsg}`;
      throw new Error(combinedMsg);
    }
  }

  if (openRouterFailureMsg) {
    throw new Error(`All OpenRouter generation attempts failed. Last error: ${openRouterFailureMsg}`);
  }
  console.error(`[callOpenRouter] No API keys available. OpenRouter: ${!!process.env.OPENROUTER_API_KEY}, Gemini: ${!!process.env.GEMINI_API_KEY}`);
  throw new Error("No available API Keys. Please configure GEMINI_API_KEY or OPENROUTER_API_KEY in Settings > Secrets.");
}

// Make a single streaming OpenRouter call (used by Agent-4 for token-by-token SSE output)
async function streamOpenRouterModel(
  apiKey: string,
  model: string,
  options: { systemPrompt?: string; userPrompt: string; responseJson?: boolean; temperature?: number; maxTokens?: number },
  tempId: string
): Promise<string> {
  const payload: any = {
    model,
    messages: [
      ...(options.systemPrompt ? [{ role: "system", content: options.systemPrompt }] : []),
      { role: "user", content: options.userPrompt },
    ],
    temperature: options.temperature ?? 0.6,
    max_tokens: options.maxTokens ?? 4096,
    stream: true,
  };
  if (options.responseJson) payload.response_format = { type: "json_object" };

  const streamController = new AbortController();
  const streamTimeout = setTimeout(() => streamController.abort(), 120000);
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://ai.studio/build",
      "X-Title": "StartupWiki Info",
    },
    body: JSON.stringify(payload),
    signal: streamController.signal
  });
  clearTimeout(streamTimeout);

  if (!response.ok) {
    const errText = await response.text();
    if (response.status === 402 || errText.includes("credits")) {
      throw new Error("OpenRouter out of credits (402).");
    }
    throw new Error(`OpenRouter ${model} failed (${response.status}): ${errText}`);
  }

  let fullText = "";
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  streamLoop: while (true) {
    const { done, value } = await readStreamChunk(reader, 45000);
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const data = trimmed.slice(6);
      if (data === "[DONE]") break streamLoop;
      try {
        const parsed = JSON.parse(data);
        const token = parsed.choices?.[0]?.delta?.content || "";
        if (token) {
          fullText += token;
          broadcastStream(tempId, "token", { text: token });
        }
      } catch { /* skip malformed JSON chunks */ }
    }
  }

  const resultText = fullText.trimEnd();
  if (!resultText) {
    throw new Error(`Streaming model ${model} returned empty output.`);
  }
  if (!resultText.endsWith("}") && !resultText.endsWith("]")) {
    console.warn(`[streamOpenRouterModel] ${model} returned truncated output (missing closing brace/bracket). Returning partial text.`);
  }
  return fullText;
}

// Streaming variant for Agent-4 — broadcasts tokens to SSE clients in real-time
async function streamAgent4Generation(
  options: {
    systemPrompt?: string;
    userPrompt: string;
    responseJson?: boolean;
    temperature?: number;
    maxTokens?: number;
    tempId?: string;
  },
  tempId: string
): Promise<string> {
  const hasGeminiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== "";
  const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
  const preferred = preferredProviderForPipeline.get(tempId);
  let fullText = "";
  let openRouterFailed = false;

  // Clear stale non-streaming working config — streaming Agent-4 needs its own model fallback chain
  workingOpenRouterConfig.delete(tempId);

  // PRIMARY: Try OpenRouter streaming first (owl-alpha by default)
  if (hasOpenRouterKey && preferred !== 'gemini') {
    const openRouterKeys = [
      process.env.OPENROUTER_API_KEY,
      process.env.OPENROUTER_API_KEY_BACKUP,
    ].filter((k): k is string => !!k && k.trim() !== "");

    // Reuse previously working config if available
    if (workingOpenRouterConfig.has(tempId)) {
      const wrk = workingOpenRouterConfig.get(tempId)!;
      const keyLabel = wrk.key === process.env.OPENROUTER_API_KEY ? "primary" : "backup";
      broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: OpenRouter ${keyLabel} — reusing ${wrk.model} (previously worked)` });
      try {
        const streamResult = await streamOpenRouterModel(wrk.key, wrk.model, options, tempId);
        preferredProviderForPipeline.set(tempId, 'openrouter');
        return streamResult;
      } catch (err: any) {
        console.warn(`[streamAgent4] Previously working OpenRouter config failed: ${getErrorMessage(err)}`);
        workingOpenRouterConfig.delete(tempId);
      }
    }

    // Build attempts: custom model first, then owl-alpha, then free fallback
    const favModel = process.env.OPENROUTER_MODEL || "openrouter/owl-alpha";
    const streamFallbackModels = [
      favModel,
      "openrouter/owl-alpha",
      "openrouter/free"
    ].filter((m, i, a) => a.indexOf(m) === i && m && m.trim() !== "");
    const primaryKey = openRouterKeys[0];
    const backupKey = openRouterKeys.length > 1 ? openRouterKeys[1] : undefined;
    const streamAttempts: { key: string; label: string; model: string }[] = [];
    const allStreamKeys = [primaryKey, backupKey].filter((k): k is string => !!k);
    for (const k of allStreamKeys) {
      const label = k === primaryKey ? "primary" : "backup";
      for (const m of streamFallbackModels) {
        streamAttempts.push({ key: k, label, model: m });
      }
    }

    for (const { key: apiKey, label: keyLabel, model: attemptModel } of streamAttempts) {
      broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: OpenRouter ${keyLabel} — trying ${attemptModel}...` });
      try {
        const payload: any = {
          model: attemptModel,
          messages: [
            ...(options.systemPrompt ? [{ role: "system", content: options.systemPrompt }] : []),
            { role: "user", content: options.userPrompt },
          ],
          temperature: options.temperature ?? 0.6,
          max_tokens: options.maxTokens ?? 4096,
          stream: true,
        };
        if (options.responseJson) payload.response_format = { type: "json_object" };

        const streamController = new AbortController();
        const streamTimeout = setTimeout(() => streamController.abort(), 120000);
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://ai.studio/build",
            "X-Title": "StartupWiki Info",
          },
          body: JSON.stringify(payload),
          signal: streamController.signal
        });
        clearTimeout(streamTimeout);

        if (!response.ok) {
          const errText = await response.text();
          if (response.status === 402 || errText.includes("credits")) throw new Error("OpenRouter out of credits (402).");
          throw new Error(`OpenRouter ${attemptModel} failed (${response.status}): ${errText}`);
        }

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        streamLoop: while (true) {
          const { done, value } = await readStreamChunk(reader, 45000);
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data: ")) continue;
            const data = trimmed.slice(6);
            if (data === "[DONE]") break streamLoop;
            try {
              const parsed = JSON.parse(data);
              const token = parsed.choices?.[0]?.delta?.content || "";
              if (token) {
                fullText += token;
                broadcastStream(tempId, "token", { text: token });
              }
            } catch { /* skip malformed JSON chunks */ }
          }
        }

        // Detect truncated output: warn but accept partial output
        const trimmedText = fullText.trimEnd();
        if (!trimmedText) {
          throw new Error(`Model ${attemptModel} returned empty output.`);
        }
        if (!trimmedText.endsWith("}") && !trimmedText.endsWith("]")) {
          console.warn(`[streamAgent4] OpenRouter ${attemptModel} returned truncated output. Using partial text.`);
        }

        broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: OpenRouter ${keyLabel} — ${attemptModel} succeeded!` });
        preferredProviderForPipeline.set(tempId, 'openrouter');
        workingOpenRouterConfig.set(tempId, {key: apiKey, model: attemptModel});
        return fullText;
      } catch (err: any) {
        const errStr = getErrorMessage(err);
        broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: OpenRouter ${keyLabel} — ${attemptModel} failed: ${errStr.substring(0, 80)}` });
        console.warn(`[streamAgent4] OpenRouter ${keyLabel} key, model ${attemptModel} failed:`, errStr);
        fullText = "";
      }
    }

    openRouterFailed = true;
    workingOpenRouterConfig.delete(tempId);
    if (preferred === 'openrouter') preferredProviderForPipeline.delete(tempId);
    broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: OpenRouter failed, trying Gemini fallback...` });
  }

  // FALLBACK: Try Gemini streaming if OpenRouter failed or was skipped
  const currentPref = preferredProviderForPipeline.get(tempId);
  const geminiExhausted = geminiExhaustedPipelines.has(tempId);
  if (hasGeminiKey && currentPref !== 'openrouter' && !geminiExhausted) {
    const allKeys = [
      process.env.GEMINI_API_KEY,
      process.env.GEMINI_API_KEY_BACKUP,
    ].filter((k): k is string => !!k && k.trim() !== "" && !brokenGeminiKeys.has(k));

    for (const apiKey of allKeys) {
      const keyLabel = apiKey === process.env.GEMINI_API_KEY ? "primary" : "backup";
      broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: `Agent-4: Gemini ${keyLabel} key — attempting...` });
      resetGeminiClient();
      try {
    const client = await getGeminiClient(apiKey);
        const config: any = { temperature: options.temperature ?? 0.6 };
        if (options.systemPrompt) config.systemInstruction = options.systemPrompt;
        if (options.responseJson) config.responseMimeType = "application/json";

        const stream = await client.models.generateContentStream({
          model: "gemini-2.5-flash",
          contents: options.userPrompt,
          config,
        });

        for await (const chunk of stream) {
          const token = chunk.text || "";
          if (token) {
            fullText += token;
            broadcastStream(tempId, "token", { text: token });
          }
        }

        const geminiTrimmed = fullText.trimEnd();
        if (!geminiTrimmed) {
          throw new Error(`Gemini returned empty output.`);
        }
        if (!geminiTrimmed.endsWith("}") && !geminiTrimmed.endsWith("]")) {
          console.warn(`[streamAgent4] Gemini returned truncated output. Using partial text.`);
        }

        preferredProviderForPipeline.set(tempId, 'gemini');
        return fullText;
      } catch (err: any) {
        const errStr = getErrorMessage(err);
        const status = err.status || err.code;
        const isRateLimit = status === 429 || errStr.includes("please retry in") || errStr.includes("rate limit");
        if (errStr.includes("API_KEY_INVALID") || errStr.includes("API key not valid")) {
          brokenGeminiKeys.add(apiKey);
        } else if (status === 402) {
          brokenGeminiKeys.add(apiKey);
        } else if (!isRateLimit && (errStr.toLowerCase().includes("quota") || errStr.toLowerCase().includes("credits"))) {
          brokenGeminiKeys.add(apiKey);
        }
        console.warn(`[streamAgent4] Gemini ${apiKey === process.env.GEMINI_API_KEY ? 'primary' : 'backup'} key failed:`, errStr);
        fullText = "";
      }
    }
    geminiExhaustedPipelines.add(tempId);
  }

  const finalError = openRouterFailed ? "OpenRouter and Gemini both failed. Please check API keys and credits." : "All streaming generation attempts failed.";
  broadcastStream(tempId, "error", { error: finalError });
  throw new Error(finalError);
}

// Helper to escape unescaped double-quotes within a string literal
function escapeUnescapedQuotes(str: string): string {
  let result = "";
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"') {
      // Count consecutive backslashes preceding this quote
      let bsCount = 0;
      let j = i - 1;
      while (j >= 0 && str[j] === '\\') {
        bsCount++;
        j--;
      }
      if (bsCount % 2 === 0) {
        // Even number of backslashes (including zero) means it is unescaped
        result += '\\"';
      } else {
        // Odd means it is already escaped (e.g. \")
        result += '"';
      }
    } else {
      result += char;
    }
  }
  return result;
}

// Line-by-line repair of unescaped quotes in JSON strings
function repairBadQuotesInJSON(jsonStr: string): string {
  const lines = jsonStr.split("\n");
  const repairedLines = lines.map(line => {
    // 1. Key-value string properties: "key": "value"
    // Regex matches typical JSON indent property starting with a quoted string key,
    // separated by a colon and optional spaces, starts with a double quote for value,
    // and ends with either/or a closing quote, optional trailing comma, and optional whitespace.
    const kvMatch = line.match(/^(\s*"[^"]+"\s*:\s*")([\s\S]*)("\s*,?\s*)$/);
    if (kvMatch) {
      const prefix = kvMatch[1];
      const val = kvMatch[2];
      const suffix = kvMatch[3];
      return prefix + escapeUnescapedQuotes(val) + suffix;
    }

    // 2. String elements in arrays: e.g. "value", or "value"
    // This executes only on lines containing a standalone string element (not a key-value or punctuation line)
    if (line.trim().startsWith('"') && !line.includes(':') && (line.trim().endsWith('"') || line.trim().endsWith('",'))) {
      const arrMatch = line.match(/^(\s*")([\s\S]*)("\s*,?\s*)$/);
      if (arrMatch) {
        const prefix = arrMatch[1];
        const val = arrMatch[2];
        const suffix = arrMatch[3];
        return prefix + escapeUnescapedQuotes(val) + suffix;
      }
    }

    return line;
  });

  return repairedLines.join("\n");
}

// Resilient JSON extractor to cleanly parse structured responses even when models include markdown fences or unescaped quotes
function cleanAndParseJSON(text: string): any {
  let cleaned = text.trim();
  
  // Strip Markdown code block markers (like ```json ... ``` or just ``` ... ```)
  const match = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (match && match[1]) {
    cleaned = match[1].trim();
  } else {
    // Locate the first '{' and last '}' to handle any inline/conversational prefixes
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
  }

  // Attempt code-first string repair to sanitize quotes and comments
  let repaired = cleaned;
  try {
    repaired = repairBadQuotesInJSON(cleaned);
    // Strip trailing commas before closing braces/brackets to avoid parsing errors
    repaired = repaired.replace(/,\s*([\]}])/g, "$1");
  } catch (repairErr) {
    console.warn("[JSON Repair] Code-first quote repair encountered an error:", repairErr);
  }

  try {
    return JSON.parse(repaired);
  } catch (err: any) {
    // Try original cleaned as a fallback
    try {
      return JSON.parse(cleaned);
    } catch (fallbackErr) {
      console.error("Failed to parse clean JSON. Raw text:", text);
      console.error("Cleaned text was:", cleaned);
      console.error("Repaired text was:", repaired);
      throw new Error(`Failed to parse AI structure as JSON: ${err.message}. Original output was: ${text.substring(0, 300)}...`);
    }
  }
}

// Resilient async JSON extractor that attempts LLM-based repairs on malformed strings
async function cleanAndParseJSONAsync(text: string, tempId?: string): Promise<any> {
  try {
    return cleanAndParseJSON(text);
  } catch (err: any) {
    console.warn("[JSON Parse Fallback] Standard parse failed. Attempting LLM-based JSON repair...", err.message);
    
    if (tempId) {
      const existing = generationProgresses.get(tempId);
      if (existing) {
        existing.logs = [...existing.logs, {
          type: "system",
          agent: "System Orchestrator",
          message: `⚠️ Minor styling or format error detected in JSON response. Automatically repairing JSON using direct model call...`,
          timestamp: new Date().toISOString()
        }];
        generationProgresses.set(tempId, existing);
      }
    }

    try {
      // Prompt direct Gemini to fix this malformed JSON
      const repairPrompt = `You are a strict JSON Repair Agent. Fix the following broken/malformed JSON string. 
Ensure it is 100% valid, parseable JSON. Do NOT include any explanations, markdown code blocks, or conversational text outside of the JSON object.
Make sure all keys are properly quoted and all brackets and parentheses match perfectly.

Malformed JSON content to fix:
${text}`;

      const fixedText = await callOpenRouter({
        userPrompt: repairPrompt,
        systemPrompt: "You are a strict JSON Repair Agent. Output 100% valid parsed stringified JSON ONLY.",
        responseJson: true,
        temperature: 0.1,
        tempId
      });

      return cleanAndParseJSON(fixedText);
    } catch (repairError: any) {
      console.error("[JSON Repair Failed] Resilient LLM-based repair failed too:", repairError.message);
      
      // If model repair fails, build a safe, fully initialized default fallback structure matching the StartupProfile schema
      console.warn("[JSON Resilient Fallback] Constructing default fallback profile to prevent crash.");
      return {
        logoEmoji: "🚀",
        summary: "An emerging startup focused on technological innovation and market growth.",
        editorialSpotlight: {
          paragraphs: [
            "This enterprise is actively seeking to expand its operational footprint and technological advantages.",
            "Initial evaluations suggest potential alignment with current industry trends and digital transformations."
          ],
          verdict: "Verdict — A high-potential early-stage startup with viable growth opportunities."
        },
        metrics: [
          { label: "STAGE", value: "Early Stage", context: "" },
          { label: "VALUATION", value: "Not disclosed", context: "" },
          { label: "MEMBERS", value: "Not disclosed", context: "" },
          { label: "FOUNDERS", value: "Not disclosed", context: "" },
          { label: "HQ", value: "Not disclosed", context: "" },
          { label: "BACKERS", value: "Not disclosed", context: "" }
        ],
        features: [
          { name: "Core Product Platform", description: "Proprietary software or service delivering value to target users." },
          { name: "Scalable Infrastructure", description: "Engineered for rapid user growth and reliable service delivery." },
          { name: "User-Friendly Interface", description: "Designed with modern intuitive layouts and rapid responsiveness." },
          { name: "Advanced Automation", description: "Streamlined processes to enhance efficiency and reduce human error." }
        ],
        swotAnalysis: {
          strengths: ["Strong core concept", "Skilled initial team", "Scalable potential"],
          weaknesses: ["Early stage brand awareness", "Limited resources", "Pre-revenue operations"],
          opportunities: ["Unserved market segments", "Favorable regulatory shifts", "Product line expansion"],
          threats: ["Intense market competition", "Rapidly changing tech standards", "Macroeconomic factors"]
        },
        bullCase: [
          "Rapid adoption by early users creates defensive competitive moats.",
          "High customer lifetime value coupled with low organic customer acquisition cost.",
          "Dominant category leadership of emerging high-growth industries."
        ],
        bearCase: [
          "Longer than expected sales cycles or integration delays slowing growth.",
          "Competitors with deeper capitalization launching similar features.",
          "Regulatory obstacles in key jurisdictions."
        ],
        competitors: [
          { name: "Existing Incumbents", description: "Traditional service providers with established brand recognition.", differentiation: "Modern cloud-native agility and significantly faster deployment times." }
        ],
        timeline: [
          { date: "Founding", event: "Company Incorporation", description: "The startup was legally incorporated and began initial product concepts." }
        ],
        team: [
          { name: "Founding Team", role: "Co-Founder", bioSnippet: "Experienced sector specialists leading current execution and strategy." }
        ],
        fundingRounds: [
          { roundName: "Seed Round", amount: "Not disclosed", date: "Not disclosed", leadInvestors: "Undisclosed Investors" }
        ],
        news: [
          { headline: "Product Launch Unveiled", abstract: "The company officially rolled out its core services to active early beta testers.", publisher: "StartupNews", date: "Recent" }
        ],
        businessModel: {
          revenueStreams: ["Subscription model fees"],
          customerSegments: ["SMB and Enterprise users"],
          pricingStrategy: "Competitive value-based pricing tier"
        },
        news_model_confidence: "NOT_FOUND",
        founded_year_confidence: "NOT_FOUND"
      };
    }
  }
}

const PLACEHOLDER_STRINGS: Set<string> = new Set([
  "",
  "—",
  "-",
  "n/a",
  "na",
  "tbd",
  "to be determined",
  "unknown",
  "undisclosed",
  "not disclosed",
  "not_found",
  "notfound",
  "none",
  "null",
  "no company description available.",
  "no editorial verdict available.",
  "no public revenue disclosed",
  "not available",
  "no editorial verdict",
  "no description available",
  "metric",
  "product",
  "competitor",
  "executive",
  "general",
  "milestone",
  "news article",
  "not specified",
  "innovative startup specialized in",
  "create a realistic background",
  "no information available",
  "no data available",
]);

const URL_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^https?:\/\/(www\.)?linkedin\.com\/search\/results\/people\//i,
  /^https?:\/\/(www\.)?google\.com\/search\?/i,
  /^https?:\/\/(www\.)?example\.com\//i,
  /^https?:\/\/linkedin\.com\/search\//i,
];

function isPlaceholderString(v: any): boolean {
  if (typeof v !== "string") return false;
  return PLACEHOLDER_STRINGS.has(v.trim().toLowerCase());
}

function isPlaceholderUrl(v: any): boolean {
  if (typeof v !== "string") return false;
  const t = v.trim();
  if (!t) return true;
  if (isPlaceholderString(t)) return true;
  return URL_PLACEHOLDER_PATTERNS.some((p) => p.test(t));
}

function isEmptyOrPlaceholder(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t) return true;
    if (isPlaceholderString(t)) return true;
    return false;
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return true;
    return v.every((x) => isEmptyOrPlaceholder(x));
  }
  if (typeof v === "object") {
    return Object.values(v).every((x) => isEmptyOrPlaceholder(x));
  }
  if (typeof v === "number") return v === 0;
  if (typeof v === "boolean") return false;
  return false;
}

function sanitizeStartupProfile(raw: any): any {
  if (!raw || typeof raw !== "object") raw = {};
  const safeArr = (a: any): any[] => Array.isArray(a) ? a : [];
  const safeStr = (v: any): string | null => {
    if (v === null || v === undefined) return null;
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (!t) return null;
    if (isPlaceholderString(t)) return null;
    return t;
  };
  const safeStrOrFallback = (v: any, fallback: string): string => {
    const r = safeStr(v);
    return r === null ? fallback : r;
  };
  const safeStrArr = (a: any): string[] =>
    safeArr(a).map((v) => String(v ?? "")).filter((v) => v && v.trim() !== "");
  const safeBool = (v: any, def: boolean = false): boolean => typeof v === "boolean" ? v : def;
  const safeUrl = (v: any): string | null => {
    if (v === null || v === undefined) return null;
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (!t || isPlaceholderUrl(t)) return null;
    return t;
  };

  const s = (obj: any, key: string, def: any) =>
    obj && typeof obj[key] !== "undefined" ? obj[key] : def;

  return {
    header: {
      logo: s(raw.header, "logo", raw.logoEmoji || ""),
      name: s(raw.header, "name", ""),
      tagline: s(raw.header, "tagline", ""),
      foundedYear: s(raw.header, "foundedYear", ""),
      hq: s(raw.header, "hq", ""),
      employeeCount: s(raw.header, "employeeCount", ""),
      website: s(raw.header, "website", ""),
      stage: s(raw.header, "stage", ""),
    },
    theTake: safeStr(raw.theTake) ?? null,
    quickStats: safeArr(raw.quickStats)
      .map((q: any) => ({
        label: safeStr(q.label),
        value: safeStr(q.value),
        verified: safeBool(q.verified, false),
      }))
      // Keep all items with valid labels even if values are placeholder markers like "—"
      .filter((q: any) => q.label !== null)
      .map((q: any) => ({
        label: q.label || "Metric",
        value: q.value || "—",
        verified: q.verified,
      })),
    about: safeStr(raw.about) ?? null,
    latestSignal: safeArr(raw.latestSignal)
      .map((n: any) => ({
        headline: safeStr(n.headline),
        abstract: safeStr(n.abstract),
        publisher: safeStr(n.publisher),
        date: safeStr(n.date),
        url: safeUrl(n.url),
      }))
      .filter((n: any) => n.headline !== null || n.abstract !== null),
    fundingRounds: safeArr(raw.fundingRounds).map((r: any) => ({
      date: safeStr(r.date),
      roundType: safeStr(r.roundType) ?? safeStr(r.roundName),
      amount: safeStr(r.amount),
      leadInvestors: safeStr(r.leadInvestors),
      valuationAtRound: safeStr(r.valuationAtRound),
      sourceUrl: safeUrl(r.sourceUrl),
    })),
    valuationHistory: safeArr(raw.valuationHistory).map((v: any) => ({
      round: safeStr(v.round),
      valuation: safeStr(v.valuation),
      date: safeStr(v.date),
    })),
    keyFinancialMetrics: {
      grossMargin: safeStr(s(raw.keyFinancialMetrics, "grossMargin", null)),
      ltvCac: safeStr(s(raw.keyFinancialMetrics, "ltvCac", null)),
      paybackPeriod: safeStr(s(raw.keyFinancialMetrics, "paybackPeriod", null)),
      arr: safeStr(s(raw.keyFinancialMetrics, "arr", null)),
    },
    revenueStatus: {
      text: safeStr(s(raw.revenueStatus, "text", null)),
      sourced: safeBool(s(raw.revenueStatus, "sourced", false)),
      source: safeUrl(s(raw.revenueStatus, "source", null)),
    },
    capTableSummary: safeArr(raw.capTableSummary).map((c: any) => ({
      investor: safeStr(c.investor),
      tier: safeStr(c.tier),
      notes: safeStr(c.notes),
    })),
    investorCards: safeArr(raw.investorCards).map((c: any) => ({
      firmName: safeStr(c.firmName),
      tier: safeStr(c.tier),
      roundsParticipated: safeStrArr(c.roundsParticipated),
      totalEstimatedCheck: safeStr(c.totalEstimatedCheck),
      fundStageFocus: safeStr(c.fundStageFocus),
      profileUrl: safeUrl(c.profileUrl),
    })),
    roundByRound: safeArr(raw.roundByRound).map((r: any) => ({
      round: safeStr(r.round),
      investors: safeArr(r.investors).map((i: any) => ({
        name: safeStr(i.name),
        role: safeStr(i.role),
      })),
    })),
    notableAngels: safeArr(raw.notableAngels).map((a: any) => ({
      name: safeStr(a.name),
      background: safeStr(a.background),
      linkedInUrl: safeUrl(a.linkedInUrl),
    })),
    products: safeArr(raw.products).map((p: any) => ({
      name: safeStrOrFallback(p.name, "Product"),
      description: safeStr(p.description),
      category: safeStr(p.category) ?? "software",
      deploymentStatus: safeStr(p.deploymentStatus) ?? "live",
      longDescription: safeStr(p.longDescription),
      keySpecs: safeStr(p.keySpecs),
      knownCustomers: safeStrArr(p.knownCustomers),
      differentiators: safeStr(p.differentiators),
    })),
    pricingModel: safeStr(raw.pricingModel),
    integrationEcosystem: safeStrArr(raw.integrationEcosystem),
    techStack: safeArr(raw.techStack).map((t: any) => ({
      category: safeStr(t.category),
      technologies: safeStrArr(t.technologies),
      plainEnglishExplanation: safeStr(t.plainEnglishExplanation),
    })),
    proprietaryTech: safeArr(raw.proprietaryTech).map((p: any) => ({
      name: safeStr(p.name),
      description: safeStr(p.description),
      category: safeStr(p.category),
      keySpecs: safeStr(p.keySpecs),
      differentiators: safeStr(p.differentiators),
      plainEnglishExplanation: safeStr(p.plainEnglishExplanation),
    })),
    coreIP: {
      patents: safeArr(s(raw.coreIP, "patents", [])).map((p: any) => ({
        title: safeStrOrFallback(p.title, ""),
        status: safeStrOrFallback(p.status, ""),
        url: safeUrl(p.url) ?? "",
      })),
      proprietarySystems: safeStrArr(s(raw.coreIP, "proprietarySystems", [])),
      keyClaims: safeStrArr(s(raw.coreIP, "keyClaims", [])),
    },
    differentiationFlags: {
      technicallyNovel: safeStrArr(s(raw.differentiationFlags, "technicallyNovel", [])),
      commerciallyPositioned: safeStrArr(s(raw.differentiationFlags, "commerciallyPositioned", [])),
    },
    marketSize: {
      tam: safeStr(s(raw.marketSize, "tam", null)),
      sam: safeStr(s(raw.marketSize, "sam", null)),
      som: safeStr(s(raw.marketSize, "som", null)),
    },
    marketDrivers: safeStrArr(raw.marketDrivers),
    competitiveMatrix: safeArr(raw.competitiveMatrix).map((c: any) => ({
      name: safeStrOrFallback(c.name, "Competitor"),
      type: safeStr(c.type) ?? "direct",
      funding: safeStr(c.funding),
      headcount: safeStr(c.headcount),
      keyDifferentiator: safeStr(c.keyDifferentiator),
      moatSummary: safeStr(c.moatSummary),
    })),
    riskRegister: safeArr(raw.riskRegister).map((r: any) => ({
      category: safeStr(r.category) ?? "Execution",
      description: safeStr(r.description),
      mitigation: safeStr(r.mitigation),
      severity: safeStr(r.severity) ?? "medium",
      confidence: safeStr(r.confidence) ?? "unverified",
    })),
    regulatoryEnvironment: {
      relevantLaws: safeStrArr(s(raw.regulatoryEnvironment, "relevantLaws", [])),
      oversightBodies: safeStrArr(s(raw.regulatoryEnvironment, "oversightBodies", [])),
      pendingLegislation: safeStrArr(s(raw.regulatoryEnvironment, "pendingLegislation", [])),
      notes: safeStr(s(raw.regulatoryEnvironment, "notes", null)),
    },
    leadership: safeArr(raw.leadership).map((l: any) => ({
      name: safeStrOrFallback(l.name, "Executive"),
      title: safeStr(l.title),
      initials: safeStrOrFallback(l.initials, l.name ? l.name.split(" ").map((s: string) => s[0]).join("").toUpperCase() : "?"),
      background: safeStr(l.background),
      linkedInUrl: safeUrl(l.linkedInUrl),
    })),
    boardOfDirectors: safeArr(raw.boardOfDirectors).map((b: any) => ({
      name: safeStr(b.name),
      title: safeStr(b.title),
      affiliation: safeStr(b.affiliation),
      isInvestorSeat: safeBool(b.isInvestorSeat, false),
    })),
    keyHiresDepartures: {
      notableHires: safeArr(s(raw.keyHiresDepartures, "notableHires", [])).map((h: any) => ({
        name: safeStr(h.name),
        title: safeStr(h.title),
        date: safeStr(h.date),
        previousCompany: safeStr(h.previousCompany),
      })),
      notableDepartures: safeArr(s(raw.keyHiresDepartures, "notableDepartures", [])).map((d: any) => ({
        name: safeStr(d.name),
        title: safeStr(d.title),
        date: safeStr(d.date),
      })),
    },
    orgSizeByFunction: safeArr(raw.orgSizeByFunction).map((o: any) => ({
      function: safeStrOrFallback(o.function, "General"),
      percentage: safeStr(o.percentage),
    })),
    gtmMotion: safeStr(raw.gtmMotion),
    targetCustomerSegments: safeArr(raw.targetCustomerSegments).map((s: any) => ({
      segment: safeStr(s.segment),
      tags: safeStrArr(s.tags),
    })),
    distributionChannels: safeStrArr(raw.distributionChannels),
    salesCycleSignal: {
      estimatedCycleLength: safeStr(s(raw.salesCycleSignal, "estimatedCycleLength", null)),
      dealSizeRange: safeStr(s(raw.salesCycleSignal, "dealSizeRange", null)),
    },
    knownCustomers: safeArr(raw.knownCustomers).map((c: any) => ({
      name: safeStr(c.name),
      description: safeStr(c.description),
      isPublic: safeBool(c.isPublic, false),
    })),
    partnershipEcosystem: safeArr(raw.partnershipEcosystem).map((p: any) => ({
      partner: safeStr(p.partner),
      type: safeStr(p.type),
      description: safeStr(p.description),
    })),
    timeline: safeArr(raw.timeline).map((t: any) => ({
      date: safeStr(t.date),
      event: safeStrOrFallback(t.event, "Milestone"),
      description: safeStr(t.description),
      sourceUrl: safeUrl(t.sourceUrl),
      category: safeStrOrFallback(t.category, "News"),
    })),
    news: safeArr(raw.news).map((n: any) => ({
      headline: safeStrOrFallback(n.headline, "News"),
      source: safeStr(n.source) ?? safeStr(n.publisher),
      date: safeStr(n.date),
      summary: safeStr(n.summary) ?? safeStr(n.abstract),
      url: safeUrl(n.url),
      categories: safeStrArr(n.categories),
      isUnverified: safeBool(n.isUnverified, false),
    })),
    sources: safeArr(raw.sources).map((s: any) => ({
      claim: safeStr(s.claim),
      sourceName: safeStr(s.sourceName) ?? safeStr(s.title),
      url: safeUrl(s.url),
      dateAccessed: safeStr(s.dateAccessed),
      verified: safeBool(s.verified, false),
    })),
    jobs: safeUrl(raw.jobs),
    schemaVersion: 1,
  };
}

const QUALITY_WEIGHTED_FIELDS: { path: string; weight: number }[] = [
  { path: "theTake", weight: 3 },
  { path: "about", weight: 3 },
  { path: "header.stage", weight: 2 },
  { path: "header.hq", weight: 1 },
  { path: "header.employeeCount", weight: 1 },
  { path: "header.foundedYear", weight: 1 },
  { path: "quickStats", weight: 3 },
  { path: "fundingRounds", weight: 4 },
  { path: "keyFinancialMetrics", weight: 3 },
  { path: "revenueStatus", weight: 2 },
  { path: "products", weight: 4 },
  { path: "competitiveMatrix", weight: 3 },
  { path: "leadership", weight: 3 },
  { path: "marketSize", weight: 2 },
  { path: "timeline", weight: 2 },
  { path: "news", weight: 3 },
  { path: "sources", weight: 2 },
  { path: "techStack", weight: 1 },
  { path: "pricingModel", weight: 1 },
  { path: "gtmMotion", weight: 1 },
  { path: "knownCustomers", weight: 2 },
  { path: "riskRegister", weight: 1 },
  { path: "differentiationFlags", weight: 1 },
  { path: "proprietaryTech", weight: 1 },
  { path: "targetCustomerSegments", weight: 1 },
  { path: "partnershipEcosystem", weight: 1 },
  { path: "latestSignal", weight: 2 },
  { path: "investorCards", weight: 2 },
  { path: "integrationEcosystem", weight: 1 },
];

function computeQualityScore(profile: any): number {
  if (!profile || typeof profile !== "object") return 0;
  let totalWeight = 0;
  let filledWeight = 0;

  for (const f of QUALITY_WEIGHTED_FIELDS) {
    totalWeight += f.weight;
    let val: any = profile;
    for (const k of f.path.split(".")) {
      if (val && typeof val === "object") val = val[k];
      else { val = undefined; break; }
    }
    if (!isEmptyOrPlaceholder(val)) {
      if (Array.isArray(val) && val.length >= 2) {
        filledWeight += f.weight;
      } else if (!Array.isArray(val)) {
        filledWeight += f.weight;
      } else {
        filledWeight += f.weight * 0.3;
      }
    }
  }

  return totalWeight > 0 ? Math.round((filledWeight / totalWeight) * 100) / 100 : 0;
}

// Sandbox execution engine for calculation blocks
function runSafeSandbox(code: string): string {
  try {
    const clean = code
      .replace(/\/\/.*$/gm, "") // remove single line comments
      .replace(/\/\*[\s\S]*?\*\//g, "") // remove multi-line comments
      .trim();

    if (/process|require|fs|global|eval|import|module|exports|window|document/i.test(clean)) {
      return "Security Error: Blocked prohibited keyword or module import.";
    }

    // Safely execute calculation block and return the last statement or variable value
    const finalCode = clean.includes("return") ? clean : `return (() => {\n${clean}\n})()`;
    const sandboxFn = new Function(`
      "use strict";
      try {
        ${finalCode}
      } catch (err) {
        return "Runtime Error: " + err.message;
      }
    `);
    const result = sandboxFn();
    return result !== undefined ? String(result) : "Executed successfully with undefined return value";
  } catch (err: any) {
    return "Compilation Error: " + err.message;
  }
}

// Extract JS blocks from markdown-style models outputs
function extractJSBlocks(text: string): string[] {
  const regex = /```(?:js|javascript)?\s*([\s\S]*?)```/g;
  const blocks: string[] = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match[1] && match[1].trim()) {
      blocks.push(match[1].trim());
    }
  }
  return blocks;
}

const Type = { OBJECT: "object", STRING: "string", ARRAY: "array" };

// --- WEB SEARCH AND SANDBOX UTILITIES (REDESIGNED ENGINE) ---

/**
 * Searches the live web using multiple providers with fallback chain.
 * Returns structured results for better downstream processing.
 */
interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface WebSearchResponse {
  provider: string;
  query: string;
  results: SearchResult[];
  error?: string;
}

async function runBingSearch(query: string): Promise<SearchResult[]> {
  const bingKey = process.env.BING_API_KEY;
  if (!bingKey || bingKey.trim() === "") {
    throw new Error("BING_API_KEY not configured");
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=8`, {
      method: "GET",
      headers: { "Ocp-Apim-Subscription-Key": bingKey },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!resp.ok) throw new Error(`Bing API returned ${resp.status}`);
    const data = await resp.json();
    return (data.webPages?.value || []).slice(0, 8).map((r: any, idx: number) => ({
      title: r.name || "",
      url: r.url || "",
      snippet: r.snippet || "",
    })).filter(r => r.title && r.url);
  } catch (e: any) {
    clearTimeout(timeoutId);
    throw e;
  }
}

async function runSerperSearch(query: string): Promise<SearchResult[]> {
  const serperKey = process.env.SERPER_API_KEY;
  if (!serperKey || serperKey.trim() === "") throw new Error("SERPER_API_KEY not configured");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": serperKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q: query, num: 8 }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!resp.ok) throw new Error(`Serper returned ${resp.status}`);
    const data = await resp.json();
    return (data.organic || []).slice(0, 8).map((r: any) => ({
      title: r.title || "",
      url: r.link || "",
      snippet: r.snippet || "",
    })).filter(r => r.title && r.url);
  } catch (e: any) {
    clearTimeout(timeoutId);
    throw e;
  }
}

async function runDuckDuckGoSearch(query: string): Promise<SearchResult[]> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache"
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!response.ok) throw new Error(`DuckDuckGo HTML returned status code ${response.status}`);
    const htmlText = await response.text();
    const $ = (await loadCheerio()).load(htmlText);
    const results: SearchResult[] = [];

    $(".result").each((index, element) => {
      if (results.length >= 8) return;
      const titleEl = $(element).find(".result__title a");
      const title = titleEl.text().trim();
      let rawUrl = titleEl.attr("href") || "";
      let realUrl = rawUrl;
      if (rawUrl.includes("/r/?uddg=")) {
        try {
          const searchParams = new URL(rawUrl, "https://duckduckgo.com").searchParams;
          const uddg = searchParams.get("uddg");
          if (uddg) realUrl = decodeURIComponent(uddg);
        } catch (e) {}
      } else if (rawUrl.startsWith("//")) {
        realUrl = "https:" + rawUrl;
      } else if (rawUrl.startsWith("/")) {
        realUrl = "https://duckduckgo.com" + rawUrl;
      }
      const snippet = $(element).find(".result__snippet").text().trim();
      if (title && realUrl) results.push({ title, url: realUrl, snippet: snippet || "No snippet available." });
    });

    if (results.length === 0) {
      $("tr").each((index, element) => {
        if (results.length >= 8) return;
        const titleEl = $(element).find(".result-link, a.result__url");
        if (titleEl.length > 0) {
          const title = titleEl.text().trim();
          const rawUrl = titleEl.attr("href") || "";
          let realUrl = rawUrl;
          if (rawUrl.includes("/r/?uddg=")) {
            try {
              const uddg = new URL(rawUrl, "https://duckduckgo.com").searchParams.get("uddg");
              if (uddg) realUrl = decodeURIComponent(uddg);
            } catch (e) {}
          }
          const snippet = $(element).next().find(".result-snippet, .result__snippet").text().trim();
          if (title && realUrl) results.push({ title, url: realUrl, snippet: snippet || "No snippet available." });
        }
      });
    }

    return results;
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw err;
  }
}

async function runWebSearch(query: string, tempId?: string): Promise<WebSearchResponse> {
  return SEARCH_SEMAPHORE.run(async () => {
  const providers: { name: string; fn: (q: string) => Promise<SearchResult[]> }[] = [
    { name: "Bing", fn: runBingSearch },
    { name: "Serper", fn: runSerperSearch },
    { name: "DuckDuckGo", fn: runDuckDuckGoSearch },
  ];

  for (const provider of providers) {
    try {
      console.log(`[Research Engine] Querying ${provider.name} for: "${query}"`);
      const results = await provider.fn(query);
      if (results && results.length > 0) {
        console.log(`[Research Engine] ${provider.name} succeeded! Captured ${results.length} real-time web results.`);
        return { provider: provider.name, query, results };
      }
      console.log(`[Research Engine] ${provider.name} returned 0 results, trying next...`);
    } catch (e: any) {
      console.error(`[Research Engine] ${provider.name} search failed:`, e.message || e);
    }
  }

  console.log(`[Research Engine] No live search available for: "${query}" — returning empty results.`);
  return { provider: "none", query, results: [], error: "All search providers unavailable" };
  });
}

/**
 * Safely executes sandbox code in a real Node.js child subprocess.
 * Returns stdout or throws error.
 */
function executeNodeSandbox(code: string): string {
  try {
    let cleanCode = code.trim();
    // Strip markdown code block markers if present
    const match = cleanCode.match(/```(?:js|javascript)?\s*([\s\S]*?)\s*```/i);
    if (match && match[1]) {
      cleanCode = match[1].trim();
    }

    // Protection rule
    if (/process|require|fs|global|eval|import|module|exports|window|document/i.test(cleanCode)) {
      return "Security Error: Prohibited system keyword detected in sandbox calculation block.";
    }

    // Write a temp file and execute it in an isolated sub-process
    const tempFile = path.join(process.cwd(), `sandbox_${Date.now()}_${Math.floor(Math.random() * 1000)}.js`);
    fs.writeFileSync(tempFile, cleanCode, "utf-8");

    let stdout = "";
    try {
      stdout = execSync(`node "${tempFile}"`, {
        timeout: 5000,
        encoding: "utf-8"
      });
    } finally {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }
    return stdout;
  } catch (err: any) {
    console.error("[Sandbox Engine] Subprocess sandbox crashed:", err.message || err);
    return `Runtime Sandbox Error: ${err.message}`;
  }
}

/**
 * Parses labeled key-value outputs from sandbox execution.
 */
function parseSandboxOutput(stdout: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = stdout.split("\n");
  for (const line of lines) {
    const match = line.trim().match(/^([A-Z0-9_]+):\s*(.*)$/);
    if (match && match[1]) {
      result[match[1]] = match[2].trim();
    }
  }
  return result;
}

// --- API ROUTES ---

const ADMIN_EMAIL = "pranesh.shivaraj.k@gmail.com";

// Resolve (or lazily create) the default Firebase Admin app. Launch auth only
// needs token verification, so a bare projectId app is enough when no service
// account file exists (e.g. on Vercel, where the JSON is gitignored).
async function getFirebaseAdminApp(): Promise<any> {
  const { getApps, initializeApp, cert, getApp } = await import("firebase-admin/app");
  if (getApps().length === 0) {
    if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
      const serviceAccount = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
      return initializeApp({ credential: cert(serviceAccount) });
    }
    return initializeApp({ projectId: firebaseProjectId });
  }
  return getApp();
}

async function requireAdmin(req: any, res: any, next: any) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid authorization token" });
  }
  const idToken = authHeader.slice(7);
  try {
    const admin = await import("firebase-admin");
    const { getAuth } = await import("firebase-admin/auth");
    const decoded = await getAuth(await getFirebaseAdminApp()).verifyIdToken(idToken);
    if (decoded.email !== ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized: admin access required" });
    }
    (req as any).user = decoded;
    next();
  } catch (error: any) {
    console.error("[Auth] Admin token verification failed:", error?.code || error?.message || error);
    return res.status(401).json({ error: "Invalid or expired authorization token", ...(error?.code ? { code: error.code } : {}) });
  }
}

// Remove a Firebase identity when Google sign-in provisioned an unauthorized new account.
app.post("/api/auth/remove-new-user", requireAuthenticatedUser, async (req: any, res: any) => {
  try {
    const admin = await import("firebase-admin");
    const { getAuth } = await import("firebase-admin/auth");
    await getAuth(await getFirebaseAdminApp()).deleteUser(req.user.uid);
    res.status(204).end();
  } catch (err: any) {
    console.error("Failed to remove unauthorized new Firebase user:", err);
    res.status(500).json({ error: "Unable to remove unauthorized account" });
  }
});

function requireAuthenticatedUser(req: any, res: any, next: any) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid authorization token" });
  }
  const idToken = authHeader.slice(7);
  Promise.all([import("firebase-admin"), import("firebase-admin/auth"), getFirebaseAdminApp()]).then(([, { getAuth }, firebaseApp]) => getAuth(firebaseApp).verifyIdToken(idToken)).then(decoded => {
    req.user = decoded;
    next();
  }).catch((error: any) => {
    console.error("[Auth] Token verification failed:", error?.code || error?.message || error);
    res.status(401).json({ error: "Invalid or expired authorization token", ...(error?.code ? { code: error.code } : {}) });
  });
}

function requireDev(req: any, res: any, next: any) {
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({ error: "Not available in production" });
  }
  next();
}

// --- LAUNCH BOARD ---
const LAUNCH_COLLECTION = "launches";
const LAUNCH_BADGE_URL = "https://startupwiki.tech/badges/featured-on-startupwiki.svg";
const MAX_LAUNCH_TEXT = 300;
const MAX_LAUNCH_GALLERY = 5;
const AHREFS_API_KEY = process.env.AHREFS_API_KEY || "bn5xBy3GY1LaaNpOJFEQPNDotyBh-w_zyGBTBUIO";

function normalizeLaunchUrl(value: unknown): string | null {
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

async function fetchLaunchPage(websiteUrl: string): Promise<{ html: string; text: string; finalUrl: string }> {
  // Render the page like a real browser first. Many modern sites are JavaScript
  // SPAs whose DOM (and therefore our badge) only exists after client-side
  // rendering — a plain fetch() would see an empty shell and miss the badge.
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(websiteUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
      const html = await page.content();
      const $ = (await loadCheerio()).load(html);
      return {
        html,
        text: $("body").text().replace(/\s+/g, " ").trim(),
        finalUrl: page.url() || websiteUrl,
      };
    } finally {
      await browser.close();
    }
  } catch (browserErr: any) {
    console.warn("[Launches] Browser render unavailable, falling back to raw fetch:", browserErr?.message);
  }

  // Fallback: raw fetch for simple/static sites when the browser is unavailable.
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
    const $ = (await loadCheerio()).load(html);
    return { html, text: $("body").text().replace(/\s+/g, " ").trim(), finalUrl: response.url || websiteUrl };
  } finally {
    clearTimeout(timeout);
  }
}

const LAUNCH_BLOCK_PATTERNS = [
  /\b(child sexual abuse|sexual exploitation|pornograph|xxx|hardcore porn|sex cam|escort service)\b/i,
  /\b(online casino|casino game|sportsbook|sports betting|betting site|slot machine|poker room|roulette|blackjack|wagering)\b/i,
  /\b(bet now|place your bet|real money gambling|crypto casino|gambling platform)\b/i,
];

function findLaunchSafetyIssue(values: unknown[]): string | null {
  const content = values.filter((value): value is string => typeof value === "string").join(" ");
  if (LAUNCH_BLOCK_PATTERNS.some((pattern) => pattern.test(content))) {
    return "Launches involving adult sexual content or gambling are not eligible for the public board.";
  }
  return null;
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
    // Accept every badge variant (dark, light, etc.) served from /badges/.
    return /\/featured-on-startupwiki[^/]*\.svg$/.test(url.pathname.toLowerCase());
  } catch {
    return false;
  }
}

// The embed gate: the site must show the Featured on StartupWiki badge image,
// and that image must itself be a do-follow link to the /launch board — i.e. an
// <a href="https://startupwiki.tech/launch"> wrapping an <img> of the badge asset.
async function hasLaunchBadge(page: { html: string; finalUrl: string }): Promise<boolean> {
  const $ = (await loadCheerio()).load(page.html);
  const baseUrl = page.finalUrl;
  for (const anchor of $("a[href]").toArray()) {
    const $anchor = $(anchor);
    const rel = ($anchor.attr("rel") || "").toLowerCase().split(/\s+/);
    if (rel.includes("nofollow") || rel.includes("ugc")) continue;
    if (!isLaunchBoardLink($anchor.attr("href"), baseUrl)) continue;
    const hasBadgeImage = $anchor.find("img").toArray()
      .some((img) => isStartupWikiBadgeImage($(img).attr("src") || undefined, baseUrl));
    if (hasBadgeImage) return true;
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

async function getAhrefsDomainRating(websiteUrl: string): Promise<number | null> {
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

function parseLaunchJson(value: string): any {
  const cleaned = value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  return JSON.parse(cleaned);
}

// Mirrors api/lib/launch.ts: submitted images are stored inline in the launch
// document (base64 data URL) or as an absolute URL the submitter's site hosts.
// Relative paths such as the old `/uploads/...` references are rejected — they
// only exist on a dev machine and served broken images in production.
const MAX_INLINE_IMAGE_CHARS = 140_000;
const MAX_LAUNCH_IMAGE_CHARS = 700_000;

function launchImageReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.startsWith("data:image/")) return value.length <= MAX_INLINE_IMAGE_CHARS ? value : null;
  if (/^https?:\/\//i.test(value)) return value.length <= 2_048 ? value : null;
  return null;
}

async function readLaunches(): Promise<any[]> {
  if (firestoreDb) {
    try {
      const snapshot = await firestoreDb.collection(LAUNCH_COLLECTION).get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    } catch (error: any) {
      console.warn("[Launches] Firestore read failed, using local fallback:", error.message);
    }
  }
  const file = path.join(process.cwd(), "launches.json");
  try {
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf-8")) : [];
  } catch {
    return [];
  }
}

async function writeLaunch(record: any): Promise<void> {
  if (firestoreDb) {
    await firestoreDb.collection(LAUNCH_COLLECTION).doc(record.id).set(record);
    return;
  }
  const file = path.join(process.cwd(), "launches.json");
  const records = await readLaunches();
  const next = records.filter((item: any) => item.id !== record.id);
  next.unshift(record);
  fs.writeFileSync(file, JSON.stringify(next, null, 2), "utf-8");
}

app.get("/api/launches", async (req, res) => {
  // Archive search (mirrors handleSearchLaunches in api/lib/launch.ts): matches
  // launches by text instead of returning the whole board.
  const searchQuery = typeof req.query?.q === "string" ? req.query.q.trim().toLowerCase().slice(0, 100) : "";
  if (searchQuery) {
    try {
      const matches = (await readLaunches())
        .filter((launch: any) => {
          if (!launch.verifiedAt) return false;
          const haystack = [launch.name, launch.tagline, launch.category, launch.about]
            .filter((value: any) => typeof value === "string")
            .join(" ")
            .toLowerCase();
          return haystack.includes(searchQuery);
        })
        .sort((a: any, b: any) => new Date(b.launchDate).getTime() - new Date(a.launchDate).getTime())
        .slice(0, 24)
        .map((launch: any) => {
          const { submitterEmail, createdBy, gallery, mainImageIndex, ...publicLaunch } = launch;
          const images: string[] = Array.isArray(gallery) ? gallery : [];
          const mainImage = images[Number(mainImageIndex) || 0] || images[0];
          return { ...publicLaunch, gallery: mainImage ? [mainImage] : [], mainImageIndex: 0 };
        });
      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
      return res.json(matches);
    } catch (error) {
      console.error("[Launches] Failed to search launches:", error);
      return res.status(500).json({ error: "Failed to search launches" });
    }
  }
  // One launch by id (its own page) versus the whole board list.
  const singleId = typeof req.query?.id === "string" ? req.query.id.trim() : "";
  if (singleId) {
    try {
      const launch = (await readLaunches()).find((item: any) => item.id === singleId && item.verifiedAt);
      if (!launch) return res.status(404).json({ error: "That launch could not be found. It may have been removed." });
      const { submitterEmail, createdBy, ...publicLaunch } = launch;
      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
      return res.json(publicLaunch);
    } catch (error) {
      console.error("[Launches] Failed to load launch:", error);
      return res.status(500).json({ error: "That launch could not be loaded right now." });
    }
  }
  try {
    // Every verified launch stays on the board; ranking gives upvotes priority
    // and a decaying freshness edge to newer launches (see src/launch-ranking.ts).
    const launches = rankLaunches((await readLaunches()).filter(isBoardLaunch))
      // Public board: never expose submitter emails or internal user IDs, and
      // ship only the image the board renders (the gallery can hold five
      // inline images now, which would bloat every board response).
      .map((launch: any) => {
        const { submitterEmail, createdBy, gallery, mainImageIndex, ...publicLaunch } = launch;
        const images: string[] = Array.isArray(gallery) ? gallery : [];
        const mainImage = images[Number(mainImageIndex) || 0] || images[0];
        return { ...publicLaunch, gallery: mainImage ? [mainImage] : [], mainImageIndex: 0 };
      });
    res.set("Cache-Control", "public, max-age=600, s-maxage=600");
    res.json(launches);
  } catch (error) {
    console.error("[Launches] Failed to list launches:", error);
    res.status(500).json({ error: "Failed to load launches" });
  }
});

app.post("/api/launches/autofill", async (req, res) => {
  const websiteUrl = normalizeLaunchUrl(req.body?.websiteUrl);
  if (!websiteUrl) return res.status(400).json({ error: "Enter a valid public website URL." });
  try {
    const page = await fetchLaunchPage(websiteUrl);
    const $ = (await loadCheerio()).load(page.html);
    const metadata: any = {
      websiteUrl,
      productName: $("meta[property='og:site_name']").attr("content") || $("title").text().trim(),
      tagline: $("meta[name='description']").attr("content") || $("meta[property='og:description']").attr("content") || "",
      about: $("meta[property='og:description']").attr("content") || $("meta[name='description']").attr("content") || "",
      longDescription: $("meta[name='description']").attr("content") || "",
      logoUrl: $("link[rel*='icon']").first().attr("href") || $("meta[property='og:image']").attr("content") || "",
      gallery: [$("meta[property='og:image']").attr("content")].filter(Boolean),
    };
    if (metadata.logoUrl && !metadata.logoUrl.startsWith("http")) metadata.logoUrl = new URL(metadata.logoUrl, page.finalUrl).toString();
    metadata.gallery = metadata.gallery.map((image: string) => image.startsWith("http") ? image : new URL(image, page.finalUrl).toString());
    // Resolve external image URLs to their final non-redirecting form
    if (metadata.logoUrl) metadata.logoUrl = await resolveImageUrl(metadata.logoUrl);
    metadata.gallery = await Promise.all(metadata.gallery.map(async (image: string) => resolveImageUrl(image)));

    if (process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY) {
      try {
        const aiText = await callOpenRouter({
          responseJson: true,
          temperature: 0.2,
          maxTokens: 1200,
          systemPrompt: "You extract accurate product listing fields from website content. Never invent facts. Return JSON only.",
          userPrompt: `Extract a product listing from this website metadata and text. Keep tagline <= 60 chars, longDescription <= 300 chars, problem <= 160 chars. Choose one category from: AI & Machine Learning, Developer Tools, Design & Creative, Marketing, Productivity, FinTech, Health & Wellness, Other. Return productName, category, tagline, about, longDescription, problem, marketingToolCategory.\nMetadata: ${JSON.stringify(metadata)}\nPage text: ${page.text.slice(0, 12000)}`,
        });
        const aiData = parseLaunchJson(aiText);
        for (const key of ["productName", "category", "tagline", "about", "longDescription", "problem", "marketingToolCategory"]) {
          if (typeof aiData[key] === "string" && aiData[key].trim()) metadata[key] = aiData[key].trim();
        }
      } catch (error: any) {
        console.warn("[Launches] Autofill AI unavailable, returning metadata:", error.message);
      }
    }
    res.json(metadata);
  } catch (error: any) {
    res.status(422).json({ error: error.message || "The website could not be read." });
  }
});

app.post("/api/launches/capture", async (req, res) => {
  const websiteUrl = normalizeLaunchUrl(req.body?.websiteUrl);
  if (!websiteUrl) return res.status(400).json({ error: "Enter a valid public website URL." });
  try {
    const page = await fetchLaunchPage(websiteUrl);
    const $ = (await loadCheerio()).load(page.html);
    const ogImage = $("meta[property='og:image']").attr("content") || $("link[rel*='icon']").first().attr("href");
    if (ogImage) {
      let imageUrl = ogImage.startsWith("http") ? ogImage : new URL(ogImage, page.finalUrl).toString();
      imageUrl = await resolveImageUrl(imageUrl);
      return res.json({ imageUrl, source: "website metadata" });
    }

    // Browser-rendered fallback, dev only (Playwright is not available inside
    // the serverless functions). It returns an inline data URL like every other
    // submitted image: a `/uploads/...` path would be dropped at submit time now
    // that images are stored inside the launch document.
    try {
      const { chromium } = await import("playwright");
      const browser = await chromium.launch({ headless: true });
      const screenshotPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await screenshotPage.goto(websiteUrl, { waitUntil: "domcontentloaded", timeout: 10000 });
      const shot = await screenshotPage.screenshot({ type: "jpeg", quality: 55, fullPage: false });
      await browser.close();
      const dataUrl = `data:image/jpeg;base64,${shot.toString("base64")}`;
      if (dataUrl.length > MAX_INLINE_IMAGE_CHARS) {
        return res.status(422).json({ error: "The captured preview is too large to store. Upload a screenshot instead." });
      }
      return res.json({ imageUrl: dataUrl, source: "website capture" });
    } catch (captureError: any) {
      console.warn("[Launches] Browser capture unavailable:", captureError.message);
    }
    return res.status(422).json({ error: "No preview image was found. Add a screenshot manually." });
  } catch (error: any) {
    res.status(422).json({ error: error.message || "Website capture failed." });
  }
});

app.post("/api/launches/verify", async (req, res) => {
  const websiteUrl = normalizeLaunchUrl(req.body?.websiteUrl);
  if (!websiteUrl) return res.status(400).json({ verified: false, code: "INVALID_URL", message: "Enter a valid public website URL." });
  try {
    let page;
    try {
      page = await fetchLaunchPage(websiteUrl);
    } catch (fetchErr: any) {
      const msg = fetchErr?.message || "";
      if (msg.includes("abort") || msg.includes("timeout") || msg.includes("fetch")) {
        return res.status(422).json({ verified: false, code: "SITE_UNREACHABLE", message: `Could not reach ${websiteUrl}. Make sure the URL is correct and the site is live, then try again.` });
      }
      return res.status(422).json({ verified: false, code: "SITE_UNREACHABLE", message: `Could not access ${websiteUrl}: ${msg || "unknown error"}. Check the URL and try again.` });
    }
    const $ = (await loadCheerio()).load(page.html);
    const verified = await hasLaunchBadge(page);
    if (!verified) return res.status(422).json({ verified: false, code: "BADGE_NOT_FOUND", message: "We could not find the Featured on StartupWiki badge in your website's index.html. Add the badge embed below to the index.html your server loads first — not only inside a JavaScript-rendered component — as a do-follow link to https://startupwiki.tech/launch, then try again." });
    const domainRating = await getAhrefsDomainRating(websiteUrl);
    if (domainRating === null) return res.status(502).json({ verified: false, code: "DR_UNAVAILABLE", message: "We could not look up your domain rating right now. Please try again in a few minutes." });
    res.json({ verified: true, code: "OK", verifiedUrl: page.finalUrl, badgeUrl: LAUNCH_BADGE_URL, domainRating });
  } catch (error: any) {
    res.status(422).json({ verified: false, code: "UNKNOWN", message: error.message || "Verification failed. Please try again." });
  }
});

app.post("/api/launches", requireAuthenticatedUser, async (req: any, res) => {
  const body = req.body || {};
  if (req.user?.email_verified === false) return res.status(403).json({ error: "Verify your email before submitting a launch." });
  const websiteUrl = normalizeLaunchUrl(body.websiteUrl);
  const name = typeof body.productName === "string" ? body.productName.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const tagline = typeof body.tagline === "string" ? body.tagline.trim() : "";
  const about = typeof body.about === "string" ? body.about.trim() : "";
  const longDescription = typeof body.longDescription === "string" ? body.longDescription.trim() : "";
  const problem = typeof body.problem === "string" ? body.problem.trim() : "";
  const marketingToolCategory = typeof body.marketingToolCategory === "string" ? body.marketingToolCategory.trim() : "";
  const allowedCategories = new Set(["AI & Machine Learning", "Developer Tools", "Design & Creative", "Marketing", "Productivity", "FinTech", "Health & Wellness", "Other"]);
  // The form now collects a single description (`about`). `longDescription` is
  // derived from it for compatibility with stored LaunchRecords; `problem` stays
  // optional.
  const effectiveLongDescription = longDescription || about;
  if (!websiteUrl || !name || !category || !allowedCategories.has(category) || !tagline || !about) return res.status(400).json({ error: "Complete all required launch fields with a valid public website URL." });
  if (name.length > 120 || tagline.length > 60 || about.length > 1000 || effectiveLongDescription.length > MAX_LAUNCH_TEXT || problem.length > 160) return res.status(400).json({ error: "One or more launch fields are too long." });
  if (body.verified !== true && !body.verifiedAt) return res.status(400).json({ error: "Verify the Featured on StartupWiki button before launching." });

  try {
      const page = await fetchLaunchPage(websiteUrl);
      if (!(await hasLaunchBadge(page))) return res.status(422).json({ error: "We could not find the Featured on StartupWiki badge in your website's index.html. Add the badge embed to the index.html your server loads first — not only inside a JavaScript-rendered component — as a do-follow link to https://startupwiki.tech/launch, then re-verify." });
      const domainRating = await getAhrefsDomainRating(websiteUrl);
      if (domainRating === null) return res.status(502).json({ error: "We could not verify your domain authority right now. Please try again in a few minutes." });
      const safetyIssue = findLaunchSafetyIssue([name, category, tagline, about, effectiveLongDescription, problem, marketingToolCategory, page.text]);
    if (safetyIssue) return res.status(422).json({ error: safetyIssue });

    const logoUrl = launchImageReference(body.logoUrl);
    const galleryInput = Array.isArray(body.gallery) ? body.gallery.slice(0, MAX_LAUNCH_GALLERY) : [];
    const gallery = galleryInput.map(launchImageReference).filter((value: string | null): value is string => !!value);
    // Inline images live inside the document, so refuse anything that would
    // push it past Firestore's 1 MiB limit rather than losing the write.
    const imageChars = (logoUrl?.length || 0) + gallery.reduce((total, image) => total + image.length, 0);
    if (imageChars > MAX_LAUNCH_IMAGE_CHARS) return res.status(400).json({ error: "Those images are too large to store. Remove a screenshot or upload smaller files, then try again." });
    // gallery images are optional
    const mainImageIndex = Math.max(0, Math.min(Number(body.mainImageIndex) || 0, gallery.length - 1));
    const launchDate = new Date().toISOString();
    const launch: any = {
      id: crypto.randomUUID(), websiteUrl, name, category, tagline, about, longDescription: effectiveLongDescription,
      problem: problem || undefined, marketingToolCategory: marketingToolCategory || undefined,
      logoUrl, gallery, mainImageIndex, maker: req.user.name || "Independent maker",
      launchDate, launchUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      verifiedAt: new Date().toISOString(), createdBy: req.user.uid, submitterEmail: req.user.email || undefined, votes: 0,
    };
    await writeLaunch(launch);
    res.status(201).json(launch);
  } catch (error: any) {
    console.error("[Launches] Failed to publish launch:", error);
    res.status(500).json({ error: "Launch could not be published right now. Please try again." });
  }
});

// Admin-only: remove a launch from the board (mirrors handleDeleteLaunch in
// api/lib/launch.ts — requireAdmin enforces the same admin email).
app.delete("/api/launches", requireAdmin, async (req: any, res) => {
  const id = typeof req.query?.id === "string" ? req.query.id.trim() : "";
  if (!id || id.length > 128) return res.status(400).json({ error: "A launch id is required." });
  try {
    if (firestoreDb) {
      await firestoreDb.collection(LAUNCH_COLLECTION).doc(id).delete();
    }
    const file = path.join(process.cwd(), "launches.json");
    if (fs.existsSync(file)) {
      const records = JSON.parse(fs.readFileSync(file, "utf-8"));
      if (Array.isArray(records)) {
        fs.writeFileSync(file, JSON.stringify(records.filter((record: any) => record.id !== id), null, 2), "utf-8");
      }
    }
    res.status(204).end();
  } catch (error: any) {
    console.error("[Launches] Failed to delete launch:", error);
    res.status(500).json({ error: "The launch could not be deleted right now. Please try again." });
  }
});

// 1. List all startups from Firestore
// The directory grid only ever renders card fields — it never touches the deep
// research profile (~90% of the payload) or the agent logs. `?view=summary`
// returns everything except those two, which shrinks the response by an order
// of magnitude; the full record still comes from /api/startups/:id.
function toStartupSummary(s: any) {
  if (!s || typeof s !== "object") return s;
  const { agentLogs: _agentLogs, profile, ...rest } = s;
  if (profile && typeof profile === "object" && profile.header) {
    // Keep the header: stage/logo drive the size filter and the card badges.
    return { ...rest, profile: { header: profile.header } };
  }
  return rest;
}

const STARTUPS_LIST_TTL_MS = 60_000;
const STARTUPS_LIST_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

async function collectMergedStartups(): Promise<any[]> {
  // Collect from both Firestore and local, merge by ID
  let firestoreList: any[] = [];
  if (firestoreDb) {
    try {
      const snapshot = await firestoreDb.collection("startups").get();
      snapshot.forEach((doc: any) => firestoreList.push({ id: doc.id, ...doc.data() }));
    } catch (err: any) {
      console.warn("Firestore fetch failed:", err.message);
    }
  }
  const local = readStartups();
  // Merge: Firestore data wins for duplicates, local-only items fill gaps
  const firestoreIds = new Set(firestoreList.map((s: any) => s.id));
  for (const s of local) {
    if (!firestoreIds.has(s.id)) {
      firestoreList.push(s);
    }
  }
  return firestoreList;
}

// Serialise once per cache window and gzip on the way out: the full ledger is
// megabytes of JSON, and re-stringifying (and shipping it uncompressed) per
// request is pure latency.
function sendJsonPayload(req: any, res: ExpressResponse, payload: string, cacheControl?: string) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (cacheControl) res.setHeader("Cache-Control", cacheControl);
  res.setHeader("Vary", "Accept-Encoding");
  const acceptsGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
  if (acceptsGzip && payload.length > 2048) {
    res.setHeader("Content-Encoding", "gzip");
    return res.end(zlib.gzipSync(Buffer.from(payload, "utf8")));
  }
  return res.end(payload);
}

app.get("/api/startups", async (req, res) => {
  try {
    const now = Date.now();
    if (!startupsListCache || now - startupsListCache.at > STARTUPS_LIST_TTL_MS) {
      const merged = await collectMergedStartups();
      startupsListCache = {
        at: now,
        full: JSON.stringify(merged),
        summary: JSON.stringify(merged.map(toStartupSummary)),
      };
    }
    const payload = req.query.view === "summary" ? startupsListCache.summary : startupsListCache.full;
    sendJsonPayload(req, res, payload, STARTUPS_LIST_CACHE_CONTROL);
  } catch (error: any) {
    console.error("[Startups] Failed to list startups:", error);
    res.status(500).json({ error: "Failed to load startups" });
  }
});

// 2. Get a single startup profile from Firestore
app.get("/api/startups/:id", async (req, res) => {
  const { id } = req.params;
  const cacheControl = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
  if (firestoreDb) {
    try {
      const doc = await firestoreDb.collection("startups").doc(id).get();
      if (doc.exists) {
        return sendJsonPayload(req, res, JSON.stringify({ id: doc.id, ...doc.data() }), cacheControl);
      }
    } catch (err: any) {
      console.warn("Firestore fetch failed, falling back to local file:", err.message);
    }
  }
  const local = readStartups().find((s: any) => s.id === id);
  if (!local) {
    return res.status(404).json({ error: "Startup not found on the wiki" });
  }
  sendJsonPayload(req, res, JSON.stringify(local), cacheControl);
});

// 3. Delete a startup from Firestore
app.delete("/api/startups/:id", requireAdmin, async (req, res) => {
  if (!firestoreDb) {
    return res.status(503).json({ error: "Firestore not available" });
  }
  try {
    const doc = await firestoreDb.collection("startups").doc(req.params.id).get();
    if (!doc.exists) {
      return res.status(404).json({ error: "Startup not found" });
    }
    await firestoreDb.collection("startups").doc(req.params.id).delete();
    res.json({ success: true, message: "Startup deleted successfully from Firestore" });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to delete startup from Firestore" });
  }
});

app.get("/api/startups/progress/:tempId", (req, res) => {
  const { tempId } = req.params;
  const progress = generationProgresses.get(tempId);
  if (!progress) {
    return res.status(404).json({ error: "Progress tracking ID not found" });
  }
  res.json(progress);
});

// SSE endpoint for live profile streaming
app.get("/api/startups/stream/:tempId", (req, res) => {
  const { tempId } = req.params;
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: connected\ndata: {}\n\n`);

  let conns = profileStreams.get(tempId);
  if (!conns) {
    conns = new Set();
    profileStreams.set(tempId, conns);
  }
  conns.add(res);

  req.on("close", () => {
    conns!.delete(res);
    if (conns!.size === 0) profileStreams.delete(tempId);
  });
});

function registerProgressLog(
  tempId: string | undefined,
  agentLogs: any[],
  log: { type: string; agent: string; message: string; timestamp?: string; metadata?: any },
  stageText?: string,
  progressPercent?: number
) {
  const logEntry = {
    ...log,
    timestamp: log.timestamp || new Date().toISOString()
  };
  agentLogs.push(logEntry);
  
  if (tempId) {
    const existing = generationProgresses.get(tempId) || {
      name: "",
      stage: "Initializing...",
      status: "running" as const,
      percent: 5,
      logs: []
    };
    
    if (stageText) existing.stage = stageText;
    if (progressPercent !== undefined) existing.percent = progressPercent;
    existing.logs = [...existing.logs, logEntry];
    existing.status = "running";
    
    generationProgresses.set(tempId, existing);
  }
}

app.post("/api/startups", async (req, res) => {
  const { name, industry, tagline, elevatorPitch, foundedYear, location, founders, websiteUrl, answers, skipClarification, tempId, suggestionId } = req.body;

  if (!name || !industry) {
    return res.status(400).json({ error: "Name and sector/industry are required." });
  }

  const existingStartups = readStartups();
  const normalizedName = name.toLowerCase().trim();
  const existing = existingStartups.find(
    (s: any) => s.name?.toLowerCase().trim() === normalizedName
  );
  if (existing) {
    return res.status(409).json({
      error: `Company profile for "${name}" already exists (id: ${existing.id}). Use the improve/update pipeline instead.`
    });
  }

  const userAnswersText = answers && Object.keys(answers).length > 0
    ? "\n\nUser Confirmed Details (Answers to Clarifying Questions):\n" + Object.entries(answers).map(([q, a]) => `- Question: ${q}\n  Answer: ${a}`).join("\n")
    : "";

  const customContextText = elevatorPitch && elevatorPitch.trim() !== "" ? elevatorPitch : "";
  const combinedContextText = customContextText + userAnswersText;

  const normalizedElevatorPitch = combinedContextText.trim() !== ""
    ? combinedContextText
    : `An innovative startup specialized in ${industry}. Create a realistic background story, key technology platform, and operations around the brand name "${name}".`;

  if (tempId) {
    generationProgresses.set(tempId, {
      name: name || "Startup Profile",
      stage: "Initializing research workspace...",
      status: "running",
      percent: 5,
      logs: []
    });
  }

  const agentLogs: any[] = [];
  agentLogs.push = function(item: any) {
    Array.prototype.push.call(this, item);
    if (tempId) {
      const existing = generationProgresses.get(tempId) || {
        name: name || "Startup Profile",
        stage: "Compiling profile...",
        status: "running" as const,
        percent: 10,
        logs: []
      };
      existing.logs = [...this];
      
      const msg = item?.message ? String(item.message) : "";
      const agnt = item?.agent ? String(item.agent) : "";
      const lmsg = msg.toLowerCase();
      const lagnt = agnt.toLowerCase();
      
      if (lagnt === "system orchestrator" && lmsg.includes("initialized")) {
        existing.stage = "Spawning research pipeline processes...";
        existing.percent = 8;
      } else if (lmsg.includes("sec pre-clearance")) {
        existing.stage = "Analyzing SEC listing database records...";
        existing.percent = 18;
      } else if (lagnt.includes("agent-0")) {
        existing.stage = "SEC clearance analysis completed...";
        existing.percent = 28;
      } else if (lmsg.includes("deep research & verification") || lmsg.includes("phase 1")) {
        existing.stage = "Crawling website index and querying search tracks...";
        existing.percent = 40;
      } else if (lagnt.includes("agent-1") && lmsg.includes("compiling")) {
        existing.stage = "Auditing confidence & citations on extracted indices...";
        existing.percent = 52;
      } else if (lagnt.includes("agent-1") && lmsg.includes("factual research audit complete")) {
        existing.stage = "Verifying private startup status...";
        existing.percent = 62;
      } else if (lagnt.includes("agent-2")) {
        existing.stage = "Modeling unit economics and spreadsheet sandbox...";
        existing.percent = 72;
      } else if ((lagnt.includes("agent-3") || lagnt.includes("debate board") || lagnt.includes("growth bull") || lagnt.includes("risk bear")) && (lmsg.includes("debate") || lmsg.includes("bull") || lmsg.includes("bear") || lmsg.includes("launching"))) {
        existing.stage = "Simulating VC General Partners board debate...";
        existing.percent = 82;
      } else if (lagnt.includes("agent-4") && (lmsg.includes("synthesizing") || lmsg.includes("synthesis") || lmsg.includes("drafted"))) {
        existing.stage = "Polishing editorial spotlight drafts and markdown sources...";
        existing.percent = 92;
      } else if (lmsg.includes("completed successfully")) {
        existing.stage = "Startup directory entry compiled!";
        existing.percent = 100;
        existing.status = "completed";
      }
      
      generationProgresses.set(tempId, existing);
    }
    return this.length;
  };

  agentLogs.push({
    type: "system",
    agent: "System Orchestrator",
    message: `Initialized AI multi-agent workflow for profiling "${name}" [${industry}]. Provisioning workspace and sandboxing engines.`,
    timestamp: new Date().toISOString()
  });

  let generatedProfile: any = null;
  let existingList: any[] = [];

  // Clear any stale cached state for this tempId to prevent race conditions
  if (tempId) {
    preferredProviderForPipeline.delete(tempId);
    workingOpenRouterConfig.delete(tempId);
    geminiExhaustedPipelines.delete(tempId);
  }

  try {
    const foundersArray = founders ? founders.split(",").map((f: string) => f.trim()) : [];
    let matchesGrounding = false;
    let resPeople = "";
    let resFinancing = "";
    let resProduct = "";
    let resSectors = "";
    let resJobs = "";
    let resWebsite = "";

    const checkName = name.toLowerCase().trim();
    if (checkName.includes("stripe")) {
      generatedProfile = JSON.parse(JSON.stringify(GROUNDING_KNOWLEDGE_BASE["stripe"]));
      matchesGrounding = true;
    }

    if (matchesGrounding && generatedProfile) {
      agentLogs.push({
        type: "research",
        agent: "Agent-1 (Fact Finder)",
        message: `Direct match in Core Wiki Grounding Index for "${name}". Skip AI generation. Ground truth loaded successfully.`,
        timestamp: new Date().toISOString(),
        metadata: { source: "Grounding Index", status: "Verified Facts Loaded" }
      });
      agentLogs.push({
        type: "sandbox",
        agent: "Agent-2 (Financial Analyst - Sandbox)",
        message: "Grounding profile loaded. Skip safe sandbox computations.",
        timestamp: new Date().toISOString()
      });
      agentLogs.push({
        type: "debate",
        agent: "Agent-3 (Debate Board)",
        message: "Grounding profile loaded. Skip VC bull/bear board debates.",
        timestamp: new Date().toISOString()
      });
      agentLogs.push({
        type: "synthesis",
        agent: "Agent-4 (Lead Editor & Synthesizer)",
        message: "Grounding profile loaded. Skip final synthesis models.",
        timestamp: new Date().toISOString()
      });
    } else {
      // ==========================================
      // PRE-CLEARANCE: EARLY SEC STATUS VERIFICATION (AGENT-0)
      // ==========================================
      agentLogs.push({
        type: "research",
        agent: "System Orchestrator",
        message: `Step 0: Initiating Early SEC Pre-Clearance Guard for "${name}". Running targeted IPO/stock listing scan.`,
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-0", content: "Agent-0: SEC Pre-Clearance Guard — scanning public listing status..." });

      const qEarlyIpo = `"${name}" stock exchange listing IPO SEC ticker symbol ticker OR is it a public company NASDAQ NYSE IPO SEC Form 10-K`;
      const resEarly = await runWebSearch(qEarlyIpo, tempId);
      const resEarlyStr = resEarly.results.map((r, idx) => 
        `Result [${idx + 1}]:\nTitle: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`
      ).join("\n\n");

      const secGuardPrompt = `You are Agent-0 (SEC Pre-Clearance Guard), an elite regulatory classification model. Your sole function is to determine if "${name}" [industry: ${industry}] is currently a publicly traded corporation (has completed an IPO and trades on a public exchange with a stock ticker) or is a private company/early-stage startup.

RAW STOCK LISTING SEARCH RECORDS FOR "${name}":
${resEarlyStr}

CRITICAL RULES FOR DETERMINATION:
1. Search results may contain simulated snippets or discussions about unrelated things with similar words. Do NOT invent a stock IPO.
2. A company is PUBLICLY TRADED only if there is explicit, undeniable, real-world proof of an active stock ticker symbol (e.g. MSFT on NASDAQ, COIN on NASDAQ, SNOW on NYSE) associated with THIS company "${name}".
3. If search snippets are inconclusive, or state that the startup is private, or if there is no official ticker symbol found, you MUST classify the company as PRIVATE.
4. "Enjamb labs" is a private company/early-stage project and is NOT public. Do NOT hallucinate a stock ticker or public status for it or any other private startup!

Your response must start with EXACTLY one of these two formats on the first line:
DECISION: PUBLIC | TICKER: [symbol] | EXCHANGE: [exchange] | EVIDENCE: [1-sentence explanation of real-world evidence]
DECISION: PRIVATE

Do not output any introductory or concluding pleasantries. Just output the decision line.`;

      const agent0Output = await callOpenRouter({
        userPrompt: secGuardPrompt,
        systemPrompt: "You are Agent-0, the regulatory pre-clearance classification model.",
        temperature: 0.05,
        maxTokens: 500,
        tempId
      });

      const isPublicDecision = agent0Output.toUpperCase().includes("DECISION: PUBLIC");
      
      agentLogs.push({
        type: "research",
        agent: "Agent-0 (SEC Pre-Clearance Guard)",
        message: `Pre-clearance analysis completed. Evaluated status: ${isPublicDecision ? "PUBLIC" : "PRIVATE"}. Decision: ${agent0Output}`,
        timestamp: new Date().toISOString(),
        metadata: { decision: agent0Output }
      });
      broadcastStream(tempId, "agent", { agent: "Agent-0", content: agent0Output });

      if (isPublicDecision) {
        agentLogs.push({
          type: "research",
          agent: "System Orchestrator",
          message: `CRITICAL EARLY HALT: "${name}" identified in pre-clearance as a PUBLICLY TRADED corporation. Terminating research pipeline to protect private-startup-only directory guidelines.`,
          timestamp: new Date().toISOString(),
          metadata: { status: "REJECTED", reason: "Publicly traded corporations/IPOs are prohibited." }
        });
        if (tempId) {
          preferredProviderForPipeline.delete(tempId);
          workingOpenRouterConfig.delete(tempId);
          geminiExhaustedPipelines.delete(tempId);
        }
        return res.status(400).json({
          error: `Submission Error: Generation halted: "${name}" is a publicly traded corporation or has completed an IPO. StartupWiki is strictly reserved for private startups only.`
        });
      }

      // ==========================================
      // PHASE 1: DEEP RESEARCH & VERIFICATION (CONSOLIDATED)
      // ==========================================
      agentLogs.push({
        type: "research",
        agent: "System Orchestrator",
        message: "Step 1: Beginning Phase 1: Deep Research & Verification. Dispatched company main page & 5 grouped research scan tracks concurrently (including Jobs & Careers).",
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-1", content: "Agent-1: Fact Finder & Auditor — running web research scans..." });

      const qPeople = `"${name}" founders cofounders ceo executive team founded date year site:sec.gov OR site:opencorporates.com OR site:bloomberg.com`;
      const qFinancing = `"${name}" funding round investment capital raised corporate office headquarters employee count site:sec.gov OR site:bloomberg.com OR site:techcrunch.com`;
      const qProductBusiness = `"${name}" product core feature suite platform customer use case pricing model cost subscription revenue`;
      const qMarketNews = `"${name}" market size target audience competitors alternatives rivals CEO interview press release news`;
      const qJobs = `"${name}" hiring careers jobs openings positions remote software engineer product manager`;

      let searchTasks: Promise<WebSearchResponse>[] = [
        runWebSearch(qPeople, tempId),
        runWebSearch(qFinancing, tempId),
        runWebSearch(qProductBusiness, tempId),
        runWebSearch(qMarketNews, tempId),
        runWebSearch(qJobs, tempId)
      ];

      const websiteProvided = websiteUrl && websiteUrl.trim() !== "";
      if (websiteProvided) {
        const cleanUrl = websiteUrl.trim().startsWith("http") ? websiteUrl.trim() : `https://${websiteUrl.trim()}`;
        agentLogs.push({
          type: "research",
          agent: "System Orchestrator",
          message: `Special High-Fidelity Track: Querying index & crawling company's main page: "${cleanUrl}"`,
          timestamp: new Date().toISOString()
        });
        searchTasks.push(runWebSearch(cleanUrl, tempId));
      } else {
        const autoWebQuery = `"${name}" official company homepage landing main website link domain`;
        agentLogs.push({
          type: "research",
          agent: "System Orchestrator",
          message: `Special High-Fidelity Track: Auto-detecting and crawling "${name}" main website homepage landing...`,
          timestamp: new Date().toISOString()
        });
        searchTasks.push(runWebSearch(autoWebQuery, tempId));
      }

      const searchResults = await Promise.all(searchTasks);
      const formatResults = (r: WebSearchResponse): string => {
        if (!r.results || r.results.length === 0) return `No results from ${r.provider}. ${r.error || ""}`;
        return r.results.map((res, idx) => 
          `Result [${idx + 1}]:\nTitle: ${res.title}\nURL: ${res.url}\nSnippet: ${res.snippet}`
        ).join("\n\n");
      };
      resPeople = formatResults(searchResults[0]);
      resFinancing = formatResults(searchResults[1]);
      resProduct = formatResults(searchResults[2]);
      resSectors = formatResults(searchResults[3]);
      resJobs = formatResults(searchResults[4]);
      resWebsite = formatResults(searchResults[5]) || "No website found.";

      agentLogs.push({
        type: "research",
        agent: "Agent-1 (Fact Finder & Auditor)",
        message: "Compiling factual extraction dossier and auditing confidence levels from retrieved contexts (including website main page contents).",
        timestamp: new Date().toISOString()
      });

       const researchPrompt = `You are Agent-1, a structured extraction and fact auditing agent. You will be given raw search results retrieved from live web queries about a startup. Your job is to extract explicitly stated facts, assign an objective confidence level to each field, identify the exact source URL where the fact was found, and cite the exact quoted sentence or text excerpt (the precise 'spot' of evidence) where it resides. You must NEVER infer, guess, or complete missing information from your training knowledge.

Startup: ${name} | Industry: ${industry} | Pitch: ${normalizedElevatorPitch}

RETRIEVED SEARCH RESULTS:
[PEOPLE & HISTORY RESULTS]: ${resPeople}
[FINANCING & LOCATION RESULTS]: ${resFinancing}
[PRODUCT & BUSINESS RESULTS]: ${resProduct}
[MARKET & CONTEXT RESULTS]: ${resSectors}
[JOBS & CAREERS RESULTS]: ${resJobs}
[COMPANY MAIN WEBSITE CRAWL RESULTS]: ${resWebsite}

EXTRACTION RULES:
- For each field, identify the facts. Specify if they are VERIFIED (corroborated by 2 or more distinct URLs/citations in the search results), SINGLE_SOURCE (corroborated by exactly 1 URL), or NOT_FOUND (if no direct evidence).
- Include specific source URLs for each extracted fact in SOURCE.
- Crucially, find the exact 'spot' of evidence inside the raw search results text. Extract and write down the EXACT, VERBATIM sentence, phrase, or quote where that fact is mentioned. Put this under QUOTE. Never paraphrase, summarize, or edit this quote - it must be a direct word-for-word excerpt from the search results! If not found, put "N/A" under QUOTE.
- Do not paraphrase with speculative details. No assumptions.

Output ONLY this structured analysis block — no other introductory or concluding prose:

FOUNDERS: [names, roles] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing founder names"]
FOUNDED_YEAR: [year] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing founding year"]
HEADQUARTERS: [city, state/country] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing headquarters"]
FUNDING_ROUNDS: [round name, investment amount, lead investor, date] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing funding rounds details"]
TOTAL_FUNDING_RAISED: [amount] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing total funding raised"]
NOTABLE_INVESTORS: [investor list] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing notable investors"]
PRODUCT_DESCRIPTION: [features, description] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing product description"]
REVENUE_MODEL: [how they generate revenue] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing revenue model details"]
EMPLOYEE_COUNT_RANGE: [number/range] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing employee count"]
NOTABLE_CUSTOMERS: [list of names] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing notable customers"]
JOBS_AND_CAREERS: [open positions, hiring focus] | CONFIDENCE: [VERIFIED | SINGLE_SOURCE | NOT_FOUND] | SOURCE: [URLs] | QUOTE: ["exact verbatim quote containing jobs details"]
SEC_STATUS: PRIVATE

CONTRADICTIONS_LOG: [list any contradictions, or state NO_CONTRADICTIONS]`;

      const agent1Output = await callOpenRouter({
        userPrompt: researchPrompt,
        systemPrompt: "You are Agent-1, structured extraction fact auditor. Classify field certainty objectively and log contradictions.",
        temperature: 0.1,
        maxTokens: 1500,
        tempId
      });

      const isPublicCheck = agent1Output.toUpperCase().includes("SEC_STATUS: PUBLIC") || 
        (agent1Output.toLowerCase().includes("publicly traded") && 
         (agent1Output.toLowerCase().includes("stock exchange") || 
          agent1Output.toLowerCase().includes("nyse") || 
          agent1Output.toLowerCase().includes("nasdaq")));

      if (isPublicCheck) {
        agentLogs.push({
          type: "research",
          agent: "Agent-1 (Fact Finder & Auditor)",
          message: `CRITICAL SEC STATUS ALARM: "${name}" identified by Agent-1 as a PUBLICLY TRADED entity. Generation aborted.`,
          timestamp: new Date().toISOString(),
          metadata: { status: "REJECTED", reason: "Publicly traded corporations/IPOs are prohibited." }
        });
        if (tempId) {
          preferredProviderForPipeline.delete(tempId);
          workingOpenRouterConfig.delete(tempId);
          geminiExhaustedPipelines.delete(tempId);
        }
        return res.status(400).json({
          error: `Generation halted: "${name}" is a publicly traded corporation or has completed an IPO. StartupWiki is strictly reserved for private startups only.`
        });
      }

      agentLogs.push({
        type: "research",
        agent: "Agent-1 (Fact Finder & Auditor)",
        message: `Factual research audit complete. Private status certified. Generated field confidence map:\n${agent1Output}`,
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-1", content: agent1Output });

      // ==========================================
      // PHASE 2: FINANCIAL MODELING & SANDBOX (EFFICIENT)
      // ==========================================
      agentLogs.push({
        type: "sandbox",
        agent: "Agent-2 (Financial Modeler)",
        message: "Initiating qualitative-quantitative economic mapping. Anchoring metrics inside real industry VC ranges.",
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-2", content: "Agent-2: Financial Modeler — selecting benchmarks and computing unit economics..." });

      const benchmarkTable = `| Sector          | Stage    | LTV ($)        | CAC ($)       | Gross Margin | Burn/mo     |
|-----------------|----------|----------------|---------------|--------------|-------------|
| B2B SaaS        | Seed     | 12,000–40,000  | 3,000–8,000   | 65–80%       | 80K–200K    |
| B2B SaaS        | Series A | 40,000–120,000 | 8,000–25,000  | 68–82%       | 300K–800K   |
| B2C Consumer    | Seed     | 200–1,200      | 30–150        | 40–65%       | 50K–150K    |
| Marketplace     | Seed     | 800–4,000      | 80–400        | 55–70%       | 100K–250K   |
| Developer Tools | Seed     | 8,000–30,000   | 2,000–6,000   | 70–85%       | 60K–180K    |
| Fintech         | Series A | 1,500–8,000    | 200–600       | 45–65%       | 400K–1M     |`;

      const operationsPrompt = `You are Agent-2, a financial modeling agent. You work exclusively from the verified fact dossier and a hardcoded benchmark table. You do not invent random coordinates.

VERIFIED FACT AUDIT DOSSIER (with confidence levels):
${agent1Output}

STARTUP STAGE INDICATORS: [Deduced from funding rounds or default to Seed]
SECTOR: ${industry}

HARDCODED BENCHMARK TABLE:
${benchmarkTable}

YOUR TASK:
1. Select the most applicable benchmark row. State your reason in one sentence.
2. Select precise financial integer variables based on the dossier facts or the benchmark row. 

Output ONLY this structured variable block with no other prose:

SELECTED_BENCHMARK_ROW: [row name]
SELECTION_REASON: [one sentence]

LTV: [value as plain integer, e.g. 15000] | BASIS: [DOSSIER_FACT or ESTIMATE]
CAC: [value as plain integer, e.g. 4000] | BASIS: [DOSSIER_FACT or ESTIMATE]
GROSS_MARGIN_PCT: [value as plain integer 0-100, e.g. 75] | BASIS: [DOSSIER_FACT or ESTIMATE]
MONTHLY_BURN_USD: [value as plain integer, e.g. 100000] | BASIS: [DOSSIER_FACT or ESTIMATE]
TOTAL_FUNDING_RAISED: [value as plain integer, e.g. 2000000] | BASIS: [DOSSIER_FACT or ESTIMATE]
TAM_USD_BILLIONS: [value as plain integer, e.g. 10] | BASIS: [cite fact or INDUSTRY_ESTIMATE]`;

      const agent2Output = await callOpenRouter({
        userPrompt: operationsPrompt,
        systemPrompt: "You are Agent-2, a financial modeling analyst using industry benchmarks.",
        temperature: 0.2,
        maxTokens: 800,
        tempId
      });

      agentLogs.push({
        type: "sandbox",
        agent: "Agent-2 (Financial Modeler)",
        message: `Strategic operational variables aligned. Generated target unit economics parameters:\n${agent2Output}`,
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-2", content: agent2Output });

      agentLogs.push({
        type: "sandbox",
        agent: "Agent-2 (Financial Modeler)",
        message: "Bootstrapping calculations script. Running Node.js subprocess to evaluate absolute payback, LTV/CAC ratios, and TAM bounds.",
        timestamp: new Date().toISOString()
      });

      // Parse variables safely with regex with robust mid-range defaults
      const ltvMatch = agent2Output.match(/LTV:\s*(\d+)/i);
      const cacMatch = agent2Output.match(/CAC:\s*(\d+)/i);
      const grossMarginMatch = agent2Output.match(/GROSS_MARGIN_PCT:\s*(\d+)/i);
      const burnMatch = agent2Output.match(/MONTHLY_BURN_USD:\s*(\d+)/i);
      const fundingMatch = agent2Output.match(/TOTAL_FUNDING_RAISED:\s*(\d+)/i);
      const tamMatch = agent2Output.match(/TAM_USD_BILLIONS:\s*(\d+)/i);

      const ltv = ltvMatch ? parseInt(ltvMatch[1]) : 15000;
      const cac = cacMatch ? parseInt(cacMatch[1]) : 4000;
      const grossMargin = grossMarginMatch ? parseInt(grossMarginMatch[1]) : 75;
      const monthlyBurn = burnMatch ? parseInt(burnMatch[1]) : 80000;
      const totalFunding = fundingMatch ? parseInt(fundingMatch[1]) : 2000000;
      const tam = tamMatch ? parseInt(tamMatch[1]) : 10;

      const sandboxCode = `
const LTV = ${ltv};
const CAC = ${cac};
const GROSS_MARGIN_PCT = ${grossMargin};
const MONTHLY_BURN_USD = ${monthlyBurn};
const TOTAL_FUNDING = ${totalFunding};
const TAM = ${tam};

const payback_months = Math.round(CAC / (LTV / 36));
const runway_months = Math.round(TOTAL_FUNDING / MONTHLY_BURN_USD);
const ltv_cac_ratio = Math.round(LTV / CAC);
const sam_penetration = 0.3;
const sam = TAM * sam_penetration;
const som_capture = 0.1;
const som = sam * som_capture;

console.log('LTV_CAC_RATIO: ' + ltv_cac_ratio);
console.log('PAYBACK_MONTHS: ' + payback_months);
console.log('RUNWAY_MONTHS: ' + runway_months);
console.log('TAM_USD_BILLIONS: ' + Math.round(TAM));
console.log('SAM_USD_BILLIONS: ' + Math.round(sam));
console.log('SOM_USD_MILLIONS: ' + Math.round(som * 1000));
console.log('GROSS_MARGIN_PCT: ' + Math.round(GROSS_MARGIN_PCT));
console.log('MONTHLY_BURN_USD: ' + Math.round(MONTHLY_BURN_USD));
`;

      const sandboxStdout = executeNodeSandbox(sandboxCode);
      const sandboxVars = parseSandboxOutput(sandboxStdout);

      agentLogs.push({
        type: "sandbox",
        agent: "Agent-2 (Financial Modeler)",
        message: "Deterministic calculations calculated inside JavaScript sandbox workspace.",
        timestamp: new Date().toISOString(),
        metadata: {
          code: sandboxCode,
          output: sandboxStdout
        }
      });

      // ==========================================
      // PHASE 3: VENTURE DEBATE (CONCURRENT)
      // ==========================================
      agentLogs.push({
        type: "debate",
        agent: "System Debate Board",
        message: "Launching Venture Debate boards concurrently. Feeding verified fact sheet and sandbox parameters.",
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-3", content: "Agent-3: Venture Debate Board — generating bull and bear theses..." });

      const structuredFactSheet = `FACT SHEET:
${agent1Output}

SANDBOX CALCULATED METRICS:
- LTV/CAC Ratio: ${sandboxVars.LTV_CAC_RATIO || "Unknown"}
- Payback timeline: ${sandboxVars.PAYBACK_MONTHS || "Unknown"} months
- Runway coverage: ${sandboxVars.RUNWAY_MONTHS || "Unknown"} months
- Monthly Burn: $${sandboxVars.MONTHLY_BURN_USD || "Unknown"}
- Gross Margin Rate: ${sandboxVars.GROSS_MARGIN_PCT || "Unknown"}%
- TAM: $${sandboxVars.TAM_USD_BILLIONS || "Unknown"}B
- SAM: $${sandboxVars.SAM_USD_BILLIONS || "Unknown"}B
- SOM: $${sandboxVars.SOM_USD_MILLIONS || "Unknown"}M`;

      const bullPrompt = `You are Agent-3A, the VC Growth Bull. You must build your thesis ONLY from facts in the fact sheet below. You may not introduce external claims.

STRUCTURED FACT SHEET:
${structuredFactSheet}

Build a bull thesis structured as:
1. Moat (what makes this defensible)
2. Scale flywheel (how growth compounds)
3. Market timing (why now)
4. Financial quality signal (reference LTV/CAC and margin figures above)`;

      const bearPrompt = `You are Agent-3B, the Venture Risk Bear. Your job is to find the weakest points.

STRUCTURED FACT SHEET:
${structuredFactSheet}

Structure your bear case as:
1. Data gaps as risk
2. Financial fragility (break-even sensitivity analysis in plain language)
3. Competitive and regulatory risk (from facts only)
4. One existential question the bull thesis doesn't answer`;

      const [bullThesis, bearThesis] = await Promise.all([
        callOpenRouter({
          userPrompt: bullPrompt,
          systemPrompt: "You are Agent-3A, the VC Growth Bull. Argue high-conviction, verified investment factors.",
          temperature: 0.6,
          maxTokens: 1000,
          tempId
        }),
        callOpenRouter({
          userPrompt: bearPrompt,
          systemPrompt: "You are Agent-3B, the Venture Risk Bear. Mount risk audits and sensitivity critiques.",
          temperature: 0.6,
          maxTokens: 1000,
          tempId
        })
      ]);

      agentLogs.push({
        type: "debate",
        agent: "Agent-3A (VC Growth Bull Advisor)",
        message: `VC Growth Bull analysis completed successfully! Bull Thesis:\n${bullThesis}`,
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-3A", content: bullThesis });

      agentLogs.push({
        type: "debate",
        agent: "Agent-3B (Venture Risk Bear Auditor)",
        message: `Venture Risk Bear objections report compiled successfully! Bear Case Objections:\n${bearThesis}`,
        timestamp: new Date().toISOString()
      });
      broadcastStream(tempId, "agent", { agent: "Agent-3B", content: bearThesis });

      // ==========================================
      // PHASE 4: EDITORIAL COMPILATION (CONSOLIDATED)
      // ==========================================
      broadcastStream(tempId, "agent", { agent: "Agent-4", content: "Agent-4: Lead Editor — compiling final startup profile..." });
      agentLogs.push({
        type: "synthesis",
        agent: "Agent-4 (Lead Editor & Compiler)",
        message: "Synthesizing research, debates, and sandbox financials directly into verified schema format.",
        timestamp: new Date().toISOString()
      });

      const finalPrompt = `You are Agent-4, the Lead Editor and Schema Compiler at StartupWiki.

COMPANY: ${name} | Industry: ${industry} | Tagline: ${tagline || ""}

SOURCE MATERIAL:
- Research Dossiers: ${agent1Output}
- BULL DEBATE: ${bullThesis}
- BEAR DEBATE: ${bearThesis}
- Financial Projections: LTV/CAC ${sandboxVars.LTV_CAC_RATIO || "?"}, Payback ${sandboxVars.PAYBACK_MONTHS || "?"}mo, Runway ${sandboxVars.RUNWAY_MONTHS || "?"}mo, TAM $${sandboxVars.TAM_USD_BILLIONS || "?"}B, Gross Margin ${sandboxVars.GROSS_MARGIN_PCT || "?"}%, Burn $${sandboxVars.MONTHLY_BURN_USD || "?"}/mo

TONE: Objective, dry, Economist-style. FORBIDDEN phrases: "poised to disrupt", "game-changing", "revolutionary", "seamlessly", "cutting-edge", "world-class", "industry-leading", "best-in-class".

You MUST populate EVERY field below. DO NOT leave arrays empty unless truly unknown. DO NOT use placeholder text like "string". Every string must contain real, sourced content.

Output valid JSON only — no markdown, no comments, no explanation.

{
  "header": {
    "logo": "a single emoji representing the company",
    "name": "${name}",
    "tagline": "one-line descriptor",
    "foundedYear": "YYYY or earliest known year",
    "hq": "city, country",
    "employeeCount": "number (e.g. '1,200')",
    "website": "full URL",
    "stage": "Seed / Series A / Series B / Series C / Late Stage VC / Public"
  },

  "theTake": "EXACTLY 1 sentence — a crisp, high-signal summary of what this company IS and why it matters. This is the single sentence displayed first to readers.",

  "quickStats": [
    {"label": "Latest Valuation", "value": "e.g. $5B", "verified": true},
    {"label": "Last Round", "value": "e.g. $200M Series D", "verified": true},
    {"label": "Total Funding", "value": "e.g. $500M", "verified": true},
    {"label": "Headcount", "value": "e.g. 1,200", "verified": true},
    {"label": "Founded", "value": "e.g. 2019", "verified": true},
    {"label": "Est. Runway", "value": "e.g. 24 months", "verified": false}
  ],
  "about": "EXACTLY 2-3 sentences describing what the company does. DO NOT repeat theTake.",
  "latestSignal": [
    {"headline": "headline of most recent news article", "abstract": "1-sentence summary", "publisher": "source name", "date": "YYYY-MM-DD", "url": "full URL"},
    {"headline": "second most recent news article", "abstract": "1-sentence summary", "publisher": "source name", "date": "YYYY-MM-DD", "url": "full URL"}
  ],

  "fundingRounds": [
    {"date": "YYYY-MM-DD", "roundType": "Seed / Series A / Series B / etc.", "amount": "$XM", "leadInvestors": "Investor Name(s)", "valuationAtRound": "$XM or 'Undisclosed'", "sourceUrl": "URL"},
    {"date": "YYYY-MM-DD", "roundType": "Series A", "amount": "$XM", "leadInvestors": "Investor Name(s)", "valuationAtRound": "$XM or 'Undisclosed'", "sourceUrl": "URL"}
  ],
  "valuationHistory": [{"round": "Series A", "valuation": "$XM", "date": "YYYY-MM-DD"}],
  "keyFinancialMetrics": {"grossMargin": "e.g. '65%' or 'Undisclosed'", "ltvCac": "e.g. '3.5x' or 'Undisclosed'", "paybackPeriod": "e.g. '12 months' or 'Undisclosed'", "arr": "e.g. '$50M' or 'Undisclosed'"},
  "revenueStatus": {"text": "clear statement e.g. 'Est. $50M ARR' or 'No public revenue disclosed'", "sourced": true, "source": "URL or 'Estimate based on available data'"},
  "capTableSummary": [{"investor": "Investor Name", "tier": "Lead / Participant / Founder", "notes": "key context"}],

  "investorCards": [
    {"firmName": "Investor Firm", "tier": "lead", "roundsParticipated": ["Series A", "Series B"], "totalEstimatedCheck": "$XM", "fundStageFocus": "Early Stage / Growth / Late Stage", "profileUrl": "URL or ''"}
  ],
  "roundByRound": [{"round": "Seed", "investors": [{"name": "Investor Name", "role": "Lead / Participant"}]}],
  "notableAngels": [{"name": "Angel Name", "background": "brief context", "linkedInUrl": "URL or ''"}],

  "products": [
    {"name": "Product Name", "description": "one-line description", "category": "software", "deploymentStatus": "live", "longDescription": "2-3 sentence detail", "keySpecs": "key specs", "knownCustomers": ["Customer Name"], "differentiators": "what makes it unique"}
  ],
  "pricingModel": "how they charge — per-unit, SaaS, cost-plus, freemium, etc.",
  "integrationEcosystem": ["integration name"],

  "techStack": [{"category": "Languages", "technologies": ["Python", "Go"]}, {"category": "Infrastructure", "technologies": ["AWS", "Kubernetes"]}],
  "proprietaryTech": [{"name": "Proprietary System Name", "description": "What it does and why it's unique", "category": "hardware / software / infrastructure", "keySpecs": "Key specs if relevant", "differentiators": "What makes it unique vs off-the-shelf"}],
  "coreIP": {"patents": [{"title": "patent title", "status": "granted / filed", "url": "URL or ''"}], "proprietarySystems": ["system name"], "keyClaims": ["key algorithmic claim"]},
  "differentiationFlags": {"technicallyNovel": ["real technical novelty"], "commerciallyPositioned": ["how it's marketed as novel"]},

  "marketSize": {"tam": "$XB", "sam": "$XB", "som": "$XB"},
  "marketDrivers": ["macro tailwind 1", "macro tailwind 2"],
  "competitiveMatrix": [
    {"name": "Competitor A", "type": "direct", "funding": "$XM", "headcount": "~X", "keyDifferentiator": "their edge", "moatSummary": "moat in one line"},
    {"name": "Competitor B", "type": "indirect", "funding": "$XM", "headcount": "~X", "keyDifferentiator": "their edge", "moatSummary": "moat in one line"}
  ],
  "riskRegister": [
    {"category": "Revenue", "description": "risk description", "mitigation": "mitigation strategy", "severity": "medium", "confidence": "moderate"},
    {"category": "Regulatory", "description": "risk description", "mitigation": "mitigation strategy", "severity": "high", "confidence": "low"}
  ],
  "regulatoryEnvironment": {"relevantLaws": ["law name"], "oversightBodies": ["body name"], "pendingLegislation": ["bill or regulation"], "notes": "additional context"},

  "leadership": [
    {"name": "Full Name", "title": "CEO", "initials": "FN", "background": "1-sentence background", "linkedInUrl": "URL or ''"},
    {"name": "Full Name", "title": "CTO", "initials": "FN", "background": "1-sentence background", "linkedInUrl": "URL or ''"}
  ],
  "boardOfDirectors": [{"name": "Full Name", "title": "Chairperson", "affiliation": "Company/Org", "isInvestorSeat": true}],
  "keyHiresDepartures": {"notableHires": [{"name": "Name", "title": "Title", "date": "YYYY-MM", "previousCompany": "PrevCo"}], "notableDepartures": [{"name": "Name", "title": "Title", "date": "YYYY-MM"}]},
  "orgSizeByFunction": [{"function": "Engineering", "percentage": "40%"}, {"function": "Sales & Marketing", "percentage": "30%"}, {"function": "Operations", "percentage": "30%"}],

  "gtmMotion": "2-3 sentences on GTM strategy — direct sales, PLG, channel, enterprise, etc.",
  "targetCustomerSegments": [{"segment": "segment name", "tags": ["tag1", "tag2"]}],
  "distributionChannels": ["channel 1", "channel 2"],
  "salesCycleSignal": {"estimatedCycleLength": "e.g. 3-6 months", "dealSizeRange": "e.g. $50K-$200K"},
  "knownCustomers": [{"name": "Customer Name", "description": "context", "isPublic": true}],
  "partnershipEcosystem": [{"partner": "Partner Name", "type": "reseller / integrator / strategic", "description": "what they do together"}],

  "timeline": [
    {"date": "YYYY-MM-DD", "event": "Company Founded", "description": "brief description", "sourceUrl": "URL", "category": "News"},
    {"date": "YYYY-MM", "event": "Series A", "description": "brief description", "sourceUrl": "URL", "category": "Funding"},
    {"date": "YYYY-MM", "event": "Product Launch", "description": "brief description", "sourceUrl": "URL", "category": "Product"}
  ],

  "news": [
    {"headline": "article headline", "source": "publication name", "date": "YYYY-MM-DD", "summary": "1-sentence summary", "url": "full URL", "categories": ["funding"], "isUnverified": false},
    {"headline": "article headline", "source": "publication name", "date": "YYYY-MM-DD", "summary": "1-sentence summary", "url": "full URL", "categories": ["product"], "isUnverified": false}
  ],

  "sources": [
    {"claim": "every factual statement should have a source", "sourceName": "source name", "url": "URL", "dateAccessed": "YYYY-MM-DD", "verified": true},
    {"claim": "another claim", "sourceName": "source name", "url": "URL", "dateAccessed": "YYYY-MM-DD", "verified": true}
  ],

  "jobs": "full URL to the company's careers page, e.g. https://company.com/careers. If unknown, set to empty string."
}`;

      const outputText = await streamAgent4Generation({
        userPrompt: finalPrompt,
        systemPrompt: "You are Agent-4, Compiled Schema Lead Editor at StartupWiki. Output valid JSON ONLY. EVERY field must be populated with real content from the source material. Array fields MUST contain 2+ entries each. Empty arrays are NOT acceptable. The jobs field must be a string URL, not an array. Output JSON only — no markdown, no wrapper text.",
        responseJson: true,
        temperature: 0.2,
        maxTokens: 4000
      }, tempId);

      generatedProfile = sanitizeStartupProfile(await cleanAndParseJSONAsync(outputText, tempId));
      agentLogs.push({
        type: "synthesis",
        agent: "Agent-4 (Lead Editor & Compiler)",
        message: `Drafted full startup profile: ${generatedProfile.about ? generatedProfile.about.substring(0, 80) : "N/A"}. Products: ${(generatedProfile.products || []).length}, Competitors: ${(generatedProfile.competitiveMatrix || []).length}, Leadership: ${(generatedProfile.leadership || []).length}, Timeline: ${(generatedProfile.timeline || []).length}`,
        timestamp: new Date().toISOString()
      });
    }

    generatedProfile.leadership = (generatedProfile.leadership || []).map((t: any) => {
      if (!t.linkedInUrl || t.linkedInUrl.trim() === "" || t.linkedInUrl.includes("example.com") || isPlaceholderUrl(t.linkedInUrl)) {
        t.linkedInUrl = null;
      }
      return t;
    });
    generatedProfile.news = (generatedProfile.news || []).map((art: any) => {
      if (!art.url || art.url.trim() === "" || art.url.includes("example.com") || isPlaceholderUrl(art.url)) {
        art.url = null;
      }
      return art;
    });
    const crawledSources = extractSourcesFromSearchResults(resPeople + resFinancing + resProduct + resSectors + resJobs + resWebsite, "Research");
    if (websiteUrl) crawledSources.unshift({ title: `${name} Website`, url: websiteUrl, type: "Official" });
    const existingClaims = new Set<string>();
    for (const src of crawledSources) {
      if (src.url && !existingClaims.has(src.url)) {
        existingClaims.add(src.url);
        generatedProfile.sources.push({
          claim: `Referenced in ${src.title}`,
          sourceName: src.title,
          url: src.url,
          dateAccessed: new Date().toISOString().split("T")[0],
          verified: true,
        });
      }
    }

    const id = name.toLowerCase().trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

    existingList = readStartups();
    let finalId = id;
    let count = 1;
    while (existingList.some((s) => s.id === finalId)) {
      finalId = `${id}-${count}`;
      count++;
    }

    const h = generatedProfile.header || {};
    const newStartup = {
      id: finalId,
      name,
      industry,
      schemaVersion: 1,
      tagline: tagline || h.tagline || null,
      elevatorPitch: normalizedElevatorPitch,
      logoEmoji: h.logo || "🚀",
      websiteUrl: websiteUrl || h.website || undefined,
      foundedYear: foundedYear || h.foundedYear || null,
      location: location || h.hq || null,
      founders: foundersArray.length > 0 ? foundersArray : (h.name ? [h.name] : []),
      lastUpdated: new Date().toISOString(),
      profile: generatedProfile,
      agentLogs,
      profileQuality: computeQualityScore(generatedProfile),
    };

    agentLogs.push({
      type: "system",
      agent: "System Orchestrator",
      message: "Startup wiki compiler completed successfully. Saved to database ledger.",
      timestamp: new Date().toISOString()
    });

    if (tempId) {
      const existing = generationProgresses.get(tempId);
      if (existing) {
        existing.stage = "Generation complete!";
        existing.percent = 100;
        existing.status = "completed";
        generationProgresses.set(tempId, existing);
      }
    }

    existingList.push(newStartup);
    writeStartups(existingList);

    if (firestoreDb) {
      firestoreDb.collection("startups").doc(newStartup.id).set({
        ...newStartup,
        schemaVersion: 1,
        createdBy: "batch-generator",
        creatorEmail: "batch@generator",
      }).then(() => {
        console.log(`[Firebase] Wrote ${newStartup.id} to examples collection.`);
      }).catch((e: any) => {
        console.warn(`[Firebase] Failed to write ${newStartup.id} to examples:`, e.message);
      });
    }

    broadcastStream(tempId, "profile", { profile: newStartup });
    broadcastStream(tempId, "done", {});
    if (suggestionId) {
      try {
        const allSuggestions = readSuggestions();
        const sugIdx = allSuggestions.findIndex(s => s.id === suggestionId);
        if (sugIdx !== -1 && allSuggestions[sugIdx].status !== "completed") {
          allSuggestions[sugIdx].status = "completed";
          allSuggestions[sugIdx].startupId = newStartup.id;
          writeSuggestions(allSuggestions);
        }
      } catch (e) {
        console.error("Failed to auto-complete suggestion:", e);
      }
    }
    setTimeout(() => {
      closeStream(tempId);
      preferredProviderForPipeline.delete(tempId);
      workingOpenRouterConfig.delete(tempId);
      geminiExhaustedPipelines.delete(tempId);
    }, 1000);

    res.json(newStartup);
  } catch (err: any) {
    console.error("Gemini Multi-Agent Error:", err);
    const errorMsg = getErrorMessage(err);

    broadcastStream(tempId, "error", { error: errorMsg });

    agentLogs.push({
      type: "system",
      agent: "System Orchestrator",
      message: `Error encountered: ${errorMsg}. Building fallback profile with available data.`,
      timestamp: new Date().toISOString()
    });

    // Build a fallback profile using whatever data we have, never close the stream with error
    const fallbackProfile = {
      header: { logo: "🚀", name: name || "Startup", tagline: "", foundedYear: "", hq: "", employeeCount: "", website: websiteUrl || "", stage: "" },
      theTake: `${name || "This startup"} is an emerging company in the ${industry || "technology"} sector with potential for growth and market expansion.`,
      quickStats: [],
      about: `${name || "This startup"} is an emerging company focused on innovation in the ${industry || "technology"} sector.`,
      latestSignal: [],
      fundingRounds: [],
      valuationHistory: [],
      keyFinancialMetrics: { grossMargin: "—", ltvCac: "—", paybackPeriod: "—", arr: "—" },
      revenueStatus: { text: "No public revenue disclosed", sourced: false },
      capTableSummary: [],
      investorCards: [],
      roundByRound: [],
      notableAngels: [],
      products: [{ name: "Core Platform", description: "Primary product offering.", category: "software", deploymentStatus: "live", longDescription: "", keySpecs: "", knownCustomers: [], differentiators: "" }],
      pricingModel: "Not disclosed",
      integrationEcosystem: [],
      techStack: [],
      proprietaryTech: [],
      coreIP: { patents: [], proprietarySystems: [], keyClaims: [] },
      differentiationFlags: { technicallyNovel: [], commerciallyPositioned: [] },
      marketSize: { tam: "Not disclosed", sam: "Not disclosed", som: "Not disclosed" },
      marketDrivers: [],
      competitiveMatrix: [],
      riskRegister: [{ category: "Execution", description: "Early-stage execution risk.", mitigation: "Agile development and iterative delivery.", severity: "medium", confidence: "unverified" }],
      regulatoryEnvironment: { relevantLaws: [], oversightBodies: [], pendingLegislation: [], notes: "" },
      leadership: [],
      boardOfDirectors: [],
      keyHiresDepartures: { notableHires: [], notableDepartures: [] },
      orgSizeByFunction: [],
      gtmMotion: "Not disclosed",
      targetCustomerSegments: [],
      distributionChannels: [],
      salesCycleSignal: { estimatedCycleLength: "—", dealSizeRange: "—" },
      knownCustomers: [],
      partnershipEcosystem: [],
      timeline: [{ date: "Founding", event: "Company Founded", description: `Startup operations initialized.`, sourceUrl: "", category: "News" }],
      news: [],
      sources: [{ claim: "Profile generated from available data.", sourceName: "StartupWiki AI Pipeline", url: "", dateAccessed: new Date().toISOString().split("T")[0], verified: true }],
      jobs: "",
    };

    if (!generatedProfile || !generatedProfile.theTake) {
      generatedProfile = sanitizeStartupProfile(fallbackProfile);
    }

    if (tempId) {
      const existing = generationProgresses.get(tempId);
      if (existing) {
        existing.stage = "Generation completed with fallback data";
        existing.percent = 100;
        existing.status = "completed";
        existing.logs = [...(existing.logs || []), {
          type: "system",
          agent: "System Orchestrator",
          message: `⚠️ Generation encountered errors (${errorMsg.substring(0, 150)}). Fallback data used for unavailable fields.`,
          timestamp: new Date().toISOString()
        }];
        generationProgresses.set(tempId, existing);
      }
    }

    // Send fallback profile and done event instead of error — never close stream abruptly
    const h = generatedProfile.header || {};
    const fallbackStartup = {
      id: tempId ? `fallback_${tempId}` : `fallback_${Date.now()}`,
      name,
      industry: industry || "Technology",
      schemaVersion: 1,
      tagline: tagline || h.tagline || "Emerging Startup",
      elevatorPitch: elevatorPitch || "",
      logoEmoji: h.logo || "🚀",
      websiteUrl: websiteUrl || h.website || "",
      foundedYear: h.foundedYear || "",
      location: h.hq || "",
      founders: [],
      lastUpdated: new Date().toISOString(),
      profile: generatedProfile,
      agentLogs
    };

    broadcastStream(tempId, "agent", { agent: "System Orchestrator", content: "⚠️ Generation completed with partial data — some fields used fallback values." });
    broadcastStream(tempId, "profile", { profile: fallbackStartup });
    broadcastStream(tempId, "done", {});
    if (suggestionId) {
      try {
        const allSuggestions = readSuggestions();
        const sugIdx = allSuggestions.findIndex(s => s.id === suggestionId);
        if (sugIdx !== -1 && allSuggestions[sugIdx].status !== "completed") {
          allSuggestions[sugIdx].status = "completed";
          allSuggestions[sugIdx].startupId = fallbackStartup.id;
          writeSuggestions(allSuggestions);
        }
      } catch (e) {
        console.error("Failed to auto-complete suggestion (fallback):", e);
      }
    }
    setTimeout(() => {
      closeStream(tempId);
      preferredProviderForPipeline.delete(tempId);
      workingOpenRouterConfig.delete(tempId);
      geminiExhaustedPipelines.delete(tempId);
    }, 1000);

    existingList.push(fallbackStartup);
    writeStartups(existingList);
    res.json(fallbackStartup);
  }
});

// 5. Refine an existing profile based on editorial advice
app.post("/api/startups/:id/refine", requireAdmin, async (req, res) => {
  const { refinePrompt } = req.body;
  if (!refinePrompt || refinePrompt.trim() === "") {
    return res.status(400).json({ error: "Refinement prompt is required." });
  }

  const list = readStartups();
  const index = list.findIndex((s) => s.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: "Startup not found on the wiki" });
  }

  const oldStartup = list[index];
  const refineLogs = oldStartup.agentLogs || [];

  refineLogs.push({
    type: "system",
    agent: "System Orchestrator",
    message: `Received editorial refinement instruction: "${refinePrompt}"`,
    timestamp: new Date().toISOString()
  });

  refineLogs.push({
    type: "synthesis",
    agent: "Head Executive Editor",
    message: `Reviewing previous wiki draft for "${oldStartup.name}" and scheduling refinement block.`,
    timestamp: new Date().toISOString()
  });

  try {
    const promptText = `
      You are revising the wiki entry for "${oldStartup.name}" (Industry: ${oldStartup.industry}).
      User refinement request: "${refinePrompt}"

      CURRENT PROFILE (update this with the refinement):
      ${JSON.stringify(oldStartup.profile, null, 2)}

      CRITICAL INSTRUCTIONS:
      - Return the FULL updated profile JSON, not just changed fields.
      - Every array must contain real entries — DO NOT return empty arrays unless truly impossible to populate.
      - Minimum requirements: competitiveMatrix >= 4 entries, timeline >= 3 entries, news >= 2 entries, sources >= 3 entries, quickStats >= 4 entries.
      - leadership must include at minimum CEO and at least 2 other C-suite/VP members.
      - fundingRounds must include every round mentioned in the refinement or existing profile.
      - If the refinement mentions new competitors, add them to competitiveMatrix.
      - The jobs field must be a string URL to the company's careers page, NOT an array.
      - DO NOT use Forbidden phrases: "poised to disrupt", "game-changing", "revolutionary", "seamlessly", "cutting-edge", "world-class".
      - Output valid JSON only — no markdown, no comments.
    `;

    console.log(`Refining Startup Profile for ${oldStartup.name}...`);

    const outputText = await callOpenRouter({
      userPrompt: promptText,
      systemPrompt: "You are the head executive editor at StartupWiki. You MUST output a complete valid JSON object matching the 12-tab schema. Every field must be populated with real content. Array fields must have 2+ entries each. Never return empty arrays. Never use placeholder text.",
      responseJson: true,
      temperature: 0.7
    });

    if (!outputText) {
      throw new Error("No output was received from the Gemini refinement request.");
    }

    const generatedProfile = sanitizeStartupProfile(await cleanAndParseJSONAsync(outputText));

    generatedProfile.leadership = (generatedProfile.leadership || []).map((t: any) => {
      if (!t.linkedInUrl || t.linkedInUrl.trim() === "" || t.linkedInUrl.includes("example.com") || isPlaceholderUrl(t.linkedInUrl)) {
        t.linkedInUrl = null;
      }
      return t;
    });

    generatedProfile.news = (generatedProfile.news || []).map((art: any) => {
      if (!art.url || art.url.trim() === "" || art.url.includes("example.com") || isPlaceholderUrl(art.url)) {
        art.url = null;
      }
      return art;
    });

    oldStartup.lastUpdated = new Date().toISOString();
    oldStartup.profile = generatedProfile;

    refineLogs.push({
      type: "synthesis",
      agent: "Head Executive Editor",
      message: `Refined profile schema updated successfully.`,
      timestamp: new Date().toISOString()
    });

    refineLogs.push({
      type: "system",
      agent: "System Orchestrator",
      message: "Refinement process finalized.",
      timestamp: new Date().toISOString()
    });

    oldStartup.agentLogs = refineLogs;
    list[index] = oldStartup;
    writeStartups(list);
    res.json(oldStartup);
  } catch (err: any) {
    console.error("Refinement Error:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Failed to refine the profile." });
  }
});

// 7. Full profile save (manual edit) — overwrites the startup in both JSON store and Firestore
app.post("/api/startups/:id/save", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updatedData = req.body;
    if (!updatedData || !updatedData.name || !updatedData.industry) {
      return res.status(400).json({ error: "Name and industry are required." });
    }

    const list = readStartups();
    const index = list.findIndex((s) => s.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "Startup not found on the wiki" });
    }

    const cleanedData = stripImageDataUrls(updatedData);
    cleanedData.profile = { ...cleanedData.profile, schemaVersion: 1 };
    list[index] = { ...list[index], ...cleanedData, id, lastUpdated: new Date().toISOString() };
    writeStartups(list);
    res.json({ success: true, startup: list[index] });
  } catch (err: any) {
    console.error("[Save Startup] Error:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Failed to save startup." });
  }
});

// 7b. Schema migration — label all existing profiles with schemaVersion: 1
app.post("/api/migrate/schema-v1", async (req, res) => {
  try {
    const list = readStartups();
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].schemaVersion) {
        list[i].schemaVersion = 1;
        count++;
      }
      if (list[i].profile && !list[i].profile.schemaVersion) {
        list[i].profile.schemaVersion = 1;
      }
    }
    writeStartups(list);
    res.json({ migrated: count, total: list.length });
  } catch (err: any) {
    res.status(500).json({ error: getErrorMessage(err) || "Migration failed." });
  }
});

// 8. Bulk delete all startups
app.post("/api/startups/purge", requireAdmin, async (req, res) => {
  try {
    writeStartups([]);
    res.json({ success: true, message: "All startups purged." });
  } catch (err: any) {
    res.status(500).json({ error: getErrorMessage(err) || "Failed to purge startups." });
  }
});

// --- SUGGESTIONS / APPROVALS SYSTEM ---

interface Suggestion {
  id: string;
  name: string;
  industry: string;
  elevatorPitch: string;
  submittedBy: string;
  submitterEmail: string;
  status: "pending" | "approved" | "rejected" | "generating" | "completed" | "failed";
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  error?: string;
  startupId?: string;
  tempId?: string;
}

const SUGGESTIONS_FILE = path.join(process.cwd(), "suggestions.json");

function readSuggestions(): Suggestion[] {
  try {
    if (fs.existsSync(SUGGESTIONS_FILE)) {
      return JSON.parse(fs.readFileSync(SUGGESTIONS_FILE, "utf-8"));
    }
  } catch (e) {
    console.error("Error reading suggestions file:", e);
  }
  return [];
}

function writeSuggestions(data: Suggestion[]) {
  try {
    fs.writeFileSync(SUGGESTIONS_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("Error writing suggestions file:", e);
  }
}

// POST /api/suggestions - Create a new suggestion
app.post("/api/suggestions", (req, res) => {
  const { name, industry, elevatorPitch, submittedBy, submitterEmail } = req.body;
  if (!name || !industry) {
    return res.status(400).json({ error: "Name and industry are required." });
  }

  const suggestions = readSuggestions();
  const id = "sug_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();
  const suggestion: Suggestion = {
    id,
    name: name.trim(),
    industry: industry.trim(),
    elevatorPitch: (elevatorPitch || "").trim(),
    submittedBy: submittedBy || "",
    submitterEmail: submitterEmail || "",
    status: "pending",
    createdAt: new Date().toISOString()
  };
  suggestions.push(suggestion);
  writeSuggestions(suggestions);

  console.log(`[Suggestions] New suggestion created: ${suggestion.name} (${suggestion.id})`);
  res.json({ success: true, id });
});

// GET /api/suggestions - List all suggestions
app.get("/api/suggestions", (req, res) => {
  res.set("Cache-Control", "public, max-age=10, stale-while-revalidate=10");
  const suggestions = readSuggestions();
  res.json(suggestions);
});

// PUT /api/suggestions/:id - Update a suggestion
app.put("/api/suggestions/:id", requireAdmin, (req, res) => {
  const suggestions = readSuggestions();
  const index = suggestions.findIndex(s => s.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: "Suggestion not found" });
  }
  const updates = req.body;
  const allowedFields = ["status", "approvedAt", "approvedBy", "error", "startupId", "tempId"];
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      (suggestions[index] as any)[field] = updates[field];
    }
  }
  writeSuggestions(suggestions);
  res.json({ success: true, suggestion: suggestions[index] });
});

// DELETE /api/suggestions/:id - Delete a suggestion
app.delete("/api/suggestions/:id", requireAdmin, (req, res) => {
  const suggestions = readSuggestions();
  const index = suggestions.findIndex(s => s.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: "Suggestion not found" });
  }
  suggestions.splice(index, 1);
  writeSuggestions(suggestions);
  res.json({ success: true });
});

// POST /api/suggestions/:id/approve - Approve a suggestion (marks as generating)
app.post("/api/suggestions/:id/approve", requireAdmin, (req, res) => {
  const suggestions = readSuggestions();
  const sug = suggestions.find(s => s.id === req.params.id);
  if (!sug) return res.status(404).json({ error: "Suggestion not found" });
  if (sug.status !== "pending") return res.status(400).json({ error: `Suggestion is ${sug.status}, not pending` });

  sug.status = "generating";
  sug.approvedAt = new Date().toISOString();
  sug.approvedBy = req.body.approvedBy || "admin";
  writeSuggestions(suggestions);

  res.json({ success: true, suggestion: sug });
});

// POST /api/suggestions/:id/generate - Atomic approve + generate (server handles retries)
app.post("/api/suggestions/:id/generate", requireAdmin, async (req, res) => {
  const suggestions = readSuggestions();
  const index = suggestions.findIndex(s => s.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Suggestion not found" });

  const sug = suggestions[index];
  if (sug.status === "generating") return res.status(400).json({ error: "Already generating" });

  sug.status = "generating";
  sug.approvedAt = new Date().toISOString();
  sug.approvedBy = req.body.approvedBy || "admin";
  writeSuggestions(suggestions);

  const tempId = "job_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();

  const MAX_RETRIES = 10;
  let lastError: string = "";

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Set up progress tracking
      generationProgresses.set(tempId, {
        name: sug.name,
        stage: `Generation attempt ${attempt}/${MAX_RETRIES}...`,
        status: "running",
        percent: 5,
        logs: []
      });

      const internalRes = await fetch(`http://localhost:${PORT}/api/startups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: sug.name,
          industry: sug.industry,
          elevatorPitch: sug.elevatorPitch || "",
          tagline: "",
          foundedYear: "",
          location: "",
          founders: "",
          websiteUrl: "",
          answers: {},
          skipClarification: true,
          tempId
        }),
        signal: AbortSignal.timeout(300000)
      });

      if (!internalRes.ok) {
        const errData = await internalRes.json().catch(() => ({ error: "Generation failed" }));
        throw new Error(errData.error || `HTTP ${internalRes.status}`);
      }

      const startupData = await internalRes.json();

      // Update suggestion to completed
      const updatedSuggestions = readSuggestions();
      const updatedIdx = updatedSuggestions.findIndex(s => s.id === sug.id);
      if (updatedIdx !== -1) {
        updatedSuggestions[updatedIdx].status = "completed";
        updatedSuggestions[updatedIdx].startupId = startupData.id;
        writeSuggestions(updatedSuggestions);
      }

      return res.json({ success: true, startup: startupData, tempId });
    } catch (err: any) {
      lastError = err.message || "Unknown error";
      console.error(`[Suggestions] Generation attempt ${attempt}/${MAX_RETRIES} failed:`, lastError);
      console.error(`[Suggestions] Full error:`, err);
      if (err?.cause) console.error(`[Suggestions] Error cause:`, err.cause);

      if (attempt >= MAX_RETRIES) {
        const updatedSuggestions = readSuggestions();
        const failedIdx = updatedSuggestions.findIndex(s => s.id === sug.id);
        if (failedIdx !== -1) {
          updatedSuggestions[failedIdx].status = "failed";
          updatedSuggestions[failedIdx].error = lastError;
          writeSuggestions(updatedSuggestions);
        }
        return res.status(500).json({ error: `Generation failed after ${MAX_RETRIES} attempts: ${lastError}` });
      }

      // Update error message for retry
      const retrySuggestions = readSuggestions();
      const retryIdx = retrySuggestions.findIndex(s => s.id === sug.id);
      if (retryIdx !== -1) {
        retrySuggestions[retryIdx].error = `Attempt ${attempt} failed, retrying...`;
        writeSuggestions(retrySuggestions);
      }

      await new Promise(r => setTimeout(r, 3000));
    }
  }
});

// Admin chat endpoint — fast, with web search, non-streaming
app.post("/api/startups/:id/chat", async (req, res) => {
  try {
    const { message } = req.body;
    const { id } = req.params;
    if (!message) return res.status(400).json({ error: "Message is required." });

    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === id);
    if (index === -1) return res.status(404).json({ error: "Startup not found." });
    const startup = list[index];
    const p = startup.profile || {};

    const webSearchPromise = runWebSearch(`${startup.name} ${message}`)
      .catch(() => ({ provider: "none", query: `${startup.name} ${message}`, results: [], error: "Request failed" }));
    const timeoutPromise = new Promise<WebSearchResponse>(resolve => setTimeout(() => resolve({ provider: "none", query: "", results: [], error: "Timeout" }), 4000));
    const webSearchResponse = await Promise.race([webSearchPromise, timeoutPromise]);
    const webContext = webSearchResponse.results.map((r, idx) => 
      `Result [${idx + 1}]:\nTitle: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`
    ).join("\n\n");

    const profileSummary = {
      name: startup.name,
      tagline: startup.tagline,
      industry: startup.industry,
      header: p.header,
      theTake: p.theTake?.slice(0, 500),
      about: p.about?.slice(0, 1000),
      fundingRounds: (p.fundingRounds || []).map((r: any) => ({ roundType: r.roundType, amount: r.amount, date: r.date, leadInvestors: r.leadInvestors })),
      products: (p.products || []).map((pr: any) => ({ name: pr.name, description: pr.description?.slice(0, 200) })),
      investors: (p.investorCards || []).map((i: any) => i.firmName),
      marketSize: p.marketSize,
      competitors: (p.competitiveMatrix || []).map((c: any) => ({ name: c.name, keyDifferentiator: c.keyDifferentiator })),
      revenueStatus: p.revenueStatus,
      gtmMotion: p.gtmMotion?.slice(0, 300),
      pricingModel: p.pricingModel?.slice(0, 300),
      leadership: (p.leadership || []).map((l: any) => ({ name: l.name, title: l.title })),
      techStack: p.techStack,
    };

    const prompt = `You are a helpful AI assistant and profile editor for "${startup.name}" (${startup.industry}). You have access to edit the startup's profile data.

The admin says: "${message}"

Current profile summary:
${JSON.stringify(profileSummary, null, 2)}

${webContext ? `Web research:\n${webContext}` : ""}

Based on their request, you can either:
A) Make changes to the profile, OR
B) Just have a conversation and answer questions without changing anything.

Output ONLY valid JSON with this structure:
{
  "response": "Your natural reply to the admin. Be conversational and helpful. If you made changes, say what you changed. If you're just chatting, respond naturally.",
  "fields": {
    "theTake": "new text or null if unchanged",
    "about": "new text or null if unchanged",
    "gtmMotion": "new text or null if unchanged",
    "pricingModel": "new text or null if unchanged",
    "header.stage": "new value or null if unchanged",
    "header.employeeCount": "new value or null if unchanged",
    "revenueStatus": {"text": "...", "source": "..."} or null if unchanged,
    "marketSize": {"tam": "...", "sam": "...", "som": "..."} or null if unchanged
  }
}

Rules:
- If the admin asks YOU a question (not about editing), just respond in "response" and set "fields" to null or {}.
- If they ask for changes, set "fields" with ONLY the fields being changed. Set unchanged fields to null.
- Be conversational. Say things like "I've updated the tagline to..." or "Looking at the data, here's what I found..."
- You can set any dot-notation profile path, not just the ones listed above.`;

    const raw = await callOpenRouter({
      userPrompt: prompt,
      systemPrompt: `You are a conversational AI assistant and profile editor for "${startup.name}". Be helpful and natural. Output ONLY valid JSON with "response" (string) and optional "fields" (object of dot-notation profile paths to new values). If no changes needed, set "fields" to null or omit it.`,
      responseJson: true,
      temperature: 0.5,
      maxTokens: 4096,
    });

    const parsed = (() => { try { return JSON.parse(raw || "{}"); } catch { return null; } })();
    let updated = false;

    if (parsed?.fields && typeof parsed.fields === "object") {
      function deepSet(obj: any, path: string, value: any) {
        if (value === null || value === undefined) return;
        const keys = path.split(".");
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
          if (!current[keys[i]] || typeof current[keys[i]] !== "object") current[keys[i]] = {};
          current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
      }
      for (const [path, value] of Object.entries(parsed.fields)) {
        if (value !== null && value !== undefined) {
          deepSet(startup, `profile.${path}`, value);
          updated = true;
        }
      }
      if (updated) {
        startup.lastUpdated = new Date().toISOString();
        if (startup.profile) startup.profile.schemaVersion = 1;
        list[index] = startup;
        writeStartups(list);
        console.log(`[Admin Chat] Applied ${Object.keys(parsed.fields).filter(k => parsed.fields[k] != null).length} field update(s) to ${startup.name}`);
      }
    }

    const reply = parsed?.response || "Done. Refresh the page to see changes.";
    if (updated) {
      res.json({ response: reply + " Refresh to apply changes.", updated: true });
    } else {
      res.json({ response: reply, updated: false });
    }
  } catch (err: any) {
    console.error("[Admin Chat Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Chat processing failed." });
  }
});

// 9. Auto-enhance startup profile — researches missing fields and fills them in
app.post("/api/startups/:id/enhance", async (req, res) => {
  try {
    const { id } = req.params;
    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === id);
    if (index === -1) return res.status(404).json({ error: "Startup not found." });
    const startup = list[index];
    const p = startup.profile || {};

    // Research the startup via web search
    const webSearchPromise = runWebSearch(`${startup.name} ${startup.industry} funding investors team products`)
      .catch(() => ({ provider: "none", query: `${startup.name} ${startup.industry} funding investors team products`, results: [], error: "Request failed" }));
    const timeoutPromise = new Promise<WebSearchResponse>(resolve => setTimeout(() => resolve({ provider: "none", query: "", results: [], error: "Timeout" }), 8000));
    const webSearchResponse = await Promise.race([webSearchPromise, timeoutPromise]);
    const webContext = webSearchResponse.results.map((r, idx) => 
      `Result [${idx + 1}]:\nTitle: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`
    ).join("\n\n");

    const profileSnapshot = {
      name: startup.name,
      tagline: startup.tagline,
      industry: startup.industry,
      location: startup.location,
      foundedYear: startup.foundedYear,
      websiteUrl: startup.websiteUrl,
      founders: startup.founders,
      header: p.header || {},
      theTake: p.theTake || "",
      about: p.about || "",
      gtmMotion: p.gtmMotion || "",
      pricingModel: p.pricingModel || "",
      fundingRounds: p.fundingRounds || [],
      investorCards: p.investorCards || [],
      capTableSummary: p.capTableSummary || [],
      notableAngels: p.notableAngels || [],
      leadership: p.leadership || [],
      boardOfDirectors: p.boardOfDirectors || [],
      products: p.products || [],
      techStack: p.techStack || [],
      proprietaryTech: p.proprietaryTech || [],
      competitiveMatrix: p.competitiveMatrix || [],
      marketDrivers: p.marketDrivers || [],
      riskRegister: p.riskRegister || [],
      regulatoryEnvironment: p.regulatoryEnvironment || {},
      knownCustomers: p.knownCustomers || [],
      partnershipEcosystem: p.partnershipEcosystem || [],
      integrationEcosystem: p.integrationEcosystem || [],
      timeline: p.timeline || [],
      news: p.news || [],
      revenueStatus: p.revenueStatus || {},
      keyFinancialMetrics: p.keyFinancialMetrics || {},
      valuationHistory: p.valuationHistory || [],
      targetCustomerSegments: p.targetCustomerSegments || [],
      distributionChannels: p.distributionChannels || [],
      salesCycleSignal: p.salesCycleSignal || {},
      coreIP: p.coreIP || {},
      differentiationFlags: p.differentiationFlags || {},
      orgSizeByFunction: p.orgSizeByFunction || [],
      keyHiresDepartures: p.keyHiresDepartures || {},
      quickStats: p.quickStats || [],
      latestSignal: p.latestSignal || [],
    };

    const prompt = `You are an AI research assistant that enhances startup profiles. You have live web search results about "${startup.name}".

Current profile (empty or missing fields need to be filled):
${JSON.stringify(profileSnapshot, null, 2)}

${webContext ? `Web research:\n${webContext}` : "No live web results available."}

Your task: Identify fields that are empty, incomplete, or could be improved, and provide better values. Focus on:
1. Leadership/team details (CEO, CTO, founders, board members)
2. Products and what the company builds
3. Funding rounds, investors, valuation
4. Market positioning, competitors
5. Tech stack, proprietary tech
6. Company description / about section
7. Any other missing critical fields

Rules:
- Only provide values for fields that are currently empty/missing or clearly wrong
- Do NOT change fields that already have reasonable values
- Use web research data — do not fabricate
- For fields you don't have data on, leave them as null

Output ONLY valid JSON with this structure:
{
  "summary": "Brief summary of what was added/changed",
  "fields": {
    "about": "new text or null",
    "theTake": "new text or null",
    "gtmMotion": "new text or null",
    "pricingModel": "new text or null",
    "header.stage": "new stage or null",
    "header.employeeCount": "new count or null",
    "header.hq": "new hq or null",
    "revenueStatus": {"text": "...", "source": "..."} or null,
    "marketSize": {"tam": "...", "sam": "...", "som": "..."} or null,
    "leadership": [{"name": "...", "title": "..."}] or null,
    "boardOfDirectors": [{"name": "...", "title": "..."}] or null,
    "products": [{"name": "...", "description": "..."}] or null,
    "fundingRounds": [{"roundType": "...", "amount": "...", "date": "...", "leadInvestors": "..."}] or null,
    "investorCards": [{"firmName": "...", "type": "...", "notableInvestments": "..."}] or null,
    "competitiveMatrix": [{"name": "...", "keyDifferentiator": "..."}] or null,
    "techStack": [{"category": "...", "technologies": "..."}] or null,
    "knownCustomers": [{"name": "...", "industry": "..."}] or null,
    "keyFinancialMetrics": {"arr": "...", "grossMargin": "...", "ltvCac": "...", "paybackPeriod": "..."} or null,
    "targetCustomerSegments": [{"segment": "...", "description": "..."}] or null,
    "distributionChannels": ["..."] or null,
    "integrationEcosystem": ["..."] or null
  }
}`;

    const raw = await callOpenRouter({
      userPrompt: prompt,
      systemPrompt: `You are a profile enhancement agent. Analyze the startup profile, identify gaps using web research, and fill them in. Output ONLY valid JSON with "summary" and "fields".`,
      responseJson: true,
      temperature: 0.3,
      maxTokens: 8192,
    });

    const parsed = (() => { try { return JSON.parse(raw || "{}"); } catch { return null; } })();
    let updated = false;

    if (parsed?.fields && typeof parsed.fields === "object") {
      function deepSet(obj: any, path: string, value: any) {
        if (value === null || value === undefined) return;
        const keys = path.split(".");
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
          if (!current[keys[i]] || typeof current[keys[i]] !== "object") current[keys[i]] = {};
          current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
      }
      for (const [path, value] of Object.entries(parsed.fields)) {
        if (value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0)) {
          deepSet(startup, `profile.${path}`, value);
          updated = true;
        }
      }
      if (updated) {
        startup.lastUpdated = new Date().toISOString();
        if (startup.profile) startup.profile.schemaVersion = 1;
        list[index] = startup;
        writeStartups(list);
        console.log(`[Enhance] Applied ${Object.keys(parsed.fields).filter(k => parsed.fields[k] != null).length} field update(s) to ${startup.name}`);
      }
    }

    res.json({
      success: true,
      summary: parsed?.summary || "Profile enhanced.",
      updated,
      startup: list[index],
    });
  } catch (err: any) {
    console.error("[Enhance Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Enhance failed." });
  }
});

// 10. Scan & Fix — AI agent scans profile sections for issues and fixes them
app.post("/api/startups/:id/scan", async (req, res) => {
  try {
    const { id } = req.params;
    const { section, note } = req.body;

    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === id);
    if (index === -1) return res.status(404).json({ error: "Startup not found." });
    const startup = list[index];
    const p = startup.profile || {};

    const sectionFilter = section && section !== "all" ? section : null;
    const sectionData: any = {};
    if (sectionFilter) {
      const sectionKeys = sectionFilter.split(",");
      for (const key of sectionKeys) {
        sectionData[key.trim()] = (p as any)[key.trim()] || null;
      }
    } else {
      const profileKeys = [
        "theTake", "about", "quickStats", "latestSignal",
        "fundingRounds", "valuationHistory", "keyFinancialMetrics", "revenueStatus", "capTableSummary",
        "investorCards", "roundByRound", "notableAngels",
        "products", "techStack", "proprietaryTech", "coreIP", "differentiationFlags", "pricingModel", "integrationEcosystem",
        "marketDrivers", "competitiveMatrix", "riskRegister", "regulatoryEnvironment",
        "gtmMotion", "targetCustomerSegments", "distributionChannels", "salesCycleSignal", "knownCustomers", "partnershipEcosystem",
        "leadership", "boardOfDirectors", "keyHiresDepartures", "orgSizeByFunction",
        "timeline", "news", "sources",
      ];
      for (const k of profileKeys) {
        sectionData[k] = (p as any)[k] || null;
      }
    }

    const webSearchPromise = runWebSearch(`${startup.name} ${startup.industry} ${note || ""}`)
      .catch(() => ({ provider: "none", query: `${startup.name} ${startup.industry} ${note || ""}`, results: [], error: "Request failed" }));
    const timeoutPromise = new Promise<WebSearchResponse>(resolve => setTimeout(() => resolve({ provider: "none", query: "", results: [], error: "Timeout" }), 8000));
    const webSearchResponse = await Promise.race([webSearchPromise, timeoutPromise]);
    const webContext = webSearchResponse.results.map((r, idx) => 
      `Result [${idx + 1}]:\nTitle: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`
    ).join("\n\n");

    const prompt = `You are a QA agent for StartupWiki. Scan the ${sectionFilter ? `${sectionFilter.split(",").length > 1 ? `"${sectionFilter}" sections` : `"${sectionFilter}" section`}` : "entire profile"} of "${startup.name}" (${startup.industry}) for issues and fix them.

Current data:
${JSON.stringify(sectionData, null, 2)}

${note ? `Admin instruction: "${note}"` : ""}

${webContext ? `Web research:\n${webContext}` : ""}

Scan for: INACCURACIES, INCONSISTENCIES, MISSING DATA, LOW QUALITY text (vague/generic), FORMATTING ISSUES, OUTDATED INFO.

Output ONLY valid JSON:
{
  "summary": "What was found and fixed",
  "issues": [{"type": "inaccuracy|inconsistency|missing|quality|formatting|outdated", "description": "what was wrong", "field": "field path", "fix": "what was changed"}],
  "fields": { "sectionField": newValue }
}
If no issues, set "fields" to null. Use dot notation for nested fields.`;

    const raw = await callOpenRouter({
      userPrompt: prompt,
      systemPrompt: `You are a thorough QA agent for startup profiles. Output ONLY valid JSON. Be honest — only flag real issues.`,
      responseJson: true,
      temperature: 0.3,
      maxTokens: 8192,
    });

    const parsed = (() => { try { return JSON.parse(raw || "{}"); } catch { return null; } })();
    let updated = false;

    if (parsed?.fields && typeof parsed.fields === "object") {
      function deepSet(obj: any, path: string, value: any) {
        if (value === null || value === undefined) return;
        const keys = path.split(".");
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
          if (!current[keys[i]] || typeof current[keys[i]] !== "object") current[keys[i]] = {};
          current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
      }
      for (const [path, value] of Object.entries(parsed.fields)) {
        if (value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0)) {
          deepSet(startup, `profile.${path}`, value);
          updated = true;
        }
      }
      if (updated) {
        startup.lastUpdated = new Date().toISOString();
        if (startup.profile) startup.profile.schemaVersion = 1;
        list[index] = startup;
        writeStartups(list);
        console.log(`[Scan] Applied fix(es) to ${startup.name}${sectionFilter ? ` (${sectionFilter})` : ""}: ${parsed.summary || ""}`);
      }
    }

    res.json({
      summary: parsed?.summary || "Scan complete. No issues found.",
      issues: parsed?.issues || [],
      updated,
      startup: list[index],
    });
  } catch (err: any) {
    console.error("[Scan Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Scan failed." });
  }
});

// ===== IMPROVEMENT PIPELINE: Audit, Research & Fill Missing Fields =====
app.post("/api/startups/:id/improve", async (req, res) => {
  try {
    const { id } = req.params;
    const { tempId, context } = req.body;

    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === id);
    if (index === -1) return res.status(404).json({ error: "Startup not found." });
    const startup = list[index];
    const p = startup.profile || {};

    // Setup progress tracking
    if (tempId) {
      generationProgresses.set(tempId, {
        name: `Improving: ${startup.name}`,
        stage: "Auditing profile for missing fields...",
        status: "running",
        percent: 5,
        logs: []
      });
    }

    const agentLogs: any[] = [];
    function logProgress(stage: string, percent: number) {
      agentLogs.push({
        type: "system",
        agent: "Improvement Pipeline",
        message: stage,
        timestamp: new Date().toISOString()
      });
      if (tempId) {
        const existing = generationProgresses.get(tempId) || {
          name: `Improving: ${startup.name}`,
          stage,
          status: "running",
          percent,
          logs: []
        };
        existing.stage = stage;
        existing.percent = percent;
        existing.logs = [...agentLogs];
        generationProgresses.set(tempId, existing);
      }
    }

    logProgress("Auditing profile for missing fields...", 10);

    // ── Stage 1: AUDIT ──
    const audit: { section: string; path: string; status: string; detail: string }[] = [];

    function isEmpty(val: any): boolean {
      return isEmptyOrPlaceholder(val);
    }

    function checkSection(label: string, path: string, value: any) {
      if (isEmpty(value)) {
        audit.push({ section: label, path, status: "missing", detail: "Empty or not provided" });
      } else if (Array.isArray(value) && value.length < 3) {
        audit.push({ section: label, path, status: "sparse", detail: `Only ${value.length} entries (aim for 3+)` });
      } else if (typeof value === "object" && value !== null) {
        const filled = Object.values(value).filter(v => !isEmpty(v)).length;
        const total = Object.keys(value).length;
        if (filled < total) {
          audit.push({ section: label, path, status: "partial", detail: `${filled}/${total} sub-fields filled` });
        }
      }
    }

    checkSection("Stage", "profile.header.stage", p.header?.stage);
    checkSection("Employee Count", "profile.header.employeeCount", p.header?.employeeCount);
    checkSection("HQ Location", "profile.header.hq", p.header?.hq);
    checkSection("The Take", "profile.theTake", p.theTake);
    checkSection("About", "profile.about", p.about);
    checkSection("Quick Stats", "profile.quickStats", p.quickStats);
    checkSection("Funding Rounds", "profile.fundingRounds", p.fundingRounds);
    checkSection("Valuation History", "profile.valuationHistory", p.valuationHistory);
    checkSection("Key Financial Metrics", "profile.keyFinancialMetrics", p.keyFinancialMetrics);
    checkSection("Revenue Status", "profile.revenueStatus", p.revenueStatus);
    checkSection("Cap Table Summary", "profile.capTableSummary", p.capTableSummary);
    checkSection("Investor Cards", "profile.investorCards", p.investorCards);
    checkSection("Notable Angels", "profile.notableAngels", p.notableAngels);
    checkSection("Products", "profile.products", p.products);
    checkSection("Pricing Model", "profile.pricingModel", p.pricingModel);
    checkSection("Tech Stack", "profile.techStack", p.techStack);
    checkSection("Proprietary Tech", "profile.proprietaryTech", p.proprietaryTech);
    checkSection("Core IP", "profile.coreIP", p.coreIP);
    checkSection("Differentiation Flags", "profile.differentiationFlags", p.differentiationFlags);
    checkSection("Market Size", "profile.marketSize", p.marketSize);
    checkSection("Market Drivers", "profile.marketDrivers", p.marketDrivers);
    checkSection("Competitive Matrix", "profile.competitiveMatrix", p.competitiveMatrix);
    checkSection("Risk Register", "profile.riskRegister", p.riskRegister);
    checkSection("Regulatory Environment", "profile.regulatoryEnvironment", p.regulatoryEnvironment);
    checkSection("Leadership", "profile.leadership", p.leadership);
    checkSection("Board of Directors", "profile.boardOfDirectors", p.boardOfDirectors);
    checkSection("Key Hires/Departures", "profile.keyHiresDepartures", p.keyHiresDepartures);
    checkSection("GTM Motion", "profile.gtmMotion", p.gtmMotion);
    checkSection("Target Customer Segments", "profile.targetCustomerSegments", p.targetCustomerSegments);
    checkSection("Distribution Channels", "profile.distributionChannels", p.distributionChannels);
    checkSection("Sales Cycle Signal", "profile.salesCycleSignal", p.salesCycleSignal);
    checkSection("Known Customers", "profile.knownCustomers", p.knownCustomers);
    checkSection("Partnership Ecosystem", "profile.partnershipEcosystem", p.partnershipEcosystem);
    checkSection("Timeline", "profile.timeline", p.timeline);
    checkSection("News", "profile.news", p.news);
    checkSection("Sources", "profile.sources", p.sources);
    checkSection("Jobs URL", "profile.jobs", p.jobs);
    checkSection("Integration Ecosystem", "profile.integrationEcosystem", p.integrationEcosystem);

    // ── Freshness / Recency Audit ──
    const now = new Date();
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

    // Check when the profile was last updated
    if (startup.lastUpdated) {
      const lastUpdated = new Date(startup.lastUpdated);
      if (lastUpdated < sixMonthsAgo) {
        const monthsSince = Math.round((now.getTime() - lastUpdated.getTime()) / (30 * 24 * 60 * 60 * 1000));
        audit.push({ section: "Last Updated", path: "lastUpdated", status: "stale", detail: `Profile last updated ${monthsSince} months ago — may be outdated` });
      }
    } else {
      audit.push({ section: "Last Updated", path: "lastUpdated", status: "missing", detail: "No last updated date" });
    }

    // Check if news entries are stale (all older than 6 months)
    if (p.news && Array.isArray(p.news) && p.news.length > 0) {
      const allOld = p.news.every((n: any) => {
        if (!n.date) return true;
        const d = new Date(n.date);
        return isNaN(d.getTime()) || d < sixMonthsAgo;
      });
      if (allOld) {
        audit.push({ section: "News", path: "profile.news", status: "stale", detail: "All news entries are 6+ months old — needs recent updates" });
      }
    }

    // Check if timeline entries are stale (all older than 6 months)
    if (p.timeline && Array.isArray(p.timeline) && p.timeline.length > 0) {
      const allOld = p.timeline.every((t: any) => {
        if (!t.date) return true;
        const d = new Date(t.date);
        return isNaN(d.getTime()) || d < sixMonthsAgo;
      });
      if (allOld) {
        audit.push({ section: "Timeline", path: "profile.timeline", status: "stale", detail: "All timeline entries are 6+ months old — needs recent milestones" });
      }
    }

    // Check for staleness in funding rounds (all rounds older than 18 months)
    if (p.fundingRounds && Array.isArray(p.fundingRounds) && p.fundingRounds.length > 0) {
      const eighteenMonthsAgo = new Date(now.getTime() - 540 * 24 * 60 * 60 * 1000);
      const allOld = p.fundingRounds.every((r: any) => {
        if (!r.date) return true;
        const d = new Date(r.date);
        return isNaN(d.getTime()) || d < eighteenMonthsAgo;
      });
      if (allOld) {
        audit.push({ section: "Funding Rounds", path: "profile.fundingRounds", status: "stale", detail: "All funding rounds are 18+ months old — possible newer rounds" });
      }
    }

    // Audit quickStats entries individually — filter out ones with empty or placeholder values
    if (p.quickStats && Array.isArray(p.quickStats)) {
      const badQuickStats = p.quickStats.filter((qs: any) => {
        const v = (qs.value || "").trim();
        return v === "" || v === "Unknown" || v === "Undisclosed" || v === "NOT_FOUND" || v === "TBD" || v === "N/A";
      });
      if (badQuickStats.length > 0) {
        audit.push({ section: "Quick Stats (bad entries)", path: "profile.quickStats", status: "missing", detail: `${badQuickStats.length} entries with placeholder values — will replace` });
      }
    }

    // Audit top-level display fields like tagline, elevatorPitch, founders, etc.
    const topLevelFields: { section: string; path: string; value: any }[] = [
      { section: "Tagline", path: "tagline", value: startup.tagline },
      { section: "Elevator Pitch", path: "elevatorPitch", value: startup.elevatorPitch },
      { section: "Founders", path: "founders", value: startup.founders },
      { section: "Founded Year", path: "foundedYear", value: startup.foundedYear },
      { section: "Location", path: "location", value: startup.location },
    ];
    for (const tf of topLevelFields) {
      if (isEmpty(tf.value) || (typeof tf.value === "string" && (tf.value.includes("innovative startup specialized in") || tf.value.includes("Create a realistic background")))) {
        audit.push({ section: tf.section, path: tf.path, status: "missing", detail: "Empty or generic placeholder" });
      }
    }

    logProgress(`Audit complete: ${audit.filter(a => a.status === "missing").length} missing, ${audit.filter(a => a.status === "sparse" || a.status === "partial").length} sparse fields`, 25);

    if (audit.length === 0) {
      logProgress("No improvement needed — all fields look complete.", 100);
      return res.json({ success: true, summary: "All fields already populated.", audit: [], updated: false, startup });
    }

    // ── Stage 2: TARGETED WEB RESEARCH ──
    const missingSections = audit.map(a => a.section);
    const searchQueries: string[] = [];
    if (missingSections.some(s => ["Funding Rounds", "Valuation History", "Key Financial Metrics", "Revenue Status", "Cap Table Summary", "Investor Cards", "Notable Angels"].includes(s))) {
      searchQueries.push(`${startup.name} funding investors raised valuation`);
    }
    if (missingSections.some(s => ["Leadership", "Board of Directors", "Key Hires/Departures", "Notable Angels"].includes(s))) {
      searchQueries.push(`${startup.name} CEO founders executives team`);
    }
    if (missingSections.some(s => ["Products", "Tech Stack", "Proprietary Tech", "Core IP", "Pricing Model"].includes(s))) {
      searchQueries.push(`${startup.name} product technology platform pricing`);
    }
    if (missingSections.some(s => ["Competitive Matrix", "Market Size", "Market Drivers", "Target Customer Segments", "Known Customers"].includes(s))) {
      searchQueries.push(`${startup.name} competitors market customers`);
    }
    if (missingSections.some(s => ["News", "Timeline", "Latest Signal", "Sources"].includes(s))) {
      searchQueries.push(`${startup.name} news 2025 2026`);
    }
    if (missingSections.some(s => ["About", "The Take", "GTM Motion", "Distribution Channels", "Sales Cycle Signal"].includes(s))) {
      searchQueries.push(`${startup.name} business model go to market`);
    }
    if (missingSections.some(s => ["Risk Register", "Regulatory Environment", "Integration Ecosystem", "Partnership Ecosystem"].includes(s))) {
      searchQueries.push(`${startup.name} partnerships regulatory risk`);
    }
    if (missingSections.some(s => ["Stage", "Employee Count", "HQ Location"].includes(s))) {
      searchQueries.push(`${startup.name} headquarters employees stage`);
    }

    // Always run a recency-focused search if any stale data was found
    if (audit.some(a => a.status === "stale")) {
      searchQueries.push(`${startup.name} 2025 2026 recent news updates funding`);
      searchQueries.push(`${startup.name} latest developments announcements`);
    }

    logProgress(`Running ${searchQueries.length} web research queries...`, 35);
    const webSearchResponses: WebSearchResponse[] = await Promise.all(
      searchQueries.map(q =>
        runWebSearch(q, tempId).catch(() => ({ provider: "none", query: q, results: [], error: "Request failed" }))
      )
    );
    const webContext = webSearchResponses
      .filter(r => r.results && r.results.length > 0)
      .map(r => r.results.map((res, idx) => 
        `Result [${idx + 1}]:\nTitle: ${res.title}\nURL: ${res.url}\nSnippet: ${res.snippet}`
      ).join("\n\n"))
      .join("\n\n---\n\n");

    logProgress("Web research complete. Generating improvements...", 50);

    // ── Stage 3: GENERATE IMPROVEMENTS ──
    const profileSnapshot: any = {};
    for (const a of audit) {
      const keys = a.path.replace("profile.", "").split(".");
      let val: any = p;
      for (const k of keys) {
        if (val && typeof val === "object") val = val[k];
        else { val = undefined; break; }
      }
      profileSnapshot[a.path.replace("profile.", "")] = val;
    }

    const improvementPrompt = `You are an AI research analyst tasked with improving the "${startup.name}" startup profile.

STARTUP: ${startup.name}
INDUSTRY: ${startup.industry}
TAGLINE: ${startup.tagline}
WEBSITE: ${startup.websiteUrl || "N/A"}

The following fields are MISSING, EMPTY, or INCOMPLETE:
${audit.map(a => `  - ${a.section} (${a.status}): ${a.detail}`).join("\n")}

Current (empty) values for these fields:
${JSON.stringify(profileSnapshot, null, 2)}

${webContext ? `WEB RESEARCH DATA:\n${webContext}` : "No web research results available."}

${context ? `ADDITIONAL CONTEXT FROM REQUESTER:\n${context}\n\n` : ""}TASK: For each missing/incomplete/stale field above, provide realistic, well-researched, UP-TO-DATE content. Follow these rules:
1. PRIORITIZE RECENCY — use the most recent web research data available. For news, timeline, and funding rounds, prefer entries from 2025 and 2026. Flag old data as stale and replace it with current information.
2. Use web research data where available — do not fabricate specific numbers unless they are common knowledge
3. For fields where no data exists, generate realistic but clearly labeled "estimated" content based on industry benchmarks and the company description
4. Every array must have at least 3 real entries (competitiveMatrix, leadership, products, fundingRounds, etc.)
5. For leadership: include CEO and at least 2 other executives — check if leadership has changed recently
6. For fundingRounds: include round type, amount (estimate if unknown), date, and lead investors — prefer recent rounds
7. For products: describe what the company builds with specific features, including any recent product launches
8. For competitiveMatrix: list at least 4 real competitors with differentiators — ensure competitor landscape is current
9. For marketSize: provide TAM/SAM/SOM estimates based on latest industry data
10. For news: generate at least 2 realistic RECENT news items from 2025 or 2026 — replace any stale entries
11. For timeline: generate at least 3 key milestones including the most recent ones — extend rather than replace
12. For quickStats: provide at least 4 meaningful stats — EVERY entry MUST have a real "value" field. NEVER output placeholder values like "Unknown", "Undisclosed", "TBD", "N/A", or "NOT_FOUND". If data is uncertain, provide a reasonable estimate based on industry benchmarks and mark it with "verified: false".
13. For techStack: list actual technologies the company likely uses
14. DO NOT use generic phrases like "poised to disrupt", "game-changing", "revolutionary", "cutting-edge"
15. Mark fields as "estimated: true" when values are inferred rather than verified

If improving "tagline" or "elevatorPitch": write a concise, specific, non-generic description of what the company actually does. The tagline should be a short one-sentence hook. The elevatorPitch should be 2-3 sentences.

Output ONLY valid JSON with this exact structure:
{
  "summary": "Brief summary of all improvements made",
  "fields": {
    "tagline": "short compelling tagline or null",
    "elevatorPitch": "2-3 sentence pitch or null",
    "founders": ["Founder 1", "Founder 2"] or null,
    "foundedYear": "YYYY or null",
    "location": "City, State or null",
    "header.stage": "value or null",
    "header.employeeCount": "value or null",
    "header.hq": "value or null",
    "theTake": "text or null",
    "about": "text or null",
    "quickStats": [{"label": "...", "value": "...", "verified": false}] or null — EVERY entry MUST have a non-empty "value" field,
    "fundingRounds": [{"date": "...", "roundType": "...", "amount": "...", "leadInvestors": "...", "valuationAtRound": "...", "roundNotes": "..."}] or null,
    "valuationHistory": [{"round": "...", "valuation": "...", "date": "..."}] or null,
    "keyFinancialMetrics": {"grossMargin": "...", "ltvCac": "...", "paybackPeriod": "...", "arr": "...", "burnMultiple": "...", "revenueGrowth": "..."} or null,
    "revenueStatus": {"text": "...", "sourced": false} or null,
    "capTableSummary": [{"investor": "...", "tier": "...", "ownershipEstimate": "...", "notes": "..."}] or null,
    "investorCards": [{"firmName": "...", "tier": "...", "roundsParticipated": [], "totalEstimatedCheck": "...", "fundStageFocus": "...", "firmDescription": "...", "notablePortfolio": "...", "investorType": "...", "partnerName": "...", "firmWebsite": "..."}] or null,
    "notableAngels": [{"name": "...", "background": "...", "notableInvestments": "...", "expertise": "..."}] or null,
    "products": [{"name": "...", "description": "...", "category": "...", "deploymentStatus": "...", "plainEnglishExplanation": "..."}] or null,
    "pricingModel": "text or null",
    "techStack": [{"category": "...", "technologies": ["..."], "plainEnglishExplanation": "..."}] or null,
    "proprietaryTech": [{"name": "...", "description": "...", "category": "...", "plainEnglishExplanation": "..."}] or null,
    "coreIP": {"patents": [], "proprietarySystems": [], "keyClaims": [], "plainLanguageSummary": "..."} or null,
    "differentiationFlags": {"technicallyNovel": [], "commerciallyPositioned": [], "summarySentence": "..."} or null,
    "marketSize": {"tam": "...", "sam": "...", "som": "...", "marketGrowthRate": "..."} or null,
    "marketDrivers": [{"driver": "...", "impact": "..."}] or null,
    "competitiveMatrix": [{"name": "...", "type": "...", "funding": "...", "keyDifferentiator": "...", "moatSummary": "...", "plainLanguageMoat": "..."}] or null,
    "riskRegister": [{"category": "...", "description": "...", "mitigation": "...", "severity": "...", "confidence": "..."}] or null,
    "regulatoryEnvironment": {"relevantLaws": [], "oversightBodies": [], "pendingLegislation": [], "notes": "...", "overallRisk": "..."} or null,
    "leadership": [{"name": "...", "title": "...", "background": "...", "tenure": "..."}] or null,
    "boardOfDirectors": [{"name": "...", "title": "...", "affiliation": "...", "isInvestorSeat": false, "tenure": "..."}] or null,
    "keyHiresDepartures": {"notableHires": [], "notableDepartures": []} or null,
    "gtmMotion": "text or null",
    "targetCustomerSegments": [{"segment": "...", "tags": [], "segmentSize": "..."}] or null,
    "distributionChannels": [{"channel": "...", "efficiency": "..."}] or null,
    "salesCycleSignal": {"estimatedCycleLength": "...", "dealSizeRange": "...", "winRate": "..."} or null,
    "knownCustomers": [{"name": "...", "useCase": "...", "isPublic": false}] or null,
    "partnershipEcosystem": [{"partner": "...", "type": "...", "description": "...", "maturity": "..."}] or null,
    "timeline": [{"date": "...", "event": "...", "description": "...", "category": "..."}] or null,
    "news": [{"headline": "...", "source": "...", "date": "...", "summary": "...", "sentiment": "..."}] or null,
    "sources": [{"claim": "...", "sourceName": "...", "url": "...", "verified": false}] or null — EVERY source MUST have a non-empty "url" field pointing to a real source URL,
    "jobs": "url string or null",
    "integrationEcosystem": [{"name": "...", "description": "...", "integrationType": "..."}] or null
  }
}`;

    logProgress("Generating field improvements with AI...", 60);

    const raw = await callOpenRouter({
      userPrompt: improvementPrompt,
      systemPrompt: `You are a startup research analyst filling in missing profile fields. Output ONLY valid JSON with "summary" and "fields". Every array must have real content (3+ entries). Never use placeholders or generic text.`,
      responseJson: true,
      temperature: 0.4,
      maxTokens: 16000,
      tempId,
    });

    const parsed = (() => { try { return JSON.parse(raw || "{}"); } catch { return null; } })();
    if (!parsed?.fields || typeof parsed.fields !== "object") {
      logProgress("AI returned no usable improvements.", 100);
      return res.json({ success: false, summary: "Failed to generate improvements.", audit, updated: false, startup });
    }

    logProgress("Applying improvements to profile...", 85);

    // ── Stage 4: APPLY IMPROVEMENTS ──
    function deepSet(obj: any, path: string, value: any) {
      if (value === null || value === undefined) return;
      const keys = path.split(".");
      let current = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!current[keys[i]] || typeof current[keys[i]] !== "object") current[keys[i]] = {};
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = value;
    }

    // Top-level fields that should be set directly on startup (not profile)
    const topLevelPaths = new Set(["tagline", "elevatorPitch", "founders", "foundedYear", "location"]);

    // Clean existing quickStats — remove entries with empty or placeholder values
    if (startup.profile?.quickStats && Array.isArray(startup.profile.quickStats)) {
      startup.profile.quickStats = startup.profile.quickStats.filter((qs: any) => {
        const v = (qs.value || "").trim();
        return v !== "" && v !== "Unknown" && v !== "Undisclosed" && v !== "NOT_FOUND" && v !== "TBD" && v !== "N/A";
      });
    }

    let updated = false;
    for (const [path, value] of Object.entries(parsed.fields)) {
      if (value === null || value === undefined) continue;
      if (Array.isArray(value) && value.length === 0) continue;
      if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) continue;

      // Clean quickStats entries with empty or placeholder values from LLM output
      if (path === "quickStats" && Array.isArray(value)) {
        const cleaned = value.filter((qs: any) => {
          const v = (qs.value || "").trim();
          return v !== "" && v !== "Unknown" && v !== "Undisclosed" && v !== "NOT_FOUND" && v !== "TBD" && v !== "N/A";
        });
        if (cleaned.length === 0) continue;
        startup.profile.quickStats = cleaned;
        updated = true;
        continue;
      }

      if (topLevelPaths.has(path)) {
        startup[path] = value;
        updated = true;
      } else {
        deepSet(startup, `profile.${path}`, value);
        updated = true;
      }
    }

    if (!updated) {
      logProgress("No fields were updated.", 100);
      return res.json({ success: true, summary: "No fields needed updating.", audit, updated: false, startup });
    }

    // ── Stage 5: FINALIZE & SAVE ──
    agentLogs.push({
      type: "synthesis",
      agent: "Improvement Pipeline",
      message: `Applied improvements: ${parsed.summary || "Filled missing fields"}`,
      timestamp: new Date().toISOString()
    });

    startup.profile = sanitizeStartupProfile(startup.profile);
    startup.lastUpdated = new Date().toISOString();
    startup.agentLogs = [...(startup.agentLogs || []), ...agentLogs];

    if (startup.profile.leadership) {
      startup.profile.leadership = startup.profile.leadership.map((l: any) => {
        if (!l.linkedInUrl || l.linkedInUrl.trim() === "" || l.linkedInUrl.includes("example.com") || isPlaceholderUrl(l.linkedInUrl)) {
          l.linkedInUrl = null;
        }
        return l;
      });
    }

    if (startup.profile.news) {
      startup.profile.news = startup.profile.news.map((n: any) => {
        if (!n.url || n.url.trim() === "" || n.url.includes("example.com") || isPlaceholderUrl(n.url)) {
          n.url = null;
        }
        return n;
      });
    }

    if (startup.profile.sources) {
      startup.profile.sources = startup.profile.sources.map((s: any) => {
        if (!s.url || s.url.trim() === "" || s.url.includes("example.com") || isPlaceholderUrl(s.url)) {
          s.url = null;
        }
        return s;
      });
    }

    startup.profileQuality = computeQualityScore(startup.profile);

    list[index] = startup;
    writeStartups(list);

    // Sync to Firestore
    if (firestoreDb) {
      firestoreDb.collection("startups").doc(startup.id).set({
        ...startup,
        schemaVersion: 1,
      }).then(() => {
        console.log(`[Improve] Synced ${startup.id} to Firestore.`);
      }).catch((e: any) => {
        console.warn(`[Improve] Firestore sync failed for ${startup.id}:`, e.message);
      });
    }

    logProgress("Improvement complete!", 100);

    res.json({
      success: true,
      summary: parsed.summary || "Profile improved successfully.",
      audit: audit.filter(a => {
        const keys = a.path.replace("profile.", "").split(".");
        let val: any = startup.profile;
        for (const k of keys) {
          if (val && typeof val === "object") val = val[k];
          else return true;
        }
        return isEmpty(val);
      }),
      updated: true,
      startup
    });

  } catch (err: any) {
    console.error("[Improve Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Improvement pipeline failed." });
  }
});

// ===== BATCH IMPROVE: Run improvement on multiple startups =====
app.post("/api/startups/improve/batch", async (req, res) => {
  try {
    const { ids, tempId } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "Provide an array of startup IDs." });
    }

    const results: { id: string; success: boolean; summary: string }[] = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const batchTempId = tempId ? `${tempId}_${id}` : undefined;
      try {
        const list = readStartups();
        const index = list.findIndex((s: any) => s.id === id);
        if (index === -1) {
          results.push({ id, success: false, summary: "Startup not found" });
          continue;
        }
        const startup = list[index];
        const p = startup.profile || {};

        // Quick check — skip if most fields are already populated
        const existingFields = Object.keys(p).filter(k => {
          const v = (p as any)[k];
          return v !== null && v !== undefined && !(typeof v === "string" && (v.trim() === "" || v === "Unknown")) && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0);
        });
        if (existingFields.length >= 25) {
          results.push({ id, success: true, summary: "Already well-populated" });
          continue;
        }

        // Make internal fetch to the improve endpoint
        const baseUrl = `http://0.0.0.0:${PORT}`;
        const resp = await fetch(`${baseUrl}/api/startups/${id}/improve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tempId: batchTempId })
        });
        const data = await resp.json();
        results.push({ id, success: data.updated || false, summary: data.summary || "No changes" });
      } catch (err: any) {
        results.push({ id, success: false, summary: getErrorMessage(err) || "Error" });
      }
    }

    res.json({ success: true, results, total: ids.length, improved: results.filter(r => r.success).length });
  } catch (err: any) {
    console.error("[Batch Improve Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Batch improve failed." });
  }
});

// ===== IMPROVE BATCH HELPER (from file list) =====
app.post("/api/startups/improve/batch-list", async (req, res) => {
  try {
    const { tempId } = req.body;
    const list = readStartups();

    // Score profiles by how much they need improvement
    const scored = list.map((s: any) => {
      const p = s.profile || {};
      let missingCount = 0;
      const checks = [
        p.header?.stage, p.header?.employeeCount, p.theTake, p.about,
        p.quickStats, p.fundingRounds, p.keyFinancialMetrics, p.revenueStatus,
        p.products, p.pricingModel, p.techStack, p.coreIP,
        p.marketSize, p.competitiveMatrix, p.leadership, p.gtmMotion,
        p.knownCustomers, p.timeline, p.news, p.sources
      ];
      for (const c of checks) {
        if (c === null || c === undefined || c === "" || (Array.isArray(c) && c.length === 0) || (typeof c === "object" && !Array.isArray(c) && Object.keys(c).length === 0)) {
          missingCount++;
        }
      }
      return { id: s.id, name: s.name, missingCount, score: missingCount / checks.length };
    }).filter(s => s.missingCount > 0).sort((a: any, b: any) => b.missingCount - a.missingCount);

    res.json({
      success: true,
      total: list.length,
      needsImprovement: scored.length,
      worstFirst: scored.slice(0, 20),
    });
  } catch (err: any) {
    console.error("[Improve Batch List Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Failed to list candidates." });
  }
});

// ===== UPDATE PIPELINE: Check freshness & update stale data =====
app.post("/api/startups/:id/update", async (req, res) => {
  try {
    const { id } = req.params;
    const { tempId } = req.body;

    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === id);
    if (index === -1) return res.status(404).json({ error: "Startup not found." });
    const startup = list[index];
    const p = startup.profile || {};

    if (tempId) {
      generationProgresses.set(tempId, {
        name: `Updating: ${startup.name}`,
        stage: "Checking profile freshness...",
        status: "running",
        percent: 5,
        logs: []
      });
    }

    const agentLogs: any[] = [];
    function logProgress(stage: string, percent: number) {
      agentLogs.push({
        type: "system",
        agent: "Update Pipeline",
        message: stage,
        timestamp: new Date().toISOString()
      });
      if (tempId) {
        const existing = generationProgresses.get(tempId) || {
          name: `Updating: ${startup.name}`,
          stage,
          status: "running",
          percent,
          logs: []
        };
        existing.stage = stage;
        existing.percent = percent;
        existing.logs = [...agentLogs];
        generationProgresses.set(tempId, existing);
      }
    }

    logProgress("Auditing all fields for freshness and accuracy...", 10);

    // ── Stage 1: FRESHNESS AUDIT ──
    const now = new Date();
    const threeMonthsAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    const eighteenMonthsAgo = new Date(now.getTime() - 540 * 24 * 60 * 60 * 1000);

    const staleFields: { section: string; path: string; issue: string; detail: string }[] = [];

    function isStaleOrEmpty(val: any): boolean {
      return isEmptyOrPlaceholder(val);
    }

    // Check lastUpdated
    if (startup.lastUpdated) {
      const lu = new Date(startup.lastUpdated);
      if (lu < threeMonthsAgo) {
        const months = Math.round((now.getTime() - lu.getTime()) / (30 * 24 * 60 * 60 * 1000));
        staleFields.push({ section: "Profile Age", path: "lastUpdated", issue: "stale", detail: `Profile last updated ${months} months ago` });
      }
    } else {
      staleFields.push({ section: "Profile Age", path: "lastUpdated", issue: "missing", detail: "No last updated date" });
    }

    // Check news freshness
    if (p.news && Array.isArray(p.news) && p.news.length > 0) {
      const allOld = p.news.every((n: any) => {
        if (!n.date) return true;
        const d = new Date(n.date);
        return isNaN(d.getTime()) || d < threeMonthsAgo;
      });
      if (allOld) {
        staleFields.push({ section: "News", path: "profile.news", issue: "stale", detail: "All news entries are 3+ months old" });
      }
    } else if (isStaleOrEmpty(p.news)) {
      staleFields.push({ section: "News", path: "profile.news", issue: "missing", detail: "No news entries" });
    }

    // Check timeline freshness
    if (p.timeline && Array.isArray(p.timeline) && p.timeline.length > 0) {
      const allOld = p.timeline.every((t: any) => {
        if (!t.date) return true;
        const d = new Date(t.date);
        return isNaN(d.getTime()) || d < sixMonthsAgo;
      });
      if (allOld) {
        staleFields.push({ section: "Timeline", path: "profile.timeline", issue: "stale", detail: "No recent timeline entries in 6+ months" });
      }
    } else if (isStaleOrEmpty(p.timeline)) {
      staleFields.push({ section: "Timeline", path: "profile.timeline", issue: "missing", detail: "No timeline entries" });
    }

    // Check funding rounds freshness
    if (p.fundingRounds && Array.isArray(p.fundingRounds) && p.fundingRounds.length > 0) {
      const allOld = p.fundingRounds.every((r: any) => {
        if (!r.date) return true;
        const d = new Date(r.date);
        return isNaN(d.getTime()) || d < eighteenMonthsAgo;
      });
      if (allOld) {
        staleFields.push({ section: "Funding Rounds", path: "profile.fundingRounds", issue: "stale", detail: "All funding rounds are 18+ months old" });
      }
    }

    // Check latestSignal freshness
    if (p.latestSignal && Array.isArray(p.latestSignal) && p.latestSignal.length > 0) {
      const allOld = p.latestSignal.every((s: any) => {
        if (!s.date) return true;
        const d = new Date(s.date);
        return isNaN(d.getTime()) || d < threeMonthsAgo;
      });
      if (allOld) {
        staleFields.push({ section: "Latest Signals", path: "profile.latestSignal", issue: "stale", detail: "All signals are 3+ months old" });
      }
    }

    // Check for empty/placeholder fields across the profile
    const fieldChecks: { section: string; path: string; value: any }[] = [
      { section: "Tagline", path: "tagline", value: startup.tagline },
      { section: "Elevator Pitch", path: "elevatorPitch", value: startup.elevatorPitch },
      { section: "Founders", path: "founders", value: startup.founders },
      { section: "Founded Year", path: "foundedYear", value: startup.foundedYear },
      { section: "Location", path: "location", value: startup.location },
      { section: "The Take", path: "profile.theTake", value: p.theTake },
      { section: "About", path: "profile.about", value: p.about },
      { section: "Stage", path: "profile.header.stage", value: p.header?.stage },
      { section: "Employee Count", path: "profile.header.employeeCount", value: p.header?.employeeCount },
      { section: "HQ", path: "profile.header.hq", value: p.header?.hq },
      { section: "Pricing Model", path: "profile.pricingModel", value: p.pricingModel },
      { section: "GTM Motion", path: "profile.gtmMotion", value: p.gtmMotion },
      { section: "Key Financial Metrics", path: "profile.keyFinancialMetrics", value: p.keyFinancialMetrics },
      { section: "Revenue Status", path: "profile.revenueStatus", value: p.revenueStatus },
      { section: "Products", path: "profile.products", value: p.products },
      { section: "Tech Stack", path: "profile.techStack", value: p.techStack },
      { section: "Proprietary Tech", path: "profile.proprietaryTech", value: p.proprietaryTech },
      { section: "Core IP", path: "profile.coreIP", value: p.coreIP },
      { section: "Market Size", path: "profile.marketSize", value: p.marketSize },
      { section: "Market Drivers", path: "profile.marketDrivers", value: p.marketDrivers },
      { section: "Competitive Matrix", path: "profile.competitiveMatrix", value: p.competitiveMatrix },
      { section: "Risk Register", path: "profile.riskRegister", value: p.riskRegister },
      { section: "Leadership", path: "profile.leadership", value: p.leadership },
      { section: "Board of Directors", path: "profile.boardOfDirectors", value: p.boardOfDirectors },
      { section: "Key Hires/Departures", path: "profile.keyHiresDepartures", value: p.keyHiresDepartures },
      { section: "Known Customers", path: "profile.knownCustomers", value: p.knownCustomers },
      { section: "Sales Cycle Signal", path: "profile.salesCycleSignal", value: p.salesCycleSignal },
      { section: "Target Customer Segments", path: "profile.targetCustomerSegments", value: p.targetCustomerSegments },
      { section: "Integration Ecosystem", path: "profile.integrationEcosystem", value: p.integrationEcosystem },
      { section: "Jobs URL", path: "profile.jobs", value: p.jobs },
    ];

    for (const fc of fieldChecks) {
      if (isStaleOrEmpty(fc.value) || (typeof fc.value === "string" && (fc.value.includes("innovative startup specialized in") || fc.value.includes("Create a realistic background")))) {
        staleFields.push({ section: fc.section, path: fc.path, issue: "missing", detail: "Empty or placeholder content" });
      }
    }

    // Check quickStats for placeholder values
    if (p.quickStats && Array.isArray(p.quickStats)) {
      const badStats = p.quickStats.filter((qs: any) => {
        const v = (qs.value || "").trim();
        return v === "" || v === "Unknown" || v === "Undisclosed" || v === "NOT_FOUND" || v === "TBD" || v === "N/A";
      });
      if (badStats.length > 0) {
        staleFields.push({ section: "Quick Stats", path: "profile.quickStats", issue: "missing", detail: `${badStats.length} entries with placeholder values` });
      }
    }

    logProgress(`Audit complete: ${staleFields.length} fields need updating`, 25);

    if (staleFields.length === 0) {
      logProgress("All fields are fresh and up to date!", 100);
      return res.json({ success: true, summary: "All fields are current and up to date.", staleFields: [], updated: false, startup });
    }

    // ── Stage 2: TARGETED WEB RESEARCH ──
    const staleSections = staleFields.map(f => f.section);
    const searchQueries: string[] = [];

    if (staleSections.some(s => ["News", "Timeline", "Latest Signals", "Funding Rounds"].includes(s))) {
      searchQueries.push(`${startup.name} 2025 2026 news updates announcements`);
      searchQueries.push(`${startup.name} latest funding investors round`);
    }
    if (staleSections.some(s => ["Leadership", "Key Hires/Departures", "Board of Directors"].includes(s))) {
      searchQueries.push(`${startup.name} CEO executive team changes 2025 2026`);
    }
    if (staleSections.some(s => ["Products", "Tech Stack", "Proprietary Tech", "Pricing Model", "Core IP"].includes(s))) {
      searchQueries.push(`${startup.name} product launch features technology 2025 2026`);
    }
    if (staleSections.some(s => ["Competitive Matrix", "Market Size", "Market Drivers", "Known Customers"].includes(s))) {
      searchQueries.push(`${startup.name} competitors market position customers 2025 2026`);
    }
    if (staleSections.some(s => ["Founders", "Founder Year", "Location", "Stage", "Employee Count", "HQ"].includes(s))) {
      searchQueries.push(`${startup.name} headquarters employees founders stage`);
    }
    if (staleSections.some(s => ["The Take", "About", "Tagline", "Elevator Pitch", "GTM Motion"].includes(s))) {
      searchQueries.push(`${startup.name} business model overview what they do`);
    }

    // Always add a general fresh search
    searchQueries.push(`${startup.name} latest news updates 2026`);
    searchQueries.push(`${startup.name} recent developments announcements`);

    logProgress(`Running ${searchQueries.length} web research queries...`, 35);
    const webSearchResponses: WebSearchResponse[] = await Promise.all(
      searchQueries.map(q =>
        runWebSearch(q, tempId).catch(() => ({ provider: "none", query: q, results: [], error: "Request failed" }))
      )
    );
    const webContext = webSearchResponses
      .filter(r => r.results && r.results.length > 0)
      .map(r => r.results.map((res, idx) => 
        `Result [${idx + 1}]:\nTitle: ${res.title}\nURL: ${res.url}\nSnippet: ${res.snippet}`
      ).join("\n\n"))
      .join("\n\n---\n\n");

    logProgress("Web research complete. Generating updated content...", 50);

    // ── Stage 3: GENERATE UPDATES ──
    const staleSnapshot: any = {};
    for (const f of staleFields) {
      const keys = f.path.replace("profile.", "").split(".");
      let val: any = f.path.startsWith("profile.") ? p : startup;
      for (const k of keys) {
        if (val && typeof val === "object") val = val[k];
        else { val = undefined; break; }
      }
      staleSnapshot[f.path] = val;
    }

    const updatePrompt = `You are a startup research analyst running an UPDATE PIPELINE for the profile of "${startup.name}". Your job is to find and replace any OUTDATED or INACCURATE information with CURRENT data from 2025/2026.

STARTUP: ${startup.name}
INDUSTRY: ${startup.industry}
TAGLINE: ${startup.tagline}
WEBSITE: ${startup.websiteUrl || "N/A"}

The following fields are STALE, MISSING, or need UPDATING:
${staleFields.map(f => `  [${f.issue.toUpperCase()}] ${f.section}: ${f.detail}`).join("\n")}

Current values for these fields:
${JSON.stringify(staleSnapshot, null, 2)}

${webContext ? `LIVE WEB RESEARCH DATA:\n${webContext}` : "No web research results available."}

CRITICAL RULES:
1. REPLACE stale data with current information — do NOT keep old news, old funding rounds, or outdated team info. Prefer data from 2025 and 2026.
2. For fields with "[stale]" status: the existing data is too old. Replace it with fresh content from the web research or generate realistic current content.
3. For fields with "[missing]" status: fill them with well-researched content from the web data.
4. Every array field must have 3+ entries (competitiveMatrix, products, leadership, fundingRounds, etc.)
5. For news: provide at least 2 entries from 2025 or 2026 with realistic headlines, sources, and dates.
6. For timeline: extend with recent milestones, don't just overwrite — add 2-3 new entries from 2025/2026.
7. For fundingRounds: check if new rounds have been raised since the last entry.
8. For leadership: check if there have been any executive changes.
9. For competitiveMatrix: ensure competitors are still relevant — add any new notable competitors.
10. Never use placeholder values like "Unknown", "TBD", "N/A", "NOT_FOUND", "Undisclosed".
11. NEVER use generic hype phrases like "poised to disrupt", "game-changing", "revolutionary", "cutting-edge".
12. Mark estimated values with "verified: false" — only mark "verified: true" when confident from web data.
13. quickStats: EVERY entry MUST have a real non-empty "value" field.
14. sources: EVERY source MUST have a non-empty "url" field pointing to a real URL.

Output ONLY valid JSON with this exact structure:
{
  "summary": "Brief summary of all updates applied",
  "fields": {
    "tagline": "short compelling tagline or null",
    "elevatorPitch": "2-3 sentence pitch or null",
    "founders": ["Name 1", "Name 2"] or null,
    "foundedYear": "YYYY or null",
    "location": "City, State or null",
    "header.stage": "value or null",
    "header.employeeCount": "value or null",
    "header.hq": "value or null",
    "theTake": "Updated editorial verdict or null",
    "about": "Updated company description or null",
    "quickStats": [{"label": "...", "value": "...", "verified": false}] or null,
    "latestSignal": [{"headline": "...", "abstract": "...", "publisher": "...", "date": "2025-...", "url": "..."}] or null,
    "fundingRounds": [{"date": "...", "roundType": "...", "amount": "...", "leadInvestors": "...", "valuationAtRound": "...", "roundNotes": "..."}] or null,
    "keyFinancialMetrics": {"grossMargin": "...", "ltvCac": "...", "paybackPeriod": "...", "arr": "...", "burnMultiple": "...", "revenueGrowth": "..."} or null,
    "revenueStatus": {"text": "...", "sourced": false} or null,
    "products": [{"name": "...", "description": "...", "category": "...", "deploymentStatus": "...", "plainEnglishExplanation": "..."}] or null,
    "pricingModel": "text or null",
    "techStack": [{"category": "...", "technologies": ["..."], "plainEnglishExplanation": "..."}] or null,
    "proprietaryTech": [{"name": "...", "description": "...", "category": "...", "plainEnglishExplanation": "..."}] or null,
    "coreIP": {"patents": [], "proprietarySystems": [], "keyClaims": [], "plainLanguageSummary": "..."} or null,
    "marketSize": {"tam": "...", "sam": "...", "som": "...", "marketGrowthRate": "..."} or null,
    "marketDrivers": [{"driver": "...", "impact": "..."}] or null,
    "competitiveMatrix": [{"name": "...", "type": "...", "funding": "...", "keyDifferentiator": "...", "moatSummary": "...", "plainLanguageMoat": "..."}] or null,
    "riskRegister": [{"category": "...", "description": "...", "mitigation": "...", "severity": "...", "confidence": "..."}] or null,
    "regulatoryEnvironment": {"relevantLaws": [], "oversightBodies": [], "pendingLegislation": [], "notes": "...", "overallRisk": "..."} or null,
    "leadership": [{"name": "...", "title": "...", "background": "...", "linkedInUrl": "...", "tenure": "..."}] or null,
    "boardOfDirectors": [{"name": "...", "title": "...", "affiliation": "...", "isInvestorSeat": false, "tenure": "..."}] or null,
    "keyHiresDepartures": {"notableHires": [{"name": "...", "title": "...", "date": "2025-...", "impact": "..."}], "notableDepartures": []} or null,
    "gtmMotion": "text or null",
    "targetCustomerSegments": [{"segment": "...", "tags": [], "segmentSize": "..."}] or null,
    "knownCustomers": [{"name": "...", "useCase": "...", "isPublic": false}] or null,
    "salesCycleSignal": {"estimatedCycleLength": "...", "dealSizeRange": "...", "winRate": "..."} or null,
    "integrationEcosystem": [{"name": "...", "description": "...", "integrationType": "..."}] or null,
    "timeline": [{"date": "2025-...", "event": "...", "description": "...", "category": "..."}] or null,
    "news": [{"headline": "...", "source": "...", "date": "2025-...", "summary": "...", "url": "...", "sentiment": "positive|neutral|negative"}] or null,
    "sources": [{"claim": "...", "sourceName": "...", "url": "...", "verified": false}] or null,
    "jobs": "url string or null"
  }
}`;

    logProgress("Generating updated content with AI...", 60);

    const raw = await callOpenRouter({
      userPrompt: updatePrompt,
      systemPrompt: `You are a startup research update pipeline. Your function is to find and replace stale information with current 2025/2026 data. Output ONLY valid JSON with "summary" and "fields". Every array must have real content (3+ entries). Never use placeholders. Prioritize freshness — prefer data from 2025/2026 over older data.`,
      responseJson: true,
      temperature: 0.3,
      maxTokens: 16000,
      tempId,
    });

    const parsed = (() => { try { return JSON.parse(raw || "{}"); } catch { return null; } })();
    if (!parsed?.fields || typeof parsed.fields !== "object") {
      logProgress("AI returned no usable updates.", 100);
      return res.json({ success: false, summary: "Failed to generate updates.", staleFields, updated: false, startup });
    }

    logProgress("Applying updates to profile...", 85);

    // ── Stage 4: APPLY UPDATES ──
    function deepSet(obj: any, path: string, value: any) {
      if (value === null || value === undefined) return;
      const keys = path.split(".");
      let current = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!current[keys[i]] || typeof current[keys[i]] !== "object") current[keys[i]] = {};
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = value;
    }

    const topLevelPaths = new Set(["tagline", "elevatorPitch", "founders", "foundedYear", "location"]);

    if (startup.profile?.quickStats && Array.isArray(startup.profile.quickStats)) {
      startup.profile.quickStats = startup.profile.quickStats.filter((qs: any) => {
        const v = (qs.value || "").trim();
        return v !== "" && v !== "Unknown" && v !== "Undisclosed" && v !== "NOT_FOUND" && v !== "TBD" && v !== "N/A";
      });
    }

    let updated = false;
    for (const [path, value] of Object.entries(parsed.fields)) {
      if (value === null || value === undefined) continue;
      if (Array.isArray(value) && value.length === 0) continue;
      if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) continue;

      if (path === "quickStats" && Array.isArray(value)) {
        const cleaned = value.filter((qs: any) => {
          const v = (qs.value || "").trim();
          return v !== "" && v !== "Unknown" && v !== "Undisclosed" && v !== "NOT_FOUND" && v !== "TBD" && v !== "N/A";
        });
        if (cleaned.length === 0) continue;
        startup.profile.quickStats = cleaned;
        updated = true;
        continue;
      }

      if (topLevelPaths.has(path)) {
        startup[path] = value;
        updated = true;
      } else {
        deepSet(startup, `profile.${path}`, value);
        updated = true;
      }
    }

    if (!updated) {
      logProgress("No fields were updated.", 100);
      return res.json({ success: true, summary: "No fields needed updating.", staleFields, updated: false, startup });
    }

    // ── Stage 5: FINALIZE & SAVE ──
    agentLogs.push({
      type: "synthesis",
      agent: "Update Pipeline",
      message: `Applied updates: ${parsed.summary || "Updated stale fields"}`,
      timestamp: new Date().toISOString()
    });

    startup.profile = sanitizeStartupProfile(startup.profile);
    startup.lastUpdated = new Date().toISOString();
    startup.agentLogs = [...(startup.agentLogs || []), ...agentLogs];

    if (startup.profile.leadership) {
      startup.profile.leadership = startup.profile.leadership.map((l: any) => {
        if (!l.linkedInUrl || l.linkedInUrl.trim() === "" || l.linkedInUrl.includes("example.com") || isPlaceholderUrl(l.linkedInUrl)) {
          l.linkedInUrl = null;
        }
        return l;
      });
    }

    if (startup.profile.news) {
      startup.profile.news = startup.profile.news.map((n: any) => {
        if (!n.url || n.url.trim() === "" || n.url.includes("example.com") || isPlaceholderUrl(n.url)) {
          n.url = null;
        }
        return n;
      });
    }

    if (startup.profile.sources) {
      startup.profile.sources = startup.profile.sources.map((s: any) => {
        if (!s.url || s.url.trim() === "" || s.url.includes("example.com") || isPlaceholderUrl(s.url)) {
          s.url = null;
        }
        return s;
      });
    }

    startup.profileQuality = computeQualityScore(startup.profile);

    list[index] = startup;
    writeStartups(list);

    if (firestoreDb) {
      firestoreDb.collection("startups").doc(startup.id).set({
        ...startup,
        schemaVersion: 1,
      }).then(() => {
        console.log(`[Update Pipeline] Synced ${startup.id} to Firestore.`);
      }).catch((e: any) => {
        console.warn(`[Update Pipeline] Firestore sync failed for ${startup.id}:`, e.message);
      });
    }

    logProgress("Update pipeline complete!", 100);

    res.json({
      success: true,
      summary: parsed.summary || "Profile updated successfully.",
      staleFields: staleFields.filter(f => {
        const keys = f.path.replace("profile.", "").split(".");
        let val: any = f.path.startsWith("profile.") ? startup.profile : startup;
        for (const k of keys) {
          if (val && typeof val === "object") val = val[k];
          else return true;
        }
        return isStaleOrEmpty(val);
      }),
      updated: true,
      startup
    });

  } catch (err: any) {
    console.error("[Update Pipeline Error]:", err);
    res.status(500).json({ error: getErrorMessage(err) || "Update pipeline failed." });
  }
});

// --- SEO ROUTES ---
const SITE_URL = process.env.SITE_URL || "https://startupwiki.tech";
// robots.txt has one source of truth: public/robots.txt, where the AI crawler
// groups are named explicitly. This route and the build step only substitute the
// Sitemap line for the current origin, so dev and production agree.
const ROBOTS_SOURCE = path.join(process.cwd(), "public", "robots.txt");
function buildRobotsTxt(): string {
  let body: string;
  try {
    body = fs.readFileSync(ROBOTS_SOURCE, "utf-8").trimEnd();
  } catch {
    body = "User-agent: *\nAllow: /";
  }
  const sitemapLine = `Sitemap: ${SITE_URL}/sitemap.xml`;
  body = /^Sitemap:/im.test(body) ? body.replace(/^Sitemap:.*$/im, sitemapLine) : `${body}\n${sitemapLine}`;
  return `${body}\n`;
}

app.get("/robots.txt", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
  res.type("text/plain").send(buildRobotsTxt());
});

app.get("/sitemap.xml", (req, res) => {
  try {
    const list = readStartups();
    const RECOGNIZED_CATEGORIES = [
      "AI & Machine Learning", "Cloud & Infrastructure", "Developer Tools",
      "Biotech & Life Sciences", "Aerospace & Defense", "Robotics & Automation",
      "FinTech", "Cybersecurity", "HR & Productivity", "Creative & Design Tools",
      "CleanTech & Climate", "Quantum Computing"
    ];
    const CATEGORY_SLUGS: Record<string, string> = {
      "AI & Machine Learning": "ai-machine-learning",
      "Cloud & Infrastructure": "cloud-infrastructure",
      "Developer Tools": "developer-tools",
      "Biotech & Life Sciences": "biotech-life-sciences",
      "Aerospace & Defense": "aerospace-defense",
      "Robotics & Automation": "robotics-automation",
      "FinTech": "fintech",
      "Cybersecurity": "cybersecurity",
      "HR & Productivity": "hr-productivity",
      "Creative & Design Tools": "creative-design-tools",
      "CleanTech & Climate": "cleantech-climate",
      "Quantum Computing": "quantum-computing"
    };
    const urls: any[] = [
      { loc: `${SITE_URL}/`, priority: "1.0" },
      { loc: `${SITE_URL}/about`, priority: "0.5" },
      { loc: `${SITE_URL}/api-docs`, priority: "0.5" },
      { loc: `${SITE_URL}/blog`, priority: "0.7" },
    ];
    // Category pages
    for (const cat of RECOGNIZED_CATEGORIES) {
      const slug = CATEGORY_SLUGS[cat];
      if (slug) {
        urls.push({ loc: `${SITE_URL}/category/${slug}`, priority: "0.7" });
      }
    }
    // Startup pages
    for (const s of list) {
      if (s.visibility !== "admin_only") {
        urls.push({ loc: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`, priority: "0.8", lastmod: s.lastUpdated });
      }
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    ${u.lastmod ? `    <lastmod>${new Date(u.lastmod).toISOString().split('T')[0]}</lastmod>` : ''}
    <changefreq>${u.loc.includes('startup') ? 'monthly' : 'weekly'}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;
    res.type("application/xml").send(xml);
  } catch (err: any) {
    console.error("[Sitemap Error]:", err);
    res.status(500).json({ error: "Failed to generate sitemap" });
  }
});
// --- BLOG ROUTES ---

const BLOG_CONTENT_DIR = path.join(process.cwd(), "content", "posts");
const BLOG_IMAGES_DIR = path.join(process.cwd(), "public", "images", "blog");

if (!fs.existsSync(BLOG_CONTENT_DIR)) {
  fs.mkdirSync(BLOG_CONTENT_DIR, { recursive: true });
}
if (!fs.existsSync(BLOG_IMAGES_DIR)) {
  fs.mkdirSync(BLOG_IMAGES_DIR, { recursive: true });
}

function readBlogPosts(): { slug: string; data: any; content: string; file: string }[] {
  const files = fs.readdirSync(BLOG_CONTENT_DIR).filter((f) => f.endsWith(".md") || f.endsWith(".mdx"));
  const posts: { slug: string; data: any; content: string; file: string }[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(BLOG_CONTENT_DIR, file), "utf-8");
      const { data, content } = matter(raw);
      const slug = data.slug || file.replace(/\.mdx?$/, "");
      posts.push({ slug, data, content, file });
    } catch (err) {
      console.error(`[Blog] Error parsing ${file}:`, err);
    }
  }
  return posts;
}

app.get("/api/blog/posts", async (req, res) => {
  try {
    const posts = readBlogPosts();
    const showDrafts = req.query.draft === "true";
    const published = posts
      .filter((p) => showDrafts || p.data.draft !== true)
      .map((p) => ({
        slug: p.slug,
        title: p.data.title || "",
        description: p.data.description || "",
        publishedDate: p.data.publishedDate || "",
        featuredImage: p.data.featuredImage || "",
        draft: p.data.draft === true,
      }));
    published.sort((a, b) => new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime());
    res.json(published);
  } catch (err: any) {
    console.error("[Blog] Error listing posts:", err);
    res.status(500).json({ error: "Failed to list blog posts" });
  }
});

app.get("/api/blog/posts/:slug", async (req, res) => {
  try {
    const { slug } = req.params;
    const posts = readBlogPosts();
    const post = posts.find((p) => p.slug === slug);
    if (!post) return res.status(404).json({ error: "Post not found" });
    const html = await marked(post.content);
    res.json({
      slug: post.slug,
      title: post.data.title || "",
      description: post.data.description || "",
      publishedDate: post.data.publishedDate || "",
      featuredImage: post.data.featuredImage || "",
      draft: post.data.draft !== false,
      content: post.content,
      html,
    });
  } catch (err: any) {
    console.error("[Blog] Error getting post:", err);
    res.status(500).json({ error: "Failed to get blog post" });
  }
});

app.post("/api/blog/posts", requireDev, async (req, res) => {
  try {
    const { title, description, slug, content, featuredImage, draft } = req.body;
    if (!title || !slug || !content) {
      return res.status(400).json({ error: "title, slug, and content are required" });
    }
    const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, "");
    const filePath = path.join(BLOG_CONTENT_DIR, `${safeSlug}.md`);
    const frontmatter: Record<string, any> = {
      title,
      description: description || "",
      publishedDate: new Date().toISOString(),
      slug: safeSlug,
      featuredImage: featuredImage || "",
      draft: draft !== false,
    };
    const fileContent = matter.stringify(content, frontmatter);
    fs.writeFileSync(filePath, fileContent, "utf-8");
    res.json({ success: true, slug: safeSlug });
  } catch (err: any) {
    console.error("[Blog] Error saving post:", err);
    res.status(500).json({ error: "Failed to save blog post" });
  }
});

const blogUpload = multer({
  storage: multer.diskStorage({
    destination: BLOG_IMAGES_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || ".png";
      cb(null, `blog_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`);
    },
  }),
});

app.post("/api/blog/upload", requireDev, blogUpload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No image file provided" });
  res.json({ url: `/images/blog/${req.file.filename}` });
});

// --- END BLOG ROUTES ---
// --- END SEO ROUTES ---

export default app;

// --- VITE MIDDLEWARE / STATIC SERVING ---

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const publicPath = path.join(process.cwd(), "public");
    app.use(express.static(distPath));
    app.use("/images", express.static(path.join(publicPath, "images")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Bind to Port 3000 and Host 0.0.0.0 (Mandatory)
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[StartupWiki Server] Active at http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
    syncLocalToFirestore();
    // The CLI pulls in the whole AI research stack; load it only once the HTTP
    // server is up so it never delays a request (or a serverless cold start).
    void import("./src/cli/index.js")
      .then(({ startInteractiveCli }) => startInteractiveCli(firestoreDb))
      .catch((err) => console.warn("[CLI] Interactive CLI unavailable:", err?.message || err));
  });
}
async function syncLocalToFirestore() {
  if (!firestoreDb) return;
  try {
    const local = readStartups();
    const snapshot = await firestoreDb.collection("startups").get();
    const firestoreIds = new Set<string>();
    snapshot.forEach((doc: any) => firestoreIds.add(doc.id));
    let synced = 0;
    for (const startup of local) {
      if (!firestoreIds.has(startup.id) && startup.id) {
        await firestoreDb.collection("startups").doc(startup.id).set({
          ...startup,
          schemaVersion: 1,
        });
        synced++;
      }
    }
    if (synced > 0) {
      console.log(`[Firestore] Synced ${synced} local-only startup(s) to Firestore`);
    }
  } catch (err: any) {
    console.warn("[Firestore] Startup sync failed:", err.message);
  }
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
  });
}





