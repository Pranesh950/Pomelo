import { initializeApp } from "firebase/app";
import { getAuth, signInWithCustomToken } from "firebase/auth";
import { doc, setDoc, getFirestore } from "firebase/firestore";
import admin from "firebase-admin";
import { getAuth as getAdminAuth } from "firebase-admin/auth";

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const serviceAccount = require("../firebase-service-account.json");
const firebaseConfig = require("../firebase-applet-config.json");
const startups = require("../startups.json");

// 1. Mint a custom token using Admin SDK v14 API
const adminApp = admin.initializeApp({ credential: admin.cert(serviceAccount) });
const adminAuth = getAdminAuth(adminApp);
const customToken = await adminAuth.createCustomToken("seed-script-user");
console.log("Custom token minted");

// 2. Initialize client SDK and sign in with the custom token
const clientApp = initializeApp(firebaseConfig);
const clientAuth = getAuth(clientApp);
const userCred = await signInWithCustomToken(clientAuth, customToken);
console.log("Signed in as:", userCred.user.uid);

// 3. Write all startups to Firestore using client SDK (auto-creates DB on first write)
const db = getFirestore(clientApp);
let count = 0;
for (const startup of startups) {
  const id = startup.id;
  if (!id) continue;
  try {
    await setDoc(doc(db, "startups", id), {
      ...startup,
      schemaVersion: 1,
      createdBy: "seed-script",
      creatorEmail: "admin@startupwiki.com",
    });
    console.log(`[OK] ${startup.name} (${id})`);
    count++;
  } catch (e) {
    console.error(`[FAIL] ${startup.name}:`, e.message);
  }
}

console.log(`\nDone. Seeded ${count} startups to Firestore.`);
process.exit(0);
