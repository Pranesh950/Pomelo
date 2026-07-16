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

const BATCH_SIZE = 2;        // two at a time now
const REPORT_EVERY = 10;     // startups per checkpoint
const TOTAL_BATCH_CHECKPOINT = 5; // 5 batches of 2 = 10 startups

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

// Companies to process — failed ones first, then the rest
const companies: CompanyEntry[] = [
  { name: "CircuitLab", tagline: "Online circuit simulator and electronic schematic editor.", industry: "B2B", location: "Redwood City, CA, USA", foundedYear: "2013" },
  { name: "Rainforest", tagline: "no-code end-to-end testing that integrates with any CI/CD pipeline", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2012" },
  { name: "Simantic", tagline: "Firmware simulation for AI agents", industry: "B2B", location: "Waterloo, ON, Canada", foundedYear: "2026" },
  { name: "HyperProbe", tagline: "Your coding agent writes code. Now let it fix prod too.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Prized", tagline: "Internal tools, built by the people who use them.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "InsForge", tagline: "The agent-native AWS", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Gigacatalyst", tagline: "Let software users build new features with our in-app AI agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Runtime", tagline: "Build and run internal agents, without managing the infrastructure", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "OpenProse", tagline: "An open-source operating system for reliable long-running agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "TesterArmy", tagline: "Test your app with AI, catch bugs before users do", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Armature", tagline: "Armature builds, monitors and optimizes products' Agent Experience.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Oddpool", tagline: "Institutional infrastructure for prediction markets", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Lamina Labs", tagline: "Near-real-time video infrastructure for LLMs", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Superlog", tagline: "Make software self-healing", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Atrisa", tagline: "AI Agents for Analog Circuit Design", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Zenbu", tagline: "The extensible IDE for coding agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Lightsprint", tagline: "Collaborative product development with cloud agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Replicas", tagline: "Run any coding agent harness in the cloud", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Stage", tagline: "Code review platform for humans and agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Martini", tagline: "AI Video Production for Professionals", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Aurorin CAD", tagline: "Claude code for Mechanical Engineers", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Canary", tagline: "The first AI QA engineer that understands your code", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Corelayer", tagline: "AI on-call engineer for data-heavy, regulated industries", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Glue", tagline: "The Interface Design Canvas for AI agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Superset", tagline: "Building the platform for software factories", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Reframe", tagline: "AI-native, hardware procurement marketplace", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Approxima", tagline: "Your software should build itself.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Visibl Semiconductors", tagline: "A faster, lower cost path to custom silicon", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Synthetic Sciences", tagline: "Foundation Models for Scientific Research", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Sparkles", tagline: "Make everyone on your team an engineer", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Ashr", tagline: "Automated Multi-Modal Testing for Agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Zatanna", tagline: "Turning all software into agent-first APIs", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "21st", tagline: "Infrastructure and UI building blocks for the agentic internet", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Sentrial", tagline: "Datadog for Agent Reliability", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "REV1", tagline: "Claude Code for Mechanical Engineers", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "shortkit", tagline: "Media infra for consumer apps", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Sonarly", tagline: "Makes software self-healing", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Valgo", tagline: "Insurance risk layer for physical AI", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Linzumi", tagline: "Team chat to command all your company's coding agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Coasts", tagline: "Localhost service isolation and orchestration for git worktrees", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Rivet", tagline: "Visual editor to design in production code", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Fastshot", tagline: "Lovable for mobile apps", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Antigen", tagline: "Continuous offensive security for the enterprise.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Lemma", tagline: "Production Monitoring for AI agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Perseus", tagline: "Applied Lab focused on Search in Latent Spaces.", industry: "B2B", location: "Bengaluru, KA, India", foundedYear: "2025" },
  { name: "Arcten", tagline: "Lab working on long-horizon autonomous research and coding agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Specific", tagline: "AWS for coding agents", industry: "B2B", location: "Stockholm, Stockholm County, Sweden", foundedYear: "2025" },
  { name: "Sourcebot", tagline: "Helping humans and AI agents understand massive codebases", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Sol", tagline: "Code and browse in the same place", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Compyle", tagline: "The coding agent that actually collaborates with you", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "hillclimb", tagline: "Training Data for Recursive Self-Improvement", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "AtlasGrid", tagline: "Accelerate Product Iteration", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Minro", tagline: "Identify churn risk and stay close to users at scale", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "dari.dev", tagline: "The Production Layer for AI Agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "The Context Company", tagline: "Monitor AI agents and understand user behavior", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Caddy", tagline: "Your Personal AI for everyday work. Lives in your texts.", industry: "B2B", location: "New York City, NY, USA", foundedYear: "2025" },
  { name: "Locus", tagline: "Payment infrastructure for AI agents", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Aspect", tagline: "Intelligent media storage for creative teams.", industry: "B2B", location: "New York City, NY, USA", foundedYear: "2025" },
  { name: "MOVEdot", tagline: "AI Agents for Hardware Engineering", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "F2", tagline: "The AI platform for private markets investors", industry: "B2B", location: "New York, NY, USA", foundedYear: "2025" },
  { name: "Semiotic", tagline: "Studio-Grade Design at Scale", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Interfere", tagline: "Production visibility for teams that ship fast", industry: "B2B", location: "New York, NY, USA", foundedYear: "2025" },
  { name: "stagewise", tagline: "The Open Source Agentic IDE", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Button Computer", tagline: "The tiny computer built for voice AI.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2026" },
  { name: "Hera", tagline: "AI Motion Designer", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "SigmanticAI", tagline: "The Cursor for Chip Design - Delivering Silicon-Ready Chip Designs…", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Idler", tagline: "Reinforcement learning environments.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
  { name: "Floot", tagline: "The easiest way for non-coders to build apps with AI.", industry: "B2B", location: "San Francisco, CA, USA", foundedYear: "2025" },
];

async function generateOne(entry: CompanyEntry, batchNum: number): Promise<boolean> {
  const label = `[B${batchNum}] ${entry.name}`;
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
        context: "this is a yc company use the yc page as a source",
        tempId: makeTempId(entry.name),
      },
      { firestoreDb }
    );
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const quality = result.profileQuality?.toFixed(2) ?? "?";
    console.log(`\r${label}  OK  (${elapsed}s)  qual=${quality}  id=${result.startup.id}`);
    return true;
  } catch (err: any) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`\r${label}  ERROR  (${elapsed}s)  ${err.message}`);
    return false;
  }
}

async function main() {
  await initFirebase();
  const startAll = Date.now();
  let totalOk = 0, totalFail = 0;
  let batchCounter = 0;

  const queue = [...companies];

  console.log(`\nQueue: ${queue.length} companies, ${BATCH_SIZE} at a time`);
  console.log(`Reporting every ${REPORT_EVERY} startups (${TOTAL_BATCH_CHECKPOINT} batches of ${BATCH_SIZE})\n`);

  while (queue.length > 0) {
    const batch = queue.splice(0, BATCH_SIZE);
    batchCounter++;

    console.log(`\n── Batch ${batchCounter} ── ${batch.map(c => c.name).join(", ")}`);

    const results = await Promise.all(
      batch.map((entry) => generateOne(entry, batchCounter))
    );
    const ok = results.filter(Boolean).length;
    const fail = results.filter(r => !r).length;
    totalOk += ok;
    totalFail += fail;

    if (batchCounter % TOTAL_BATCH_CHECKPOINT === 0) {
      const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
      console.log(`\n═══════ CHECKPOINT (${batchCounter} batches) ═══════`);
      console.log(`Past ${batchCounter * BATCH_SIZE} startups: ${totalOk} ok, ${totalFail} failed`);
      console.log(`Elapsed: ${elapsed}s  |  Queue remaining: ${queue.length}`);
      console.log(`═══════════════════════════════════════════\n`);
    }
  }

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\n═══════════════════════════════════════════`);
  console.log(`ALL DONE in ${elapsed}s`);
  console.log(`Total: ${totalOk} ok, ${totalFail} failed (${companies.length} attempted)`);
  console.log(`═══════════════════════════════════════════`);
}

main().catch(console.error);
