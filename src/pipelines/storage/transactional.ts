import path from "path";
import fs from "fs";
import crypto from "crypto";
import { Startup } from "../../types";
import { EvidenceBundle } from "../shared/types";

const DATA_FILE = path.join(process.cwd(), "startups.json");
const AUDIT_LOG_FILE = path.join(process.cwd(), "pipeline-audit.jsonl");

export interface WriteOptions {
  firestoreDb?: any;
  firestoreCollection?: string;
  retries?: number;
}

export interface WriteResult {
  success: boolean;
  id: string;
  version: string;
  firestoreSync?: boolean;
  errors?: string[];
}

export function readStartups(): any[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const content = fs.readFileSync(DATA_FILE, "utf-8");
      if (!content || content.trim() === "") {
        console.warn("[Transactional] startups.json is empty — returning empty list");
        return [];
      }
      const list = JSON.parse(content);
      if (!Array.isArray(list)) {
        console.warn("[Transactional] startups.json root is not an array — resetting to empty list");
        return [];
      }
      return list;
    }
  } catch (error) {
    console.error("[Transactional] Error reading startups.json — returning empty list:", error);
  }
  return [];
}

function generateVersion(): string {
  return crypto.createHash("sha256")
    .update(`${Date.now()}-${Math.random()}`)
    .digest("hex")
    .slice(0, 12);
}

export function stripImageDataUrls(obj: any): any {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripImageDataUrls);
  const cleaned: any = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === "string" && val.startsWith("data:image")) {
      cleaned[key] = val;
    } else if (typeof val === "object" && val !== null) {
      cleaned[key] = stripImageDataUrls(val);
    } else {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

export function trimAgentLogs(startup: Startup): Startup {
  const updated = { ...startup };
  if (updated.agentLogs && Array.isArray(updated.agentLogs)) {
    updated.agentLogs = updated.agentLogs.slice(-50).map((log: any) => ({
      ...log,
      message: typeof log.message === "string" && log.message.length > 2000
        ? log.message.substring(0, 2000) + "... [truncated]"
        : log.message
    }));
  }
  return updated;
}

function writeAtomic(filepath: string, content: string): void {
  const tempFile = `${filepath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tempFile, content, "utf-8");
  try {
    fs.renameSync(tempFile, filepath);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
    throw err;
  }
}

function appendAuditLog(record: any): void {
  try {
    const line = JSON.stringify({ ...record, timestamp: new Date().toISOString() }) + "\n";
    fs.appendFileSync(AUDIT_LOG_FILE, line, "utf-8");
  } catch (err: any) {
    console.warn("[AuditLog] Failed to write audit record:", err.message);
  }
}

async function syncToFirestore(
  startup: Startup,
  firestoreDb: any,
  collection: string,
  retries: number
): Promise<boolean> {
  let lastError: any;
  for (let i = 0; i < retries; i++) {
    try {
      await firestoreDb.collection(collection).doc(startup.id).set({
        ...startup,
        schemaVersion: 1,
      });
      return true;
    } catch (err) {
      lastError = err;
      if (i < retries - 1) {
        await new Promise(r => setTimeout(r, Math.pow(2, i) * 500));
      }
    }
  }
  console.warn(`[Firestore] Sync failed after ${retries} retries:`, lastError?.message);
  return false;
}

export async function writeStartupAtomic(
  startup: Startup,
  evidence?: EvidenceBundle,
  options: WriteOptions = {}
): Promise<WriteResult> {
  const version = generateVersion();
  const errors: string[] = [];

  const cleanedStartup = trimAgentLogs(stripImageDataUrls(startup));

  try {
    const list = readStartups();
    const index = list.findIndex((s: any) => s.id === cleanedStartup.id);
    if (index === -1) {
      list.push(cleanedStartup);
    } else {
      list[index] = { ...list[index], ...cleanedStartup, id: cleanedStartup.id };
    }

    const serialized = JSON.stringify(list, (key, val) => {
      if (typeof val === "bigint") return Number(val);
      if (typeof val === "function") return undefined;
      return val;
    }, 2);
    writeAtomic(DATA_FILE, serialized);
  } catch (err: any) {
    const msg = err.message || String(err);
    errors.push(`Local write failed: ${msg}`);
    console.error("[Transactional] Failed to write startup:", msg, "id:", cleanedStartup.id, "name:", cleanedStartup.name);
    return { success: false, id: cleanedStartup.id, version, errors };
  }

  let firestoreSync = false;
  if (options.firestoreDb) {
    firestoreSync = await syncToFirestore(
      cleanedStartup,
      options.firestoreDb,
      options.firestoreCollection || "startups",
      options.retries || 3
    );
  }

  appendAuditLog({
    operation: "write",
    id: cleanedStartup.id,
    name: cleanedStartup.name,
    version,
    firestoreSync,
    evidenceClaimCount: evidence?.claims?.length || 0,
    verifiedClaims: evidence?.claims?.filter(c => c.status === "verified").length || 0,
  });

  return {
    success: true,
    id: cleanedStartup.id,
    version,
    firestoreSync,
    errors: errors.length ? errors : undefined,
  };
}

export async function writeStartupsBatchAtomic(
  startups: Startup[],
  evidences: Map<string, EvidenceBundle>,
  options: WriteOptions = {}
): Promise<WriteResult[]> {
  const results: WriteResult[] = [];
  const list = readStartups();

  for (const startup of startups) {
    const cleaned = trimAgentLogs(stripImageDataUrls(startup));
    const index = list.findIndex((s: any) => s.id === cleaned.id);
    if (index === -1) {
      list.push(cleaned);
    } else {
      list[index] = { ...list[index], ...cleaned, id: cleaned.id };
    }
  }

  try {
    writeAtomic(DATA_FILE, JSON.stringify(list, null, 2));
    for (const startup of startups) {
      const evidence = evidences.get(startup.id);
      appendAuditLog({
        operation: "batch-write",
        id: startup.id,
        name: startup.name,
        version: generateVersion(),
        evidenceClaimCount: evidence?.claims?.length || 0,
      });
    }
    return startups.map(s => ({ success: true, id: s.id, version: generateVersion() }));
  } catch (err: any) {
    return startups.map(s => ({ success: false, id: s.id, version: "", errors: [err.message] }));
  }
}

export function getAuditLog(limit: number = 100): any[] {
  try {
    if (!fs.existsSync(AUDIT_LOG_FILE)) return [];
    const content = fs.readFileSync(AUDIT_LOG_FILE, "utf-8");
    const lines = content.split("\n").filter(l => l.trim());
    return lines.slice(-limit).map(l => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
}