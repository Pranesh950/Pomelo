const admin = require("firebase-admin");
const { getFirestore } = require("firebase-admin/firestore");
const path = require("path");
const fs = require("fs");

const serviceAccount = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "firebase-service-account.json"), "utf-8")
);

admin.initializeApp({ credential: admin.cert(serviceAccount) });
const db = getFirestore();

const startups = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "startups.json"), "utf-8")
).filter((s) => !(s && (s._meta === true || s.id === "_meta")));

async function seed() {
  let count = 0;
  for (const startup of startups) {
    const id = startup.id;
    if (!id) {
      console.warn("Skipping entry without id:", startup.name);
      continue;
    }
    try {
      await db.collection("startups").doc(id).set({
        ...startup,
        schemaVersion: 1,
        createdBy: "seed-script",
        creatorEmail: "admin@startupwiki.com",
      });
      console.log(`[OK] ${startup.name} (${id})`);
      count++;
    } catch (e) {
      console.error(`[FAIL] ${startup.name} (${id}):`, e.message);
    }
  }
  console.log(`\nDone. Seeded ${count} startups to Firestore.`);
}

seed().catch(console.error);
