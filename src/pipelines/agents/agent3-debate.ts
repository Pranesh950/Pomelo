import { EvidenceBundle } from "../shared/types";
import { llmClient } from "../providers/llm-client";

export async function runVentureDebate(
  entityName: string,
  industry: string,
  evidence: EvidenceBundle,
  financialVars: Record<string, string>,
  tempId?: string,
  context?: string
): Promise<{ bullThesis: string; bearThesis: string }> {
  const contextBlock = context ? `\nCONTEXT FROM USER: ${context}\n` : "";
  const factSheet = `FACT SHEET:
${evidence.claims.map(c => `${c.fieldPath}: ${c.claim} (confidence: ${c.confidence.toFixed(2)})`).join("\n")}

SANDBOX METRICS:
- LTV/CAC Ratio: ${financialVars.LTV_CAC_RATIO || "Unknown"}
- Payback: ${financialVars.PAYBACK_MONTHS || "Unknown"} months
- Runway: ${financialVars.RUNWAY_MONTHS || "Unknown"} months
- Monthly Burn: $${financialVars.MONTHLY_BURN_USD || "Unknown"}
- Gross Margin: ${financialVars.GROSS_MARGIN_PCT || "Unknown"}%
- TAM: $${financialVars.TAM_USD_BILLIONS || "Unknown"}B${contextBlock}`;

  const [bullThesis, bearThesis] = await Promise.all([
    llmClient.call({
      userPrompt: `You are Agent-3A, the VC Growth Bull. Build thesis from facts only.\n\n${factSheet}\n\nStructure: 1. Moat 2. Scale flywheel 3. Market timing 4. Financial quality`,
      systemPrompt: "You are Agent-3A, VC Growth Bull. Argue high-conviction verified factors.",
      temperature: 0.6,
      maxTokens: 1000,
      tempId
    }),
    llmClient.call({
      userPrompt: `You are Agent-3B, the Venture Risk Bear. Find weakest points.\n\n${factSheet}\n\nStructure: 1. Data gaps as risk 2. Financial fragility 3. Competitive/regulatory risk 4. One existential question`,
      systemPrompt: "You are Agent-3B, Venture Risk Bear. Mount risk audits.",
      temperature: 0.6,
      maxTokens: 1000,
      tempId
    })
  ]);

  return { bullThesis, bearThesis };
}