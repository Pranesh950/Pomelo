import dotenv from "dotenv";
dotenv.config();

const { runWritePipeline } = await import("../src/pipelines/write-pipeline");

console.log("Running write pipeline for: Cohesion\n");
const start = Date.now();

try {
  const result = await runWritePipeline({
    name: "Cohesion",
    industry: "Fintech",
    tagline: "AI agents that automate research for institutional investors",
    elevatorPitch: "Cohesion builds AI agents that track earnings, news, and datasets for investors",
    websiteUrl: "https://cohesionplatform.com",
    context: "Y Combinator S2026 startup based in NYC. Founders: Devon Krapcho (ex-hedge fund analyst), Matthew McBrien, Matt Munns (ex-T. Rowe Price). 3 employees.",
    location: "New York City, NY",
    tempId: "cohesion_test_" + Date.now(),
  });

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const quality = result.profileQuality?.toFixed(2) ?? "?";
  console.log(`\nDone in ${elapsed}s | quality=${quality} | id=${result.startup.id}`);
  console.log(`Profile keys: ${Object.keys(result.startup.profile).join(", ")}`);
  console.log(`Agent logs: ${result.agentLogs.length} entries`);

  const failedAgents = result.agentLogs.filter(l => l.message?.includes("failed after retries") || l.message?.includes("failed — sections"));
  if (failedAgents.length > 0) {
    console.log(`\nFAILED AGENTS:`);
    for (const f of failedAgents) {
      console.log(`  ${f.agent}: ${f.message.substring(0, 120)}`);
    }
  }

  const gatesLog = result.agentLogs.find(l => l.agent === "Quality Gates");
  if (gatesLog) {
    const msg = gatesLog.message;
    console.log(`\nQuality Gates: ${msg.substring(0, 200)}...`);
    console.log(`Score: ${gatesLog.metadata?.score ?? "?"}`);
  }
} catch (err) {
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\nFAILED after ${elapsed}s: ${err.message}`);
  if (err.stack) console.log(err.stack.split("\n").slice(0, 5).join("\n"));
}
