import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serviceAccount = JSON.parse(
  readFileSync(join(__dirname, "..", "firebase-service-account.json"), "utf-8")
);

admin.initializeApp({ credential: admin.cert(serviceAccount) });
const db = getFirestore();

const dupIds = ["arcade-ai-1", "clerk-1", "vercel-1", "supabase-1", "modal-1", "replicate-1", "pinecone-1"];

async function dedup() {
  let ok = 0, fail = 0;
  for (const id of dupIds) {
    try {
      const doc = await db.collection("startups").doc(id).get();
      if (!doc.exists) {
        console.log(`[SKIP] ${id} — not in Firestore`);
        continue;
      }
      await db.collection("startups").doc(id).delete();
      console.log(`[DEL] ${id} (was ${doc.data().name})`);
      ok++;
    } catch (e) {
      console.error(`[FAIL] ${id}: ${e.message}`);
      fail++;
    }
  }
  console.log(`\nDone: ${ok} deleted, ${fail} failed`);
}

dedup().catch(console.error);
