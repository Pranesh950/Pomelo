import path from "path";
import fs from "fs";
import { execSync } from "child_process";

export function executeNodeSandbox(code: string): string {
  try {
    let cleanCode = code.trim();
    const match = cleanCode.match(/```(?:js|javascript)?\s*([\s\S]*?)\s*```/i);
    if (match && match[1]) {
      cleanCode = match[1].trim();
    }

    if (/process|require|fs\.|global\.|eval\(|import\s|module\.|exports\.|window\.|document\./i.test(cleanCode)) {
      return "Security Error: Prohibited system keyword detected.";
    }

    const tempFile = path.join(process.cwd(), `sandbox_${Date.now()}_${Math.floor(Math.random() * 1000)}.js`);
    fs.writeFileSync(tempFile, cleanCode, "utf-8");

    let stdout = "";
    try {
      stdout = execSync(`node "${tempFile}"`, {
        timeout: 5000,
        encoding: "utf-8"
      });
    } finally {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }
    return stdout;
  } catch (err: any) {
    return `Runtime Sandbox Error: ${err.message}`;
  }
}

export function parseSandboxOutput(stdout: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = stdout.split("\n");
  for (const line of lines) {
    const match = line.trim().match(/^([A-Z0-9_]+):\s*(.*)$/);
    if (match && match[1]) {
      result[match[1]] = match[2].trim();
    }
  }
  return result;
}

export function calculateUnitEconomics(input: {
  ltv: number;
  cac: number;
  grossMargin: number;
  monthlyBurn: number;
  totalFunding: number;
  tam: number;
}): Record<string, number> {
  const ltcacRatio = input.ltv / input.cac;
  const paybackMonths = Math.round(input.cac / (input.ltv / 36));
  const runwayMonths = Math.round(input.totalFunding / input.monthlyBurn);
  const sam = input.tam * 0.3;
  const som = sam * 0.1;

  return {
    LTV_CAC_RATIO: Math.round(ltcacRatio * 10) / 10,
    PAYBACK_MONTHS: paybackMonths,
    RUNWAY_MONTHS: runwayMonths,
    TAM_USD_BILLIONS: Math.round(input.tam),
    SAM_USD_BILLIONS: Math.round(sam),
    SOM_USD_MILLIONS: Math.round(som * 1000),
    GROSS_MARGIN_PCT: input.grossMargin,
    MONTHLY_BURN_USD: input.monthlyBurn
  };
}