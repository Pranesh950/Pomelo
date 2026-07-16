import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { runWritePipeline } from "../src/pipelines/write-pipeline";

async function initFirestore() {
  try {
    const admin = await import("firebase-admin");
    const p = path.join(process.cwd(), "firebase-service-account.json");
    if (fs.existsSync(p)) {
      admin.initializeApp({ credential: admin.cert(JSON.parse(fs.readFileSync(p, "utf-8"))) });
    } else {
      admin.initializeApp({ projectId: "startupwiki-bf552" });
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    const db = getFirestore();
    db.settings({ ignoreUndefinedProperties: true });
    return db;
  } catch (e: any) {
    console.warn("Firestore unavailable:", e.message);
    return null;
  }
}

async function main() {
  const firestoreDb = await initFirestore();
  const start = Date.now();

  console.log(`\n  Starting pipeline for Scale AI...\n`);

  const result = await runWritePipeline(
    {
      name: "Scale AI",
      industry: "Data Labeling and AI Infrastructure",
      tagline: "The Data Platform for AI.",
      location: "San Francisco, CA, USA",
      context: "this is an y combinator company",
      tempId: "scale_" + Date.now(),
    },
    {
      firestoreDb,
      onProgress(ev) {
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(`  [${elapsed}s] ${ev.stage} (${ev.percent}%)${ev.message ? " — " + ev.message : ""}`);
      },
    }
  );

  const total = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n  Done in ${total}s | quality=${result.profileQuality?.toFixed(2)} | id=${result.startup.id}`);
}

main().catch((err) => {
  console.error("\n  FAILED:", err.message);
  process.exit(1);
});
