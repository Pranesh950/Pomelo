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
  // Batch 2
  { name: "Chatfuel", tagline: "Platform to easily create chatbots to engage with audiences on…", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2016" },
  { name: "Deepgram", tagline: "Building foundational AI for speech transcription and understanding.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2016" },
  { name: "Font Awesome", tagline: "Icons and social logos for your website.", industry: "B2B", location: "Bentonville, AR, USA", foundedYear: "2015" },
  { name: "Zeplin", tagline: "Deliver on the Promise of Design", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2015" },
  { name: "SnapMagic", tagline: "AI-assisted electronics design", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2015" },
  // Batch 3
  { name: "Sails Co.", tagline: "Full-service web, mobile, & cloud studio providing professional…", industry: "B2B", location: "Austin, TX, USA", foundedYear: "2015" },
  { name: "ReadMe", tagline: "Beautiful, personalized, interactive developer hubs", industry: "B2B", location: "New York City, NY, USA", foundedYear: "2015" },
  { name: "Povio", tagline: "Engineering and Design that Fuels Startup Success", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2014" },
  { name: "CircuitLab", tagline: "Online circuit simulator and electronic schematic editor.", industry: "B2B", location: "Redwood City, CA, USA", foundedYear: "2013" },
  { name: "Rainforest", tagline: "no-code end-to-end testing that integrates with any CI/CD pipeline", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2012" },
  // Batch 4
  { name: "Simantic", tagline: "Firmware simulation for AI agents", industry: "B2B", location: "Waterloo, ON, Canada", foundedYear: "2026" },
  { name: "HyperProbe", tagline: "Your coding agent writes code. Now let it fix prod too.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Prized", tagline: "Internal tools, built by the people who use them.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "InsForge", tagline: "The agent-native AWS", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Gigacatalyst", tagline: "Let software users build new features with our in-app AI agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  // Batch 5
  { name: "Runtime", tagline: "Build and run internal agents, without managing the infrastructure", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "OpenProse", tagline: "An open-source operating system for reliable long-running agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "TesterArmy", tagline: "Test your app with AI, catch bugs before users do", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Armature", tagline: "Armature builds, monitors and optimizes products' Agent Experience.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Oddpool", tagline: "Institutional infrastructure for prediction markets", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  // Batch 6
  { name: "Lamina Labs", tagline: "Near-real-time video infrastructure for LLMs", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Superlog", tagline: "Make software self-healing", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Atrisa", tagline: "AI Agents for Analog Circuit Design", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Zenbu", tagline: "The extensible IDE for coding agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Lightsprint", tagline: "Collaborative product development with cloud agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
];

async function generateOne(entry: CompanyEntry, batchNum: number, idx: number): Promise<boolean> {
  const label = `[Batch ${batchNum}] ${entry.name}`;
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

  const BATCH_SIZE = 5;
  const totalBatches = Math.ceil(companies.length / BATCH_SIZE);
  let totalOk = 0, totalFail = 0;
  const startAll = Date.now();

  for (let b = 0; b < totalBatches; b++) {
    const batchNum = b + 2; // starting from batch 2
    const batch = companies.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
    console.log(`\n═══════ Batch ${batchNum} ═══════`);
    console.log(`Companies: ${batch.map(c => c.name).join(", ")}`);

    const results = await Promise.all(
      batch.map((entry) => generateOne(entry, batchNum, 0))
    );
    const ok = results.filter(Boolean).length;
    const fail = results.filter(r => !r).length;
    totalOk += ok;
    totalFail += fail;
    console.log(`\nBatch ${batchNum} done: ${ok} ok, ${fail} failed`);
  }

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\n═══════════════════════════════════`);
  console.log(`All done in ${elapsed}s: ${totalOk} ok, ${totalFail} failed (${companies.length} total)`);
}

main().catch(console.error);
