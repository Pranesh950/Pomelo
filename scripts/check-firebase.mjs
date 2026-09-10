import { createRequire } from "module";
const require = createRequire(import.meta.url);
const crypto = require("crypto");
const sa = require("../firebase-service-account.json");
const projectId = sa.project_id;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const claim = {
  iss: sa.client_email, sub: sa.client_email, aud: "https://oauth2.googleapis.com/token",
  iat: now, exp: now + 3600,
  scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/firebase",
};
const jwt = `${b64({alg:"RS256",typ:"JWT"})}.${b64(claim)}.${crypto.createSign("RSA-SHA256").update(`${b64({alg:"RS256",typ:"JWT"})}.${b64(claim)}`).sign(sa.private_key,"base64url")}`;

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method:"POST",
  headers:{"Content-Type":"application/x-www-form-urlencoded"},
  body: new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt}),
});
const data = await tokenRes.json();
if (!data.access_token) { console.log("TOKEN FAILED:", JSON.stringify(data)); process.exit(1); }
const token = data.access_token;
console.log("Got access token\n");

// Check Firestore databases
let r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases`, {
  headers: {Authorization: `Bearer ${token}`}
});
let d = await r.text();
console.log(`List databases: ${r.status}`);
try { console.log(JSON.stringify(JSON.parse(d), null, 2).slice(0, 500)); } catch { console.log(d.slice(0, 500)); }

if (r.status === 200) {
  const dbs = JSON.parse(d).databases || [];
  console.log(`\nFound ${dbs.length} database(s)`);
  if (dbs.length > 0) {
    console.log("Firestore EXISTS! Seeding now...");
    // Seed all startups
    const startups = require("../startups.json");
    let count = 0;
    for (const s of startups) {
      if (!s.id || s.id === "_meta" || s._meta === true) continue;
      const docData = { fields: {} };
      for (const [k, v] of Object.entries(s)) {
        if (typeof v === "string") docData.fields[k] = { stringValue: v };
        else if (typeof v === "number") docData.fields[k] = { integerValue: v };
        else docData.fields[k] = { stringValue: JSON.stringify(v) };
      }
      docData.fields.schemaVersion = { integerValue: 1 };
      const wr = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/startups?documentId=${s.id}`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(docData),
        }
      );
      if (wr.ok) { console.log(`  OK ${s.name}`); count++; }
      else { const e = await wr.text(); console.log(`  FAIL ${s.name}: ${e.slice(0, 100)}`); }
    }
    console.log(`\nSeeded ${count} startups`);
  } else {
    console.log("No databases found. Need to create one.");
    // Try to create it
    r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `projects/${projectId}/databases/(default)`, locationId: "us-central1", type: "FIRESTORE_NATIVE" }),
    });
    d = await r.text();
    console.log(`\nCreate DB: ${r.status} ${d.slice(0, 300)}`);
  }
} else {
  console.log("Can't access Firestore API");
}
NODESCRIPT