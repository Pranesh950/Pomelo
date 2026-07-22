import readline from "readline";
import fs from "fs";
import path from "path";
import { runWritePipeline } from "../pipelines/write-pipeline";
import { llmClient } from "../pipelines/providers/llm-client";
import {
  readStartups,
  writeStartupAtomic,
} from "../pipelines/storage/transactional";
import { computeQualityScore } from "../pipelines/quality/scorer";
import { sanitizeStartupProfile } from "../pipelines/schema/sanitizer";
import type { Startup, StartupProfile } from "../types";

// ── ANSI Terminal Styles ──
const S = {
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  blue: (s: string) => `\x1b[34m${s}\x1b[0m`,
  gray: (s: string) => `\x1b[90m${s}\x1b[0m`,
  bright: (s: string) => `\x1b[97m${s}\x1b[0m`,
  sep: () => `\x1b[90m${"─".repeat(50)}\x1b[0m`,
  dbl: () => `\x1b[90m${"═".repeat(50)}\x1b[0m`,

  // Progress bar: ████░░░░ 40%
  bar: (cur: number, total: number, w: number = 20) => {
    const p = total > 0 ? Math.round((cur / total) * 100) : 0;
    const f = Math.min(Math.round((cur / total) * w), w);
    const e = w - f;
    return `\x1b[32m${"█".repeat(f)}\x1b[90m${"░".repeat(e)}\x1b[0m \x1b[1m${p}%\x1b[0m`;
  },

  // Formatted numbered list for queued companies
  table: (entries: CliCompanyEntry[]) => {
    if (entries.length === 0) return "  \x1b[90m(empty)\x1b[0m";
    const nw = String(entries.length).length;
    return entries
      .map((e, i) => {
        const n = String(i + 1).padStart(nw);
        const info = e.info ? ` \x1b[90m— ${e.info}\x1b[0m` : "";
        return `  \x1b[90m${n}.\x1b[0m \x1b[1m${e.name}\x1b[0m${info}`;
      })
      .join("\n");
  },

  // Diff display for profile fields
  diff: (field: string, before: any, after: any) => {
    const b = before === undefined || before === null ? "(empty)" : String(before).substring(0, 80);
    const a = after === undefined || after === null ? "(empty)" : String(after).substring(0, 80);
    return (
      `  ${S.cyan(field.padEnd(28))}` +
      ` ${S.red(b.padEnd(30))}` +
      ` ${S.green("→")}` +
      ` ${S.green(a)}`
    );
  },
};

interface CliCompanyEntry {
  name: string;
  info?: string;
}

function parseCompanyLine(line: string): CliCompanyEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const separatorIndex = trimmed.indexOf(" - ");
  if (separatorIndex === -1) {
    return { name: trimmed };
  }
  return {
    name: trimmed.slice(0, separatorIndex).trim(),
    info: trimmed.slice(separatorIndex + 3).trim(),
  };
}

async function runCliBatch(entries: CliCompanyEntry[], concurrency: number, firestoreDb?: any) {
  console.log(`\n${S.dbl()}`);
  console.log(
    `  ${S.bright("BATCH RUNNER")}  ${S.gray(
      `${entries.length} companies, concurrency=${concurrency}`
    )}`
  );
  console.log(`${S.dbl()}\n`);

  const queue = [...entries];
  let completed = 0;
  let failed = 0;
  const totalStart = Date.now();
  const total = entries.length;

  function printProgress() {
    const done = completed + failed;
    const elapsed = ((Date.now() - totalStart) / 1000).toFixed(1);
    process.stdout.write(
      `\r  ${S.bar(done, total)}  ${S.gray(`${done}/${total}`)}  ${S.gray(
        `${elapsed}s`
      )}  ${S.green(`✔${completed}`)}${
        failed > 0 ? " " + S.red(`✘${failed}`) : ""
      }  `
    );
  }

  printProgress();

  const workers = Array.from(
    { length: Math.min(concurrency, entries.length) },
    async () => {
      while (queue.length > 0) {
        const entry = queue.shift();
        if (!entry) continue;
        const idx = completed + failed + 1;
        process.stdout.write(
          `\r  ${S.bar(idx - 1, total)}  ${S.gray(
            `${idx}/${total}`
          )}  ${S.blue(entry.name.substring(0, 40))}...  `
        );
        const start = Date.now();
        try {
          const result = await runWritePipeline(
            {
              name: entry.name,
              industry: "Technology",
              tagline: entry.info || "",
              elevatorPitch: entry.info || "",
              context: entry.info || "",
              tempId: `cli_${entry.name
                .replace(/\s+/g, "-")
                .toLowerCase()}_${Date.now()}_${Math.random()
                .toString(36)
                .slice(2, 6)}`,
            },
            { firestoreDb }
          );
          const elapsed = ((Date.now() - start) / 1000).toFixed(1);
          const quality = result.profileQuality?.toFixed(2) ?? "?";
          completed++;
          printProgress();
          process.stdout.write(
            S.green(
              ` ${entry.name.substring(0, 30)} done (${elapsed}s, q=${quality})`
            )
          );
          console.log("");
        } catch (err: any) {
          const elapsed = ((Date.now() - start) / 1000).toFixed(1);
          failed++;
          printProgress();
          const errMsg = (err.message || err).substring(0, 120);
          process.stdout.write(
            S.red(` ${entry.name.substring(0, 30)} FAILED (${elapsed}s)`)
          );
          if (errMsg) {
            process.stdout.write(S.gray(` — ${errMsg}`));
          }
          console.log("");
        }
      }
    }
  );

  await Promise.all(workers);

  const totalElapsed = ((Date.now() - totalStart) / 1000).toFixed(1);
  console.log(`\n${S.dbl()}`);
  const status =
    failed === 0
      ? S.green(`✔ All ${completed} succeeded`)
      : S.yellow(`${completed} succeeded, ${S.red(`${failed} failed`)}`);
  console.log(`  ${status}  ${S.gray(`in ${totalElapsed}s`)}`);
  console.log(`${S.dbl()}`);
  console.log(`  ${S.cyan("write")} ${S.gray("— Run another batch")}\n`);
}

function printCliHelp() {
  const cmd = (c: string, desc: string) =>
    `  ${S.cyan(c.padEnd(7))} ${S.gray("—")} ${desc}`;
  console.log(
    `\n${S.bright(" Commands ")} ${S.gray("type a command and press Enter")}`
  );
  console.log(`${S.sep()}`);
  console.log(cmd("sync",  "Sync startups.json to Firestore"));
  console.log(cmd("write", "Start a batch of write pipelines"));
  console.log(cmd("fix",   "Fix a profile: fix <name> — <what's wrong>"));
  console.log(cmd("delete", "Delete a profile: delete <name>"));
  console.log(cmd("list", "Show queued companies"));
  console.log(cmd("clear", "Clear the queue"));
  console.log(cmd("help", "Show this help"));
  console.log(cmd("exit", "Close the CLI (server keeps running)"));
  console.log(`${S.sep()}\n`);
}

const DATA_FILE = path.join(process.cwd(), "startups.json");

// ──────────────────────────────────────────────────────────
// FIX COMMAND — Natural language profile fixing via AI agent
// ──────────────────────────────────────────────────────────

/** Parse a "fix <name> — <correction>" input into startup name + correction text */
function parseFixInput(input: string): { name: string | null; correction: string | null } {
  const trimmed = input.trim();
  if (!trimmed) return { name: null, correction: null };

  // Load all startup names to find the best match
  let allNames: string[] = [];
  try {
    const all = readStartups();
    allNames = all.map((s: any) => s.name?.trim()).filter(Boolean);
  } catch {}

  // Try matching against known startup names from the beginning of the input
  // Sort by length descending so we match longest names first
  const sortedNames = [...allNames].sort((a, b) => b.length - a.length);

  for (const candidate of sortedNames) {
    const lowerInput = trimmed.toLowerCase();
    const lowerName = candidate.toLowerCase();

    // Try common patterns: "fix Name — correction", "fix Name because correction"
    const patterns = [
      `fix ${lowerName} — `,
      `fix ${lowerName} - `,
      `fix ${lowerName} because `,
      `fix ${lowerName} profile `,
      `fix ${lowerName}, `,
    ];

    for (const pattern of patterns) {
      if (lowerInput.startsWith(pattern)) {
        const correction = trimmed.substring(pattern.length).trim();
        if (correction) {
          return { name: candidate, correction };
        }
      }
    }

    // Also try: "Name — correction" or "Name because correction" (without "fix" prefix)
    const patterns2 = [
      `${lowerName} — `,
      `${lowerName} - `,
      `${lowerName} because `,
    ];

    for (const pattern of patterns2) {
      if (lowerInput.startsWith(pattern)) {
        const correction = trimmed.substring(pattern.length).trim();
        if (correction) {
          return { name: candidate, correction };
        }
      }
    }
  }

  // Fallback: try to split on " — " or " - " or " because "
  for (const sep of [" — ", " - ", " because ", " profile "]) {
    const idx = trimmed.indexOf(sep);
    if (idx > 0) {
      const possibleName = trimmed.substring(0, idx).replace(/^fix\s+/i, "").trim();
      const correction = trimmed.substring(idx + sep.length).trim();
      if (possibleName && correction) {
        return { name: possibleName, correction };
      }
    }
  }

  // Last resort: if starts with "fix ", take the next word as the name
  const fixMatch = trimmed.match(/^fix\s+(\S+)\s+(.+)/i);
  if (fixMatch) {
    return { name: fixMatch[1], correction: fixMatch[2] };
  }

  return { name: null, correction: null };
}

/** Find a startup by name or id (case-insensitive) */
function findStartup(startups: any[], query: string): any | null {
  const q = query.toLowerCase().trim();
  // Exact match first
  const exact = startups.find(
    (s: any) => s.name?.toLowerCase().trim() === q || s.id?.toLowerCase().trim() === q
  );
  if (exact) return exact;
  // Partial/contains match — startup name contains the query (not the other way around)
  return startups.find(
    (s: any) =>
      s.name?.toLowerCase().includes(q) ||
      s.id?.toLowerCase().includes(q)
  ) || null;
}

/** Summarize a startup's current state for the LLM prompt */
function summarizeStartup(startup: any): string {
  const p = startup.profile || {};
  const h = p.header || {};
  const parts: string[] = [];

  parts.push(`Name: ${startup.name}`);
  parts.push(`Industry: ${startup.industry}`);
  if (startup.tagline) parts.push(`Tagline: ${startup.tagline}`);
  if (h.tagline) parts.push(`Header tagline: ${h.tagline}`);
  if (startup.foundedYear) parts.push(`Founded: ${startup.foundedYear}`);
  if (h.foundedYear) parts.push(`Header founded year: ${h.foundedYear}`);
  if (startup.location) parts.push(`Location: ${startup.location}`);
  if (h.hq) parts.push(`Header HQ: ${h.hq}`);
  if (h.stage && h.stage !== "unknown") parts.push(`Stage: ${h.stage}`);
  if (h.employeeCount) parts.push(`Employees: ${h.employeeCount}`);
  if (h.website) parts.push(`Website: ${h.website}`);
  if (startup.websiteUrl) parts.push(`Website URL: ${startup.websiteUrl}`);
  if (p.theTake) parts.push(`\nThe Take (editorial): ${p.theTake.substring(0, 200)}`);
  if (p.about) parts.push(`\nAbout: ${p.about.substring(0, 300)}`);
  if (startup.elevatorPitch) parts.push(`\nElevator Pitch: ${startup.elevatorPitch}`);
  if (startup.founders?.length) parts.push(`\nFounders: ${startup.founders.join(", ")}`);

  if (p.fundingRounds?.length) {
    parts.push(`\nFunding Rounds (${p.fundingRounds.length}):`);
    for (const r of p.fundingRounds.slice(0, 3)) {
      parts.push(`  - ${r.roundType || "?"}: ${r.amount || "?"} (${r.date || "?"}) led by ${r.leadInvestors || "?"}`);
    }
  }

  if (p.quickStats?.length) {
    parts.push(`\nQuick Stats:`);
    for (const qs of p.quickStats) {
      parts.push(`  ${qs.label}: ${qs.value}${qs.verified ? " (verified)" : ""}`);
    }
  }

  if (p.keyFinancialMetrics) {
    const m = p.keyFinancialMetrics;
    if (m.arr) parts.push(`\nARR: ${m.arr}`);
    if (m.grossMargin) parts.push(`Gross Margin: ${m.grossMargin}`);
    if (m.ltvCac) parts.push(`LTV/CAC: ${m.ltvCac}`);
  }

  if (p.marketSize) {
    const m = p.marketSize;
    if (m.tam) parts.push(`\nTAM: ${m.tam}`);
    if (m.sam) parts.push(`SAM: ${m.sam}`);
  }

  if (p.competitiveMatrix?.length) {
    parts.push(`\nCompetitors:`);
    for (const c of p.competitiveMatrix.slice(0, 5)) {
      parts.push(`  - ${c.name} (${c.type || "?"})`);
    }
  }

  if (p.leadership?.length) {
    parts.push(`\nLeadership:`);
    for (const l of p.leadership.slice(0, 3)) {
      parts.push(`  - ${l.name} — ${l.title}`);
    }
  }

  return parts.join("\n");
}

/** Apply parsed field updates to a startup object */
function applyFixUpdates(
  startup: any,
  topLevel: Record<string, any>,
  profileFields: Record<string, any>
): { updated: any; changed: { field: string; before: any; after: any }[] } {
  const changes: { field: string; before: any; after: any }[] = [];
  const updated = JSON.parse(JSON.stringify(startup));

  // Apply top-level fields
  for (const [key, value] of Object.entries(topLevel)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    const before = updated[key];
    updated[key] = value;
    changes.push({ field: key, before, after: value });
  }

  // Ensure profile exists
  if (!updated.profile) updated.profile = {};
  if (!updated.profile.header) updated.profile.header = {};

  // Apply nested profile fields (dot notation)
  for (const [dotPath, value] of Object.entries(profileFields)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;

    const keys = dotPath.split(".");
    let before: any = updated.profile;
    for (const k of keys) {
      if (before && typeof before === "object") {
        before = before[k];
      } else {
        before = undefined;
        break;
      }
    }

    // Set nested value
    let current = updated.profile;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]] || typeof current[keys[i]] !== "object") {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;

    changes.push({ field: dotPath, before, after: value });
  }

  return { updated: updated, changed: changes };
}

async function handleFix(input: string, firestoreDb?: any) {
  console.log(`\n${S.dbl()}`);
  console.log(`  ${S.bright("PROFILE FIX AGENT")}`);
  console.log(`${S.sep()}\n`);

  const { name, correction } = parseFixInput(input);
  if (!name) {
    console.log(`  ${S.yellow("Couldn't parse that. Try:")}`);
  console.log(`  ${S.cyan("  fix <startup name> — <what's wrong>")}`);
  console.log(`  ${S.gray('  Example: fix Sol — founded year should be 2022, HQ is San Francisco')}`);
    console.log(`${S.dbl()}\n`);
    return;
  }

  // Find the startup
  const startups = readStartups();
  const startup = findStartup(startups, name);

  if (!startup) {
    console.log(`  ${S.red("✘")} No startup found matching "${S.bold(name)}"`);
    console.log(`  ${S.gray("Tip: Use")} ${S.cyan("list")} ${S.gray("to see all startups")}`);
    console.log(`${S.dbl()}\n`);
    return;
  }

  const startupName = startup.name || startup.id;

  console.log(`  ${S.green("Found:")} ${S.bold(startupName)}`);
  const currentQuality = startup.profileQuality ?? computeQualityScore(startup.profile ?? {});
  console.log(`  ${S.gray("Current quality:")} ${currentQuality > 0 ? S.green(currentQuality.toFixed(2)) : S.yellow("0.00")}`);
  console.log(`  ${S.gray("Correction:")} ${correction}`);
  console.log(`\n${S.sep()}`);
  console.log(`  ${S.cyan("🤖 AI agent is reviewing the profile...")}`);

  // Build the prompt for the LLM
  const profileSummary = summarizeStartup(startup);

  const systemPrompt = `You are a precise startup profile fixer. The user has identified inaccuracies in a profile.

Given the current profile state and the user's correction, determine which fields need to change.

Return ONLY valid JSON with this exact structure:
{
  "reasoning": "Brief explanation of what's incorrect and what you're changing",
  "topLevel": {
    // Top-level startup fields. OMIT if no change needed.
    "foundedYear": "new value or omit",
    "location": "new value or omit",
    "tagline": "new value or omit",
    "elevatorPitch": "new value or omit",
    "founders": ["new array or omit"],
    "websiteUrl": "new value or omit"
  },
  "profile": {
    // Dot-notation keys into the profile object. OMIT if no change needed.
    // E.g., "header.foundedYear", "header.hq", "header.stage", "header.employeeCount",
    // "header.website", "header.tagline", "theTake", "about", "pricingModel",
    // "revenueStatus.text", "gtmMotion"
  }
}

CRITICAL RULES:
1. ONLY include fields the user explicitly or implicitly indicated are wrong.
2. Do NOT guess or fabricate values for fields the user didn't mention.
3. If the user says "HQ is San Francisco", update header.hq — don't change anything else.
4. For arrays like founders, provide the complete new array if it needs to change.
5. If you're unsure about a value the user provided, use it as-is (trust the user).
6. Return the EXACT value the user specified, don't modify it.`;

  const userPrompt = `## Startup: ${startupName}

## Current Profile State:
${profileSummary}

## User's Correction:
"${correction}"

## Instructions:
Analyze the correction above. Determine which fields are inaccurate and what their correct values should be based on the user's input.

Return JSON with ONLY the fields that need to change.`;

  try {
    const response = await llmClient.call({
      systemPrompt,
      userPrompt,
      responseJson: true,
      temperature: 0.2,
      maxTokens: 4000,
    });

    const parsed = JSON.parse(response);
    const reasoning = parsed.reasoning || "Applied corrections based on user feedback.";

    const topLevel: Record<string, any> = parsed.topLevel || {};
    const profileFields: Record<string, any> = parsed.profile || {};

    // Count how many fields are actually changing
    const totalChanges = Object.keys(topLevel).length + Object.keys(profileFields).length;

    if (totalChanges === 0) {
      console.log(`\n  ${S.yellow("⚠ No changes identified")}`);
      console.log(`  ${S.gray("The AI couldn't determine which fields to change based on your correction.")}`);
      console.log(`  ${S.gray("Try being more specific, e.g.:")}`);
      console.log(`  ${S.cyan('  fix Sol — founded year should be 2022')}`);
      console.log(`${S.dbl()}\n`);
      return;
    }

    // Apply the changes
    const { updated, changed } = applyFixUpdates(startup, topLevel, profileFields);

    // Validate & update quality score
    const sanitized = sanitizeStartupProfile(updated.profile || {}) as StartupProfile;
    updated.profile = sanitized;
    updated.profileQuality = computeQualityScore(sanitized);
    updated.lastUpdated = new Date().toISOString();

    // Show reasoning
    console.log(`\n  ${S.gray(reasoning)}`);
    console.log(`\n  ${S.bright("Changes:")}`);

    // Show diff
    for (const c of changed) {
      console.log(S.diff(c.field, c.before, c.after));
    }

    // Quality change indicator
    const qualityDiff = updated.profileQuality - currentQuality;
    const qualityStr = qualityDiff > 0
      ? `${S.green(`+${qualityDiff.toFixed(2)}`)}`
      : qualityDiff < 0
        ? `${S.red(qualityDiff.toFixed(2))}`
        : `${S.gray("0.00")}`;
    console.log(`\n  ${S.gray("Quality:")} ${currentQuality.toFixed(2)} → ${S.green(updated.profileQuality.toFixed(2))} (${qualityStr})`);

    // Save
    console.log(`\n  ${S.gray("Saving...")}`);
    try {
      const result = await writeStartupAtomic(updated, undefined, {
        firestoreDb,
        retries: 3,
      });
      if (result.success) {
        console.log(`  ${S.green("✔")} Saved to startups.json${result.firestoreSync ? " + Firestore" : ""}`);
      } else {
        console.log(`  ${S.red("✘")} Save had issues: ${result.errors?.join(", ") || "unknown"}`);
      }
    } catch (err: any) {
      console.log(`  ${S.red("✘")} Save failed: ${err.message?.substring(0, 100) || err}`);
    }

    console.log(`${S.dbl()}\n`);
  } catch (err: any) {
    console.log(`\n  ${S.red("✘ AI agent error:")} ${err.message?.substring(0, 200) || err}`);
    console.log(`  ${S.gray("Check your API keys (OPENROUTER_API_KEY or GEMINI_API_KEY)")}`);
    console.log(`${S.dbl()}\n`);
  }
}

async function runDelete(target: string, firestoreDb?: any) {
  if (!fs.existsSync(DATA_FILE)) {
    console.log(`  ${S.yellow("startups.json not found")}`);
    return;
  }

  const raw = fs.readFileSync(DATA_FILE, "utf-8");
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) {
    console.log(`  ${S.yellow("Invalid startups.json")}`);
    return;
  }

  const targetLower = target.toLowerCase().trim();
  const index = list.findIndex(
    (s: any) =>
      s.id?.toLowerCase().trim() === targetLower ||
      s.name?.toLowerCase().trim() === targetLower
  );

  if (index === -1) {
    console.log(`  ${S.red("Not found")} — no startup matching "${target}"`);
    return;
  }

  const removed = list[index];
  const id = removed.id;
  const name = removed.name || id;

  // Confirm
  console.log(`  ${S.yellow("Delete")} ${S.bold(name)} (id: ${id})?`);
  console.log(`  ${S.gray("Type")} ${S.cyan("y")} ${S.gray("to confirm, anything else to cancel")}`);

  // Remove from local file
  list.splice(index, 1);
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), "utf-8");
  console.log(`  ${S.green("✔")} ${S.bold(name)} ${S.gray("removed from startups.json")}`);

  // Also remove from Firestore if available
  if (firestoreDb) {
    try {
      await firestoreDb.collection("startups").doc(id).delete();
      console.log(`  ${S.green("✔")} ${S.bold(name)} ${S.gray("removed from Firestore")}`);
    } catch (err: any) {
      console.log(`  ${S.yellow("!")} ${S.gray(`Firestore delete skipped: ${err.message}`)}`);
    }
  }
}

async function runSync(firestoreDb: any) {
  const DATA_FILE = path.join(process.cwd(), "startups.json");
  if (!fs.existsSync(DATA_FILE)) {
    console.log(`  ${S.yellow("startups.json not found")}`);
    return;
  }
  console.log(`\n${S.dbl()}`);
  console.log(`  ${S.bright("SYNC TO FIRESTORE")}`);
  console.log(`${S.sep()}`);

  const local = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  if (!Array.isArray(local) || local.length === 0) {
    console.log(`  ${S.yellow("No startups in local file")}`);
    return;
  }

  let synced = 0;
  let skipped = 0;
  let failed = 0;

  try {
    const snapshot = await firestoreDb.collection("startups").get();
    const firestoreIds = new Set<string>();
    snapshot.forEach((doc: any) => firestoreIds.add(doc.id));

    for (const startup of local) {
      if (!startup.id) { skipped++; continue; }
      if (firestoreIds.has(startup.id)) {
        skipped++;
        continue;
      }
      try {
        await firestoreDb.collection("startups").doc(startup.id).set({
          ...startup,
          schemaVersion: 1,
        });
        synced++;
        console.log(`  ${S.green("✔")} ${startup.name}`);
      } catch (err: any) {
        failed++;
        console.log(`  ${S.red("✘")} ${startup.name}: ${err.message.substring(0, 80)}`);
      }
    }
  } catch (err: any) {
    console.log(`  ${S.red("Firestore query failed:")} ${err.message}`);
    return;
  }

  console.log(`${S.dbl()}`);
  const status = failed === 0
    ? `${S.green("✔" + synced)} synced, ${S.gray(skipped + " already in Firestore")}`
    : `${S.green("✔" + synced)} synced, ${S.red("✘" + failed)} failed, ${S.gray(skipped + " skipped")}`;
  console.log(`  ${status}`);
  console.log(`${S.dbl()}\n`);
}

export function startInteractiveCli(firestoreDb?: any) {
  if (process.env.NODE_ENV === "production") return;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "\x1b[36mdev\x1b[0m > ",
  });

  // --- CLI state ---
  type CliMode = "manual" | "bulk";
  type CliState =
    | "command"
    | "mode"
    | "concurrency"
    | "manual_name"
    | "manual_info"
    | "manual_action"
    | "bulk_list"
    | "confirm_run";

  let state: CliState = "command";
  let mode: CliMode = "manual";
  let concurrency = 2;
  let pendingEntries: CliCompanyEntry[] = [];
  const seenNames = new Set<string>();
  let currentName = "";

  function resetToCommand() {
    state = "command";
    rl.setPrompt("\x1b[36mdev\x1b[0m > ");
  }

  function showQueue() {
    if (pendingEntries.length === 0) {
      console.log(`  ${S.gray("Queue is empty")}`);
    } else {
      console.log(`\n  ${S.bright(`Queue (${pendingEntries.length})`)}`);
      console.log(S.table(pendingEntries));
      console.log("");
    }
  }

  function promptManualName() {
    state = "manual_name";
    rl.setPrompt("\x1b[36mcompany name\x1b[0m > ");
    rl.prompt();
  }

  function promptManualAction() {
    state = "manual_action";
    console.log(`  ${S.gray(`${pendingEntries.length} queued`)}`);
    rl.setPrompt(
      "\x1b[36m[a]\x1b[0mdd  \x1b[36m[r]\x1b[0mun  \x1b[36m[c]\x1b[0mancel > "
    );
    rl.prompt();
  }

  console.log("");
  console.log(
    `  ${S.bright("DEV CLI")} ${S.gray("— type")} ${S.cyan("write")} ${S.gray(
      "to start a batch, or"
    )} ${S.cyan("help")} ${S.gray("for commands")}`
  );
  rl.prompt();

  rl.on("line", (line: string) => {
    const trimmed = line.trim();

    // ========== COMMAND STATE ==========
    if (state === "command") {
      const cmd = trimmed.toLowerCase();

      // Check if this is a "fix" command
      if (cmd === "fix" || cmd.startsWith("fix ")) {
        // If just "fix" with no args, show usage
        if (cmd === "fix") {
          console.log(`\n${S.sep()}`);
          console.log(`  ${S.bright("FIX COMMAND")}`);
          console.log(`  ${S.gray("Usage:")}`);
          console.log(`  ${S.cyan("  fix <startup name> — <what's wrong>")}`);
          console.log(`  ${S.gray('  Example: fix Sol — founded year should be 2022, HQ is San Francisco')}`);
          console.log(`  ${S.gray('  Example: fix Floot — the funding amount is wrong, it raised $10M')}`);
          console.log(`${S.sep()}\n`);
          rl.prompt();
          return;
        }
        // Extract everything after "fix "
        const fixInput = trimmed.substring(4);
        handleFix(fixInput, firestoreDb).then(() => rl.prompt());
        return;
      } else if (cmd === "write") {
        state = "mode";
        pendingEntries = [];
        seenNames.clear();
        console.log("");
        console.log(`  ${S.bright("New Write Batch")}`);
        console.log(`  ${S.sep()}`);
        rl.setPrompt(
          "\x1b[36m[m]\x1b[0manual  \x1b[36m[b]\x1b[0mulk > "
        );
        rl.prompt();
      } else if (cmd === "list") {
        showQueue();
        rl.prompt();
      } else if (cmd === "clear") {
        pendingEntries = [];
        seenNames.clear();
        console.log(`  ${S.yellow("Queue cleared")}`);
        rl.prompt();
      } else if (cmd === "help") {
        printCliHelp();
        rl.prompt();
      } else if (cmd === "sync") {
        if (!firestoreDb) {
          console.log(`  ${S.yellow("Firestore not available — can't sync")}`);
          rl.prompt();
          return;
        }
        runSync(firestoreDb).then(() => rl.prompt());
        return;
      } else if (cmd === "exit") {
        rl.close();
      } else if (cmd.startsWith("delete ") || cmd === "delete") {
        const parts = trimmed.split(/\s+/);
        const target = parts.slice(1).join(" ");
        if (!target) {
          console.log(`  ${S.yellow("Usage: delete <startup name or id>")}`);
        } else {
          runDelete(target, firestoreDb).then(() => rl.prompt());
          return;
        }
        rl.prompt();
      } else if (trimmed) {
        console.log(
          `  ${S.red("Unknown")} "${trimmed}". ${S.gray("Type")} ${S.cyan(
            "help"
          )} ${S.gray("for commands")}`
        );
        rl.prompt();
      } else {
        rl.prompt();
      }
      return;
    }

    // ========== MODE SELECTION ==========
    if (state === "mode") {
      const choice = trimmed.toLowerCase();
      if (choice === "m" || choice === "manual" || choice === "") {
        mode = "manual";
        state = "concurrency";
        rl.setPrompt("\x1b[36mconcurrency\x1b[0m (default: 2) > ");
        rl.prompt();
      } else if (choice === "b" || choice === "bulk") {
        mode = "bulk";
        state = "concurrency";
        rl.setPrompt("\x1b[36mconcurrency\x1b[0m (default: 2) > ");
        rl.prompt();
      } else {
        console.log(
          `  ${S.yellow("Enter [m] for manual or [b] for bulk")}`
        );
        rl.prompt();
      }
      return;
    }

    // ========== CONCURRENCY ==========
    if (state === "concurrency") {
      const parsed = parseInt(trimmed, 10);
      concurrency = Number.isNaN(parsed) || parsed < 1 ? 2 : parsed;
      console.log(`  ${S.gray(`Concurrency: ${concurrency}`)}`);
      console.log("");

      if (mode === "manual") {
        console.log(
          `  ${S.gray(
            "Enter companies one by one (use"
          )} ${S.cyan("Name - info")} ${S.gray("to include context)")}`
        );
        console.log("");
        promptManualName();
      } else {
        console.log(
          `  ${S.gray("Paste companies, one per line:")}`
        );
        console.log(
          `  ${S.gray("  Company Name - optional info/context")}`
        );
        console.log(`  ${S.gray("  (empty line when done)")}\n`);
        state = "bulk_list";
        rl.setPrompt("\x1b[36mcompany\x1b[0m > ");
        rl.prompt();
      }
      return;
    }

    // ========== MANUAL: NAME ==========
    if (state === "manual_name") {
      if (!trimmed) {
        if (pendingEntries.length > 0) {
          promptManualAction();
        } else {
          console.log(`  ${S.yellow("Enter a company name")}`);
          promptManualName();
        }
        return;
      }
      const parsed = parseCompanyLine(trimmed);
      if (parsed && parsed.info) {
        const key = parsed.name.toLowerCase();
        if (key.length < 2) {
          console.log(`  ${S.yellow("Name too short")}`);
          promptManualName();
          return;
        }
        if (seenNames.has(key)) {
          console.log(
            `  ${S.yellow(`"${parsed.name}" already in queue`)}`
          );
          promptManualName();
          return;
        }
        seenNames.add(key);
        pendingEntries.push(parsed);
        console.log(
          `  ${S.green("✔")} ${S.bold(parsed.name)}${
            parsed.info ? S.gray(` — ${parsed.info}`) : ""
          }`
        );
        promptManualAction();
        return;
      }

      currentName = trimmed;
      if (currentName.length < 2) {
        console.log(`  ${S.yellow("Name too short")}`);
        promptManualName();
        return;
      }
      const key = currentName.toLowerCase();
      if (seenNames.has(key)) {
        console.log(
          `  ${S.yellow(`"${currentName}" already in queue`)}`
        );
        promptManualName();
        return;
      }
      state = "manual_info";
      rl.setPrompt("\x1b[36minfo\x1b[0m (Enter to skip) > ");
      rl.prompt();
      return;
    }

    // ========== MANUAL: INFO ==========
    if (state === "manual_info") {
      const info = trimmed || undefined;
      const key = currentName.toLowerCase();
      seenNames.add(key);
      pendingEntries.push({ name: currentName, info });
      console.log(
        `  ${S.green("✔")} ${S.bold(currentName)}${
          info ? S.gray(` — ${info}`) : ""
        }`
      );
      promptManualAction();
      return;
    }

    // ========== MANUAL: ACTION (add more / run / cancel) ==========
    if (state === "manual_action") {
      const choice = trimmed.toLowerCase();
      if (choice === "a" || choice === "add" || choice === "") {
        promptManualName();
      } else if (choice === "r" || choice === "run") {
        if (pendingEntries.length === 0) {
          console.log(
            `  ${S.yellow("Queue is empty. Add companies first")}`
          );
          promptManualName();
          return;
        }
        console.log("");
        console.log(`  ${S.bright("Ready to run")}`);
        console.log(S.table(pendingEntries));
        console.log("");
        state = "confirm_run";
        rl.setPrompt(
          `\x1b[36mRun ${pendingEntries.length} companies?\x1b[0m [\x1b[32mY\x1b[0m/n] > `
        );
        rl.prompt();
      } else if (choice === "c" || choice === "cancel") {
        console.log(`  ${S.yellow("Batch cancelled")}`);
        pendingEntries = [];
        seenNames.clear();
        resetToCommand();
        rl.prompt();
      } else {
        console.log(`  ${S.gray("Enter [a]dd, [r]un, or [c]ancel")}`);
        rl.prompt();
      }
      return;
    }

    // ========== BULK: LIST ENTRY ==========
    if (state === "bulk_list") {
      if (trimmed === "") {
        if (pendingEntries.length === 0) {
          console.log(`  ${S.yellow("No companies entered")}`);
          resetToCommand();
          rl.prompt();
          return;
        }
        console.log("");
        console.log(`  ${S.bright("Ready to run")}`);
        console.log(S.table(pendingEntries));
        console.log("");
        state = "confirm_run";
        rl.setPrompt(
          `\x1b[36mRun ${pendingEntries.length} companies?\x1b[0m [\x1b[32mY\x1b[0m/n] > `
        );
        rl.prompt();
        return;
      }
      const entry = parseCompanyLine(trimmed);
      if (entry) {
        if (entry.name.length < 2) {
          console.log(
            `  ${S.yellow(`Skipping (too short): "${trimmed}"`)}`
          );
        } else {
          const key = entry.name.toLowerCase();
          if (seenNames.has(key)) {
            console.log(
              `  ${S.yellow(`Duplicate: "${entry.name}"`)}`
            );
          } else {
            seenNames.add(key);
            pendingEntries.push(entry);
            console.log(
              `  ${S.green("✔")} ${S.bold(entry.name)}${
                entry.info ? S.gray(` — ${entry.info}`) : ""
              }`
            );
          }
        }
      }
      rl.prompt();
      return;
    }

    // ========== CONFIRM RUN ==========
    if (state === "confirm_run") {
      resetToCommand();
      if (pendingEntries.length === 0) {
        console.log(`  ${S.yellow("No companies entered")}`);
        rl.prompt();
        return;
      }
      if (trimmed.toLowerCase() === "n" || trimmed.toLowerCase() === "no") {
        console.log(`  ${S.yellow("Batch cancelled")}`);
        pendingEntries = [];
        seenNames.clear();
        rl.prompt();
        return;
      }
      const batch = [...pendingEntries];
      pendingEntries = [];
      seenNames.clear();
      runCliBatch(batch, concurrency, firestoreDb).then(() => {
        rl.prompt();
      });
      return;
    }
  });

  rl.on("close", () => {
    console.log(`\n  ${S.gray("CLI closed. Server keeps running.")}`);
  });
}
