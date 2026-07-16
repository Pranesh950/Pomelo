# Interactive Dev CLI

A styled terminal UI for running batch write pipelines while `npm run dev` is active.
Features **ANSI colors**, **real-time progress bars**, and **formatted tables**.

## How to start

```bash
npm run dev
```

Once the server is listening, the CLI prompt appears with a cyan-colored `dev >` prompt:

```
  DEV CLI — type write to start a batch, or help for commands
  dev > 
```

## Commands

| Command | Description |
| --- | --- |
| `write` | Start a batch of write pipelines |
| `list`  | Show queued companies |
| `clear` | Clear the queue |
| `help`  | Show available commands |
| `exit`  | Close the CLI (server keeps running) |

## Running a batch — Manual mode

Picks up companies one at a time with guided prompts.

```
  dev > write

  New Write Batch
  ──────────────────────────────────────────────────
  [m]anual  [b]ulk > m
  concurrency (default: 2) > 2
  Concurrency: 2

  Enter companies one by one (use Name - info to include context)

  company name > Acme Corp
  info (Enter to skip) > AI-powered sales automation
  ✔ Acme Corp — AI-powered sales automation
  1 queued
  [a]dd  [r]un  [c]ancel > a
  company name > Globex - B2B marketplace for industrial parts
  ✔ Globex — B2B marketplace for industrial parts
  2 queued
  [a]dd  [r]un  [c]ancel > r

  Ready to run
  1. Acme Corp — AI-powered sales automation
  2. Globex — B2B marketplace for industrial parts

  Run 2 companies? [Y/n] > Y
```

## Running a batch — Bulk mode

Paste multiple companies at once. One per line, empty line when done.

```
  dev > write

  New Write Batch
  ──────────────────────────────────────────────────
  [m]anual  [b]ulk > b
  concurrency (default: 2) > 3
  Concurrency: 3

  Paste companies, one per line:
    Company Name - optional info/context
    (empty line when done)

  company > Acme Corp - AI-powered sales automation
  ✔ Acme Corp — AI-powered sales automation
  company > Globex - B2B marketplace for industrial parts
  ✔ Globex — B2B marketplace for industrial parts
  company > Initech - Enterprise middleware solutions
  ✔ Initech — Enterprise middleware solutions
  company > 

  Ready to run
  1. Acme Corp — AI-powered sales automation
  2. Globex — B2B marketplace for industrial parts
  3. Initech — Enterprise middleware solutions

  Run 3 companies? [Y/n] > Y
```

## Batch progress

During execution, a live progress bar shows completion status:

```
  ══════════════════════════════════════════════════
  BATCH RUNNER  3 companies, concurrency=3
  ══════════════════════════════════════════════════

  ████████████████░░░░ 80%  3/3  12.5s  ✔3  
  Acme Corp done (4.2s, q=0.85)
  
  ══════════════════════════════════════════════════
  ✔ All 3 succeeded  in 12.5s
  ══════════════════════════════════════════════════
  write — Run another batch
```

## Visual elements

| Element | Color | Example |
| --- | --- | --- |
| Prompt, commands | **Cyan** | `dev >`, `write` |
| Success indicators | **Green** | `✔ Acme Corp`, progress bar |
| Errors | **Red** | `✘`, `FAILED` |
| Warnings | **Yellow** | `Queue cleared`, `Name too short` |
| Secondary info | **Gray** | `—`, timestamps, counters |
| Headings | **Bright white** | `BATCH RUNNER`, `Queue (3)` |
| Highlighted names | **Bold** | Company names in queue |
| Separators | **Gray box-drawing** | `─` and `═` lines |

## Notes

- The CLI only runs in development mode (`NODE_ENV !== "production"`).
- Duplicate company names in the same batch are skipped.
- Company names shorter than 2 characters are ignored.
- Use `Company Name - info` format to include context in a single prompt.
- Each entry runs through `runWritePipeline` with the provided name, industry ("Technology"), and optional info.
- Progress, elapsed time, quality score, and startup ID are shown for each entry.
- A summary with succeeded/failed counts and total elapsed time is shown at the end of each batch.
