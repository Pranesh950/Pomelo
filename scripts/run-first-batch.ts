import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { runWritePipeline } from "../src/pipelines/write-pipeline";

interface CompanyEntry {
  name: string;
  tagline: string;
  industry: string;
  location: string;
  foundedYear: string;
}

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

const companies: CompanyEntry[] = [
  { name: "Flock Safety", tagline: "The first public safety operating system that eliminates crime.", industry: "B2B", location: "Atlanta, GA, USA", foundedYear: "2017" },
  { name: "Cognito", tagline: "Frictionless, modern identity verification that starts with just a…", industry: "B2B", location: "Palo Alto, CA, USA", foundedYear: "2014" },
  { name: "GitPrime", tagline: "Visibility and analytics for software development leaders.", industry: "B2B", location: "Durango, CO, USA", foundedYear: "2016" },
  { name: "Scale AI", tagline: "Data-centric infrastructure to accelerate the development of AI", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2016" },
  { name: "Mio", tagline: "Mio powers seamless communication between workplace chat apps.", industry: "B2B", location: "Austin, TX, USA", foundedYear: "2016" },
];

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
        foundedYear: entry.foundedYear || "",
        location: entry.location || "",
        context: "this is a yc startup",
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

async function main() {
  await initFirebase();
  console.log(`Starting first batch: ${companies.length} companies, running all in parallel\n`);
  const total = companies.length;
  let ok = 0, fail = 0;
  const startAll = Date.now();

  const results = await Promise.all(
    companies.map((entry, i) => generateOne(entry, i, total))
  );
  ok = results.filter(Boolean).length;
  fail = results.filter(r => !r).length;

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\nDone in ${elapsed}s: ${ok} ok, ${fail} failed (${total} total)`);
}

main().catch(console.error);
