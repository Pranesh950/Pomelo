import { runBatch } from "./batch-generate";
import fs from "fs";
import path from "path";
const companies = JSON.parse(fs.readFileSync(path.join(process.cwd(), "scripts", "extracted-companies.json"), "utf-8"));

console.log(`Loaded ${companies.length} companies from extracted-companies.json`);

runBatch(companies, 5).then(({ ok, fail, elapsed }) => {
  console.log(`\nBatch complete: ${ok} succeeded, ${fail} failed in ${elapsed}s`);
  process.exit(fail > 0 ? 1 : 0);
}).catch(err => {
  console.error("Batch failed:", err.message);
  process.exit(1);
});
