import { readFileSync } from "node:fs";
import { z } from "zod";
import { profileSchema } from "../src/pipelines/schema/zod-schemas";

const files = process.argv.slice(2);
let fail = 0;
for (const f of files) {
  const rec = JSON.parse(readFileSync(f, "utf8"));
  const result = profileSchema.safeParse(rec.profile);
  if (!result.success) {
    fail++;
    console.log(`❌ ${f} (${rec.id}):`);
    for (const e of (result.error as z.ZodError).issues) {
      console.log(`     ${e.path.join(".")}: ${e.message}`);
    }
  } else {
    console.log(`✅ ${f} (${rec.id})`);
  }
}
console.log(`\n${files.length - fail}/${files.length} passed`);
process.exit(fail ? 1 : 0);
