import { EvidenceBundle } from "../shared/types";
import { llmClient } from "../providers/llm-client";
import { executeNodeSandbox, parseSandboxOutput } from "../sandbox/financial-calculator";

const BENCHMARK_TABLE = `| Sector          | Stage    | LTV ($)        | CAC ($)       | Gross Margin | Burn/mo     |
|-----------------|----------|----------------|---------------|--------------|-------------|
| B2B SaaS        | Seed     | 12,000–40,000  | 3,000–8,000   | 65–80%       | 80K–200K    |
| B2B SaaS        | Series A | 40,000–120,000 | 8,000–25,000  | 68–82%       | 300K–800K   |
| B2C Consumer    | Seed     | 200–1,200      | 30–150        | 40–65%       | 50K–150K    |
| Marketplace     | Seed     | 800–4,000      | 80–400        | 55–70%       | 100K–250K   |
| Developer Tools | Seed     | 8,000–30,000   | 2,000–6,000   | 70–85%       | 60K–180K    |
| Fintech         | Series A | 1,500–8,000    | 200–600       | 45–65%       | 400K–1M     |`;

export async function runFinancialModeling(
  entityName: string,
  industry: string,
  evidence: EvidenceBundle,
  tempId?: string,
  context?: string
): Promise<{ variables: Record<string, string>; sandboxOutput: string }> {
  const prompt = `You are Agent-2, a financial modeling agent. Select benchmarks and extract variables.

ENTITY: ${entityName} | Industry: ${industry}

EVIDENCE CLAIMS:
${evidence.claims.map(c => `${c.fieldPath}: ${c.claim} (confidence: ${c.confidence.toFixed(2)})`).join("\n")}

${context ? `ADDITIONAL CONTEXT FROM USER:\n${context}\n` : ""}BENCHMARK TABLE:
${BENCHMARK_TABLE}

Output ONLY:
SELECTED_BENCHMARK_ROW: [row name]
SELECTION_REASON: [one sentence]

LTV: [integer] | BASIS: [DOSSIER_FACT or ESTIMATE]
CAC: [integer] | BASIS: [DOSSIER_FACT or ESTIMATE]
GROSS_MARGIN_PCT: [integer 0-100] | BASIS: [DOSSIER_FACT or ESTIMATE]
MONTHLY_BURN_USD: [integer] | BASIS: [DOSSIER_FACT or ESTIMATE]
TOTAL_FUNDING_RAISED: [integer] | BASIS: [DOSSIER_FACT or ESTIMATE]
TAM_USD_BILLIONS: [integer] | BASIS: [cite fact or INDUSTRY_ESTIMATE]`;

  const response = await llmClient.call({
    userPrompt: prompt,
    systemPrompt: "You are Agent-2, financial modeling analyst. Output only the structured variable block.",
    temperature: 0.2,
    maxTokens: 800,
    tempId
  });

  const ltvMatch = response.match(/LTV:\s*(\d+)/i);
  const cacMatch = response.match(/CAC:\s*(\d+)/i);
  const grossMarginMatch = response.match(/GROSS_MARGIN_PCT:\s*(\d+)/i);
  const burnMatch = response.match(/MONTHLY_BURN_USD:\s*(\d+)/i);
  const fundingMatch = response.match(/TOTAL_FUNDING_RAISED:\s*(\d+)/i);
  const tamMatch = response.match(/TAM_USD_BILLIONS:\s*(\d+)/i);

  const ltv = ltvMatch ? parseInt(ltvMatch[1]) : 15000;
  const cac = cacMatch ? parseInt(cacMatch[1]) : 4000;
  const grossMargin = grossMarginMatch ? parseInt(grossMarginMatch[1]) : 75;
  const monthlyBurn = burnMatch ? parseInt(burnMatch[1]) : 80000;
  const totalFunding = fundingMatch ? parseInt(fundingMatch[1]) : 2000000;
  const tam = tamMatch ? parseInt(tamMatch[1]) : 10;

  const sandboxCode = `
const LTV = ${ltv};
const CAC = ${cac};
const GROSS_MARGIN_PCT = ${grossMargin};
const MONTHLY_BURN_USD = ${monthlyBurn};
const TOTAL_FUNDING = ${totalFunding};
const TAM = ${tam};

const payback_months = Math.round(CAC / (LTV / 36));
const runway_months = Math.round(TOTAL_FUNDING / MONTHLY_BURN_USD);
const ltv_cac_ratio = Math.round(LTV / CAC);
const sam_penetration = 0.3;
const sam = TAM * sam_penetration;
const som_capture = 0.1;
const som = sam * som_capture;

console.log('LTV_CAC_RATIO: ' + ltv_cac_ratio);
console.log('PAYBACK_MONTHS: ' + payback_months);
console.log('RUNWAY_MONTHS: ' + runway_months);
console.log('TAM_USD_BILLIONS: ' + Math.round(TAM));
console.log('SAM_USD_BILLIONS: ' + Math.round(sam));
console.log('SOM_USD_MILLIONS: ' + Math.round(som * 1000));
console.log('GROSS_MARGIN_PCT: ' + Math.round(GROSS_MARGIN_PCT));
console.log('MONTHLY_BURN_USD: ' + Math.round(MONTHLY_BURN_USD));
`;

  const sandboxStdout = executeNodeSandbox(sandboxCode);
  const sandboxVars = parseSandboxOutput(sandboxStdout);

  return {
    variables: sandboxVars,
    sandboxOutput: sandboxStdout
  };
}