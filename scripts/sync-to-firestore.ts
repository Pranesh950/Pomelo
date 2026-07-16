import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import { readStartups } from "../src/pipelines/storage/transactional";

async function syncToFirestore() {
  let firestoreDb: any = null;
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
  } catch (err: any) {
    console.error("Firebase init failed:", err.message);
    process.exit(1);
  }

  const targets = ["flock-safety", "gitprime", "mio"];
  const all = readStartups();
  const toSync = all.filter((s: any) => targets.includes(s.id));

  console.log(`Syncing ${toSync.length} profiles to Firestore...`);
  for (const s of toSync) {
    try {
      await firestoreDb.collection("startups").doc(s.id).set({
        ...s,
        schemaVersion: 1,
        createdBy: "write-pipeline",
        creatorEmail: "pipeline@system",
      });
      console.log(`  ✅ ${s.id} (${s.name})`);
    } catch (err: any) {
      console.error(`  ❌ ${s.id}: ${err.message}`);
    }
  }
  console.log("Done.");
}

syncToFirestore().catch(console.error);
