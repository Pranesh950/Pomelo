/**
 * Syncs startups.json to Firestore.
 * 
 * Usage:
 *   node scripts/sync-json-to-firestore.mjs
 * 
 * Supports two authentication methods:
 *   1. FILE: firebase-service-account.json in project root
 *   2. ENV VAR: FIREBASE_SERVICE_ACCOUNT_JSON (base64-encoded or raw JSON string)
 * 
 * Designed to run as part of Vercel build/deploy pipeline.
 */

import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

// ── 1. Load service account credentials ──────────────────────────────────
function loadServiceAccount() {
  // Prefer file on disk (local dev)
  const filePath = join(ROOT, "firebase-service-account.json");
  if (existsSync(filePath)) {
    console.log("[Sync] Using firebase-service-account.json file.");
    return JSON.parse(readFileSync(filePath, "utf-8"));
  }

  // Fallback: env variable (Vercel / CI)
  const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (envJson) {
    // A parse that yields a string is JSON wrapped in extra quotes (or base64
    // of that) — unwrap it instead of treating the string as the credentials.
    const unwrap = (parsed) => (typeof parsed === "string" ? JSON.parse(parsed) : parsed);
    try {
      // Try raw JSON first
      const parsed = unwrap(JSON.parse(envJson));
      console.log("[Sync] Using FIREBASE_SERVICE_ACCOUNT_JSON env var (raw JSON).");
      return parsed;
    } catch {
      // Try base64-decoded
      try {
        const decoded = Buffer.from(envJson, "base64").toString("utf-8");
        const parsed = unwrap(JSON.parse(decoded));
        console.log("[Sync] Using FIREBASE_SERVICE_ACCOUNT_JSON env var (base64).");
        return parsed;
      } catch {
        throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is set but could not be parsed as JSON or base64 JSON.");
      }
    }
  }

  // Last resort: project ID only (works with default application credentials on GCP)
  const projectId = process.env.FIREBASE_PROJECT_ID || "startupwiki-bf552";
  console.log(`[Sync] No service account found. Using project ID: ${projectId}`);
  return { projectId };
}

async function main() {
  console.log("[Sync] Starting startups.json → Firestore sync...");

  // ── 2. Initialize Firebase Admin SDK ─────────────────────────────────
  let firestoreDb;
  try {
    const admin = await import("firebase-admin");
    const sa = loadServiceAccount();

    if (admin.apps.length === 0) {
      if (sa.private_key) {
        admin.initializeApp({ credential: admin.credential.cert(sa) });
      } else {
        admin.initializeApp({ projectId: sa.projectId });
      }
    }

    const { getFirestore } = await import("firebase-admin/firestore");
    firestoreDb = getFirestore();
    firestoreDb.settings({ ignoreUndefinedProperties: true });
    console.log("[Sync] Firebase Admin initialized.");
  } catch (err) {
    console.warn("[Sync] Firebase Admin init failed — skipping:", err.message);
    process.exit(0);
  }

  // ── 3. Read startups.json ────────────────────────────────────────────
  let startups;
  try {
    const raw = readFileSync(join(ROOT, "startups.json"), "utf-8");
    startups = JSON.parse(raw);
    if (!Array.isArray(startups)) {
      throw new Error("startups.json is not an array.");
    }
    // Skip the reserved _meta documentation record (see PROFILES.md)
    startups = startups.filter((s) => !(s && (s._meta === true || s.id === "_meta")));
    console.log(`[Sync] Loaded ${startups.length} startups from startups.json`);
  } catch (err) {
    console.error("[Sync] Failed to read startups.json:", err.message);
    process.exit(1);
  }

  // ── 4. Write all startups to Firestore ───────────────────────────────
  let synced = 0;
  let failed = 0;
  const batchSize = 50; // Firestore batch limit

  for (let i = 0; i < startups.length; i += batchSize) {
    const batch = startups.slice(i, i + batchSize);

    const results = await Promise.allSettled(
      batch.map(async (startup) => {
        const id = startup.id;
        if (!id) {
          console.warn(`[Sync] ⚠️ Skipping startup with missing id: ${startup.name || "unknown"}`);
          return;
        }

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
        console.error(`[Sync] ❌ Failed: ${result.reason?.message || "Unknown error"}`);
      }
    }
  }

  console.log(`[Sync] ✅ Complete: ${synced} synced, ${failed} failed, ${startups.length} total.`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[Sync] Fatal error:", err.message);
  process.exit(1);
});
