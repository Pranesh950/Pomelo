import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { runImprovePipeline } from "../src/pipelines/improve-pipeline";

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

  const startups = JSON.parse(fs.readFileSync(path.join(process.cwd(), "startups.json"), "utf-8"));
  const scale = startups.find((s: any) => s.id === "scale-ai");
  if (!scale) {
    console.error("Scale AI not found in startups.json");
    process.exit(1);
  }

  console.log(`\n  Starting improve pipeline for Scale AI (current quality: ${scale.profileQuality?.toFixed(2) || "?"})...\n`);

  const start = Date.now();
  const result = await runImprovePipeline(
    {
      startup: scale,
      tempId: "improve_scale_" + Date.now(),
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
  console.log(`\n  Done in ${total}s | quality=${result.profileQuality?.toFixed(2)} | updated=${result.updated}`);
  console.log(`  Summary: ${result.summary}`);
}

main().catch((err) => {
  console.error("\n  FAILED:", err.message);
  process.exit(1);
});
