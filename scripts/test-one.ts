import dotenv from "dotenv";
dotenv.config();

import { runWritePipeline } from "../src/pipelines/write-pipeline";

async function main() {
  console.log("Testing write pipeline for: Retool\n");
  const start = Date.now();
  
  try {
    const result = await runWritePipeline({
      name: "Retool",
      industry: "B2B SaaS",
      tagline: "The fast way to build internal software.",
      context: "This is a private startup",
      location: "San Francisco, CA, USA",
      tempId: "test_retool_" + Date.now(),
    });
    
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const quality = result.profileQuality?.toFixed(2) ?? "?";
    console.log(`\nDone in ${elapsed}s | quality=${quality} | id=${result.startup.id}`);
    console.log(`Profile keys: ${Object.keys(result.startup.profile).join(", ")}`);
  } catch (err: any) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`\nFAILED after ${elapsed}s: ${err.message}`);
    if (err.stack) console.log(err.stack.split("\n").slice(0, 5).join("\n"));
  }
}

main();
