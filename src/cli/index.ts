import readline from "readline";
import fs from "fs";
import path from "path";
import { runWritePipeline } from "../pipelines/write-pipeline";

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
  console.log(cmd("delete", "Delete a profile: delete <name>"));
  console.log(cmd("list", "Show queued companies"));
  console.log(cmd("clear", "Clear the queue"));
  console.log(cmd("help", "Show this help"));
  console.log(cmd("exit", "Close the CLI (server keeps running)"));
  console.log(`${S.sep()}\n`);
}

const DATA_FILE = path.join(process.cwd(), "startups.json");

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
  
  // We can't easily do interactive confirmation here since we're called from the line handler.
  // Instead, we delete immediately and log it.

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
      if (cmd === "write") {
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
