import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { runWritePipeline } from "../src/pipelines/write-pipeline";

interface CompanyEntry {
  name: string;
  tagline?: string;
  industry?: string;
  websiteUrl?: string;
  foundedYear?: string;
  location?: string;
  founders?: string[];
}

const PARALLEL = 5;
let firestoreDb: any = null;

async function initFirebase() {
  try {
    const admin = await import("firebase-admin");
    const SERVICE_ACCOUNT_PATH = path.join(process.cwd(), "firebase-service-account.json");
    if (admin.getApps().length === 0) {
      if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
        const serviceAccount = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
        admin.initializeApp({ credential: admin.cert(serviceAccount) });
      } else {
        admin.initializeApp({ projectId: "startupwiki-bf552" });
      }
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    firestoreDb = getFirestore();
    firestoreDb.settings({ ignoreUndefinedProperties: true });
    console.log("[Firebase] Firestore ready.");
  } catch (err: any) {
    console.warn("[Firebase] Could not initialize:", err.message);
    console.warn("[Firebase] Will save to startups.json only.");
  }
}

function makeTempId(prefix: string) {
  return `batch_${prefix.replace(/\s+/g, "-").toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
}

async function generateOne(entry: CompanyEntry, index: number, total: number): Promise<boolean> {
  const label = `[${index + 1}/${total}] ${entry.name}`;
  process.stdout.write(`\n${label}  generating...`);
  const start = Date.now();
  try {
    const result = await runWritePipeline(
      {
        name: entry.name,
        industry: entry.industry || "Technology",
        tagline: entry.tagline || "",
        websiteUrl: entry.websiteUrl || "",
        foundedYear: entry.foundedYear || "",
        location: entry.location || "",
        founders: entry.founders || [],
        context: "This is a YC startup",
        tempId: makeTempId(entry.name),
      },
      { firestoreDb }
    );
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const quality = result.profileQuality?.toFixed(2) ?? "?";
    console.log(`\r${label}  OK  (${elapsed}s)  quality=${quality}  id=${result.startup.id}`);
    return true;
  } catch (err: any) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`\r${label}  ERROR  (${elapsed}s)  ${err.message}`);
    return false;
  }
}

export async function runBatch(companies: CompanyEntry[], parallel: number = PARALLEL) {
  console.log(`\nInitializing Firebase...`);
  await initFirebase();

  console.log(`Starting batch: ${companies.length} companies, concurrency=${parallel}`);
  const total = companies.length;

  let ok = 0, fail = 0;
  const startAll = Date.now();

  const queue = [...companies];
  const workers = Array.from({ length: parallel }, async () => {
    while (queue.length > 0) {
      const entry = queue.shift()!;
      const idx = companies.indexOf(entry);
      if (await generateOne(entry, idx, total)) ok++; else fail++;
    }
  });

  await Promise.all(workers);

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\nDone in ${elapsed}s: ${ok} ok, ${fail} failed (${total} total)`);
  return { ok, fail, elapsed };
}
