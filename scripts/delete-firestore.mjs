import dotenv from "dotenv";
dotenv.config();
import admin from "firebase-admin";
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
admin.initializeApp({ credential: admin.cert(sa) });
await admin.firestore().collection("startups").doc("poka-labs").delete();
console.log("Deleted poka-labs from Firestore");
