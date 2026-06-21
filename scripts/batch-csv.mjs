import fs from "fs";
import { createInterface } from "readline";

const BASE = "http://localhost:3000";

function parseArgs() {
  const args = process.argv.slice(2);
  let filePath = null;
  let concurrent = 1;
  let startAt = 0;
  let maxCount = Infinity;
  let reverse = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--concurrent" || args[i] === "-c") {
      concurrent = parseInt(args[++i], 10) || 1;
    } else if (args[i] === "--start" || args[i] === "-s") {
      startAt = parseInt(args[++i], 10) || 0;
    } else if (args[i] === "--max" || args[i] === "-m") {
      maxCount = parseInt(args[++i], 10) || Infinity;
    } else if (args[i] === "--reverse" || args[i] === "-r") {
      reverse = true;
    } else if (!args[i].startsWith("-")) {
      filePath = args[i];
    }
  }
  return { filePath, concurrent, startAt, maxCount, reverse };
}

function detectHeaderAndDelimiter(lines) {
  if (lines.length === 0) return { hasHeader: false, delimiter: "," };

  // Check for common delimiters
  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const pipeCount = (firstLine.match(/\|/g) || []).length;

  let delimiter = ",";
  if (tabCount > commaCount && tabCount > pipeCount) delimiter = "\t";
  if (pipeCount > commaCount && pipeCount > tabCount) delimiter = "|";

  // Check if first line looks like a header
  const cols = firstLine.split(delimiter).map(s => s.trim().toLowerCase());
  const knownHeaders = ["name", "company", "company_name", "startup", "business", "industry", "sector", "description", "pitch", "info", "optional"];
  const headerScore = cols.filter(c => knownHeaders.includes(c)).length;

  // If first line has known header words, treat it as a header
  const hasHeader = headerScore >= cols.length && cols.length >= 1;

  return { hasHeader, delimiter };
}

async function readEntries(filePath) {
  let content;
  if (filePath) {
    content = fs.readFileSync(filePath, "utf-8");
  } else {
    console.log("Paste company names, one per line (or CSV). Press Ctrl+D when done:\n");
    const rl = createInterface({ input: process.stdin });
    const lines = [];
    for await (const line of rl) {
      lines.push(line);
    }
    content = lines.join("\n");
  }

  const rawLines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  if (rawLines.length === 0) return [];

  const { hasHeader, delimiter } = detectHeaderAndDelimiter(rawLines);
  const dataLines = hasHeader ? rawLines.slice(1) : rawLines;

  const entries = dataLines.map(line => {
    const parts = line.split(delimiter).map(s => s.trim().replace(/^"|"$/g, ""));

    if (parts.length === 1) {
      // Single column: just company name
      return { name: parts[0], industry: "", elevatorPitch: "" };
    }

    // Two+ columns: name, then the rest becomes elevator pitch
    return {
      name: parts[0],
      industry: "",
      elevatorPitch: parts.slice(1).join(" ").trim()
    };
  }).filter(e => e.name);

  console.log(`\nDetected format: ${dataLines.length} entries, ${hasHeader ? "header row found" : "no header"}, delimiter="${delimiter}"`);
  if (entries.length > 0) {
    console.log(`First entry: "${entries[0].name}"${entries[0].elevatorPitch ? ` | pitch: "${entries[0].elevatorPitch.substring(0, 60)}..."` : " (no pitch)"}`);
  }

  return entries;
}

async function generateOne(entry, index, total) {
  const label = `[${index + 1}/${total}] ${entry.name}`;
  process.stdout.write(`${label}  generating...`);
  const start = Date.now();

  const body = {
    name: entry.name,
    tagline: "",
    foundedYear: "",
    location: "",
    founders: "",
    websiteUrl: "",
    elevatorPitch: entry.elevatorPitch || "",
    answers: {},
    skipClarification: true,
    tempId: "batch_" + Math.random().toString(36).substring(2, 9) + "_" + Date.now(),
  };

  // Only include industry if it was explicitly provided
  if (entry.industry) body.industry = entry.industry;

  try {
    const res = await fetch(`${BASE}/api/startups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(300000),
    });

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const statusText = err.error || res.status;
      console.log(`\r${label}  FAILED  (${elapsed}s)  ${statusText}`);
      return { name: entry.name, success: false, error: statusText };
    }

    const data = await res.json();
    console.log(`\r${label}  OK  (${elapsed}s)  id=${data.id}  industry=${data.industry}`);
    return { name: entry.name, success: true, id: data.id, industry: data.industry };
  } catch (err) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`\r${label}  ERROR  (${elapsed}s)  ${err.message}`);
    return { name: entry.name, success: false, error: err.message };
  }
}

async function main() {
  const { filePath, concurrent, startAt, maxCount } = parseArgs();

  if (!filePath) {
    console.log("Usage: node scripts/batch-csv.mjs <file.csv> [options]");
    console.log("Options:");
    console.log("  --concurrent, -c N   Run N generations in parallel (default: 1)");
    console.log("  --start, -s N        Start from entry N (0-indexed, default: 0)");
    console.log("  --max, -m N          Only process N entries total (default: all)");
    console.log("  --reverse, -r        Process entries in reverse order (from end to start)");
    console.log("\nCSV format: single column of company names, or 'name,optional_info'");
    process.exit(1);
  }

  let entries = await readEntries(filePath);
  if (entries.length === 0) {
    console.log("No entries found in file.");
    process.exit(0);
  }

  // Apply start/max slicing
  const endIdx = Math.min(startAt + maxCount, entries.length);
  entries = entries.slice(startAt, endIdx);

  if (reverse) {
    entries = entries.reverse();
    console.log(`\nStarting batch generation (REVERSE order): ${entries.length} startups, concurrency=${concurrent}\n`);
  } else {
    console.log(`\nStarting batch generation: ${entries.length} startups, concurrency=${concurrent}\n`);
  }

  const results = [];
  const startAll = Date.now();

  if (concurrent > 1) {
    const queue = [...entries];
    const workers = Array.from({ length: concurrent }, async () => {
      while (queue.length > 0) {
        const entry = queue.shift();
        const idx = entries.indexOf(entry);
        results.push(await generateOne(entry, startAt + idx, startAt + entries.length));
      }
    });
    await Promise.all(workers);
  } else {
    for (let i = 0; i < entries.length; i++) {
      results.push(await generateOne(entries[i], startAt + i, startAt + entries.length));
    }
  }

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  const ok = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;

  console.log(`\n${"=".repeat(50)}`);
  console.log(`Done in ${elapsed}s: ${ok} ok, ${failed} failed (${entries.length} total)`);

  if (failed > 0) {
    console.log(`\nFailed entries:`);
    results.filter(r => !r.success).forEach(r => console.log(`  - ${r.name}: ${r.error}`));
  }
}

main().catch(err => {
  console.error("Fatal:", err);
  process.exit(1);
});
