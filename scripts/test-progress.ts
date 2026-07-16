import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { runWritePipeline } from "../src/pipelines/write-pipeline";

async function main() {
  let firestoreDb: any = null;
  try {
    const admin = await import("firebase-admin");
    const SERVICE_ACCOUNT_PATH = path.join(process.cwd(), "firebase-service-account.json");
    if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
      const serviceAccount = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
      admin.initializeApp({ credential: admin.cert(serviceAccount) });
    } else {
      admin.initializeApp({ projectId: "startupwiki-bf552" });
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    firestoreDb = getFirestore();
    firestoreDb.settings({ ignoreUndefinedProperties: true });
  } catch (e: any) {
    console.warn("Firebase unavailable:", e.message + " — running without Firestore");
  }

  const startTime = Date.now();
  const entries: { stage: string; time: number }[] = [];
  let lastLog = Date.now();

  try {
    const result = await runWritePipeline(
      {
        name: "Cognito",
        industry: "Engineering, Product and Design",
        tagline: "Frictionless, modern identity verification.",
        location: "Palo Alto, CA, USA",
        context: "This is a YC startup",
        tempId: "test_cognito_" + Date.now(),
      },
      {
        firestoreDb,
        onProgress: (event) => {
          const now = Date.now();
          const elapsed = ((now - startTime) / 1000).toFixed(1);
          if (now - lastLog > 5000) {
            console.log(`  [${elapsed}s] ${event.stage} (${event.percent}%) — ${event.message || ""}`);
            lastLog = now;
          }
        },
      }
    );
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\nDone in ${totalTime}s | quality=${result.profileQuality?.toFixed(2)} | id=${result.startup.id}`);
  } catch (err: any) {
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\nFAILED after ${totalTime}s: ${err.message}`);
  }
}

main();
