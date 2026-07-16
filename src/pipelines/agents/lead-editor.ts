import type { StartupProfile, AgentLogEntry } from "../../types";
import type { AgentOutput } from "./domain-types";

const STAGE_ORDER: Record<string, number> = {
  "pre-seed": 0, "preseed": 0,
  "seed": 1,
  "series a": 2, "series-a": 2,
  "series b": 3, "series-b": 3,
  "series c": 4, "series-c": 4,
  "series d": 5, "series-d": 5,
  "series e": 6, "series-e": 6,
  "late stage": 7, "late-stage": 7, "growth": 7,
  "public": 8,
};

function parseStage(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (STAGE_ORDER[s] !== undefined) return s;
  if (s.includes("series a") || s.includes("series-a")) return "Series A";
  if (s.includes("series b") || s.includes("series-b")) return "Series B";
  if (s.includes("series c") || s.includes("series-c")) return "Series C";
  if (s.includes("series d") || s.includes("series-d")) return "Series D";
  if (s.includes("seed")) return "Seed";
  if (s.includes("pre-seed") || s.includes("preseed")) return "Pre-Seed";
  if (s.includes("late") || s.includes("growth")) return "Late Stage";
  if (s.includes("public")) return "Public";
  return raw;
}

function highestStageFromRounds(rounds: any[]): string | null {
  if (!rounds || rounds.length === 0) return null;
  let best = -1;
  let bestLabel = "";
  for (const r of rounds) {
    const label = parseStage(r.roundType || "");
    const rank = STAGE_ORDER[label.toLowerCase()] ?? -1;
    if (rank > best) {
      best = rank;
      bestLabel = label;
    }
  }
  return bestLabel || null;
}

function capitalizeStage(s: string): string {
  const lower = s.toLowerCase();
  const map: Record<string, string> = {
    "pre-seed": "Pre-Seed", "preseed": "Pre-Seed",
    "seed": "Seed",
    "series a": "Series A", "series-a": "Series A",
    "series b": "Series B", "series-b": "Series B",
    "series c": "Series C", "series-c": "Series C",
    "series d": "Series D", "series-d": "Series D",
    "series e": "Series E", "series-e": "Series E",
    "late stage": "Late Stage", "late-stage": "Late Stage", "growth": "Late Stage",
    "public": "Public",
  };
  return map[lower] || s;
}

export function mergeAgentOutputs(
  outputs: Record<string, AgentOutput | null>,
  entityName: string,
): { profile: Partial<StartupProfile>; sources: StartupProfile["sources"]; agentLogs: AgentLogEntry[] } {
  const profile: Record<string, any> = {};
  const seenSources = new Set<string>();
  const sources: StartupProfile["sources"] = [];
  const agentLogs: AgentLogEntry[] = [];

  for (const [agentName, output] of Object.entries(outputs)) {
    if (!output) {
      agentLogs.push({
        type: "system", agent: agentName,
        message: `${agentName} failed — sections will be empty`,
        timestamp: new Date().toISOString(),
      });
      continue;
    }

    for (const [key, value] of Object.entries(output.sections)) {
      if (value === null || value === undefined) continue;
      if (key === "sources") continue;
      if (Array.isArray(value) && value.length === 0) continue;
      if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).every(k => value[k] === null || value[k] === undefined || value[k] === "")) continue;

      if (typeof value === "object" && !Array.isArray(value) && typeof profile[key] === "object" && !Array.isArray(profile[key])) {
        profile[key] = { ...profile[key], ...value };
      } else {
        profile[key] = value;
      }
    }

    for (const s of output.sources) {
      if (s.url && !seenSources.has(s.url)) {
        seenSources.add(s.url);
        sources.push(s);
      }
    }

    agentLogs.push(...output.agentLog);
  }

  if (!profile.header) profile.header = { logo: "🚀", name: entityName, tagline: "", foundedYear: "", hq: "", employeeCount: "", website: "", stage: "" };
  if (!profile.theTake) profile.theTake = `${entityName} is an emerging company.`;
  if (!profile.about) profile.about = `${entityName} is an emerging company in the technology sector.`;
  if (!profile.quickStats) profile.quickStats = [];
  if (!profile.latestSignal) profile.latestSignal = [];
  if (!profile.fundingRounds) profile.fundingRounds = [];
  if (!profile.valuationHistory) profile.valuationHistory = [];
  if (!profile.keyFinancialMetrics) profile.keyFinancialMetrics = { grossMargin: "—", ltvCac: "—", paybackPeriod: "—", arr: "—", burnMultiple: "—", revenueGrowth: "—" };
  if (!profile.revenueStatus) profile.revenueStatus = { text: "No public revenue disclosed", sourced: false };
  if (!profile.capTableSummary) profile.capTableSummary = [];
  if (!profile.investorCards) profile.investorCards = [];
  if (!profile.roundByRound) profile.roundByRound = [];
  if (!profile.notableAngels) profile.notableAngels = [];
  if (!profile.products) profile.products = [];
  if (!profile.platforms) profile.platforms = [];
  if (!profile.pricingModel) profile.pricingModel = "Not disclosed";
  if (!profile.integrationEcosystem) profile.integrationEcosystem = [];
  if (!profile.techStack) profile.techStack = [];
  if (!profile.proprietaryTech) profile.proprietaryTech = [];
  if (!profile.coreIP) profile.coreIP = { patents: [], proprietarySystems: [], keyClaims: [], plainLanguageSummary: "" };
  if (!profile.differentiationFlags) profile.differentiationFlags = { technicallyNovel: [], commerciallyPositioned: [], summarySentence: "" };
  if (!profile.marketSize) profile.marketSize = { tam: "Not disclosed", sam: "Not disclosed", som: "Not disclosed", marketGrowthRate: "Not disclosed" };
  if (!profile.marketDrivers) profile.marketDrivers = [];
  if (!profile.competitiveMatrix) profile.competitiveMatrix = [];
  if (!profile.riskRegister) profile.riskRegister = [];
  if (!profile.regulatoryEnvironment) profile.regulatoryEnvironment = { relevantLaws: [], oversightBodies: [], pendingLegislation: [], notes: "", overallRisk: "Moderate" };
  if (!profile.leadership) profile.leadership = [];
  if (!profile.boardOfDirectors) profile.boardOfDirectors = [];
  if (!profile.keyHiresDepartures) profile.keyHiresDepartures = { notableHires: [], notableDepartures: [] };
  if (!profile.orgSizeByFunction) profile.orgSizeByFunction = [];
  if (!profile.gtmMotion) profile.gtmMotion = "Not disclosed";
  if (!profile.targetCustomerSegments) profile.targetCustomerSegments = [];
  if (!profile.distributionChannels) profile.distributionChannels = [];
  if (!profile.salesCycleSignal) profile.salesCycleSignal = { estimatedCycleLength: "—", dealSizeRange: "—", winRate: "—" };
  if (!profile.knownCustomers) profile.knownCustomers = [];
  if (!profile.partnershipEcosystem) profile.partnershipEcosystem = [];
  if (!profile.timeline) profile.timeline = [];
  if (!profile.news) profile.news = [];
  if (!profile.jobs) profile.jobs = "";

  const fundingRounds = profile.fundingRounds || [];
  const roundStage = highestStageFromRounds(fundingRounds);
  if (roundStage) {
    const currentStage = profile.header?.stage ? parseStage(profile.header.stage).toLowerCase() : "";
    const currentRank = STAGE_ORDER[currentStage] ?? -1;
    const roundRank = STAGE_ORDER[roundStage.toLowerCase()] ?? 0;
    if (roundRank > currentRank) {
      profile.header.stage = capitalizeStage(roundStage);
      profile.quickStats = (profile.quickStats || []).map((qs: any) =>
        qs.label?.toLowerCase().includes("stage")
          ? { ...qs, value: capitalizeStage(roundStage), verified: true }
          : qs,
      );
      if (!profile.quickStats.some((qs: any) => qs.label?.toLowerCase().includes("stage"))) {
        profile.quickStats.unshift({ label: "STAGE", value: capitalizeStage(roundStage), verified: true });
      }
      agentLogs.push({
        type: "synthesis", agent: "Lead Editor",
        message: `Reconciled stage: "${currentStage || "unknown"}" → "${capitalizeStage(roundStage)}" (from funding rounds)`,
        timestamp: new Date().toISOString(),
      });
    }
  }

  return { profile: profile as Partial<StartupProfile>, sources, agentLogs };
}
