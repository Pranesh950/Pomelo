import { createInterface } from "readline";

const BASE = "http://localhost:3000";

function parseArgs() {
  const args = process.argv.slice(2);
  let filePath = null;
  let concurrent = 1;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--concurrent" || args[i] === "-c") {
      concurrent = parseInt(args[++i], 10) || 1;
    } else if (!args[i].startsWith("-")) {
      filePath = args[i];
    }
  }
  return { filePath, concurrent };
}

async function readEntries(filePath) {
  let lines;
  if (filePath) {
    const fs = await import("fs");
    lines = fs.readFileSync(filePath, "utf-8").split("\n");
  } else {
    console.log("Paste startups (Name | Industry), one per line. Press Ctrl+D when done:\n");
    const rl = createInterface({ input: process.stdin });
    lines = [];
    for await (const line of rl) {
      lines.push(line);
    }
  }
  return lines
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#"))
    .map(line => {
      const [name, ...rest] = line.split("|").map(s => s.trim());
      return { name, industry: rest.join("|").trim() || "Technology" };
    });
}

async function generateOne(entry, index, total) {
  const label = `[${index + 1}/${total}] ${entry.name}`;
  process.stdout.write(`${label}  generating...`);
  const start = Date.now();
  try {
    const res = await fetch(`${BASE}/api/startups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: entry.name,
        industry: entry.industry,
        skipClarification: true,
        tagline: "",
        foundedYear: "",
        location: "",
        founders: "",
        websiteUrl: "",
        elevatorPitch: "",
        answers: {},
        tempId: "batch_" + Math.random().toString(36).substring(2, 9) + "_" + Date.now(),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.log(`\r${label}  FAILED  (${(Date.now() - start) / 1000}s)  ${err.error || res.status}`);
      return false;
    }
    const data = await res.json();
    console.log(`\r${label}  OK  (${(Date.now() - start) / 1000}s)  id=${data.id}`);
    return true;
  } catch (err) {
    console.log(`\r${label}  ERROR  (${(Date.now() - start) / 1000}s)  ${err.message}`);
    return false;
  }
}

async function main() {
  const { filePath, concurrent } = parseArgs();
  const entries = await readEntries(filePath);

  if (entries.length === 0) {
    console.log("No entries found.");
    process.exit(0);
  }

  console.log(`\nStarting batch generation: ${entries.length} startups, concurrency=${concurrent}\n`);

  let ok = 0, fail = 0;
  const startAll = Date.now();

  if (concurrent > 1) {
    const queue = [...entries];
    const workers = Array.from({ length: concurrent }, async () => {
      while (queue.length > 0) {
        const entry = queue.shift();
        const idx = entries.indexOf(entry);
        if (await generateOne(entry, idx, entries.length)) ok++; else fail++;
      }
    });
    await Promise.all(workers);
  } else {
    for (let i = 0; i < entries.length; i++) {
      if (await generateOne(entries[i], i, entries.length)) ok++; else fail++;
    }
  }

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\nDone in ${elapsed}s: ${ok} ok, ${fail} failed (${entries.length} total)`);
}

main().catch(err => {
  console.error("Fatal:", err);
  process.exit(1);
});
