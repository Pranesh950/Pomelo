import type { Startup } from "../../../types";

export function buildWriteQueries(startup: { name: string; industry: string; websiteUrl?: string }): string[] {
  const { name, industry, websiteUrl } = startup;
  const queries = [
    `"${name}" company overview`,
    `"${name}" founders CEO team`,
    `"${name}" funding investors valuation`,
    `"${name}" products technology platform`,
    `"${name}" competitors market size`,
    `"${name}" news 2025 2026`,
    `"${name}" hiring jobs careers`,
  ];
  
  if (websiteUrl) {
    queries.push(`site:${new URL(websiteUrl).hostname} ${name}`);
  }
  
  return queries;
}

export function buildImproveQueries(audit: { missing: { section: string }[]; sparse: { section: string }[]; stale: { section: string }[] }, startup: Startup): string[] {
  const { name } = startup;
  const sections = [...audit.missing, ...audit.sparse, ...audit.stale];
  const queries: string[] = [];
  
  const sectionMap: Record<string, string[]> = {
    "Funding": [`"${name}" funding investors raised valuation`],
    "Investor": [`"${name}" investors venture capital`],
    "Leadership": [`"${name}" CEO founders executives team`],
    "Team": [`"${name}" executives leadership team`],
    "Product": [`"${name}" product features platform technology`],
    "Tech": [`"${name}" technology stack architecture`],
    "Market": [`"${name}" competitors market size customers`],
    "Competitive": [`"${name}" competitors alternatives`],
    "News": [`"${name}" news 2025 2026`],
    "Timeline": [`"${name}" milestone announcement 2025 2026`],
    "Financial": [`"${name}" revenue ARR valuation financials`],
    "Stage": [`"${name}" stage series employees headquarters`],
    "Quick Stats": [`"${name}" stage funding employees founded headquarters`],
    "Quick": [`"${name}" stage funding employees founded headquarters`],
    "Customer": [`"${name}" customers clients enterprises`],
    "GTM": [`"${name}" go-to-market strategy sales`],
    "Pricing": [`"${name}" pricing model`],
    "Revenue": [`"${name}" revenue ARR financials`],
    "Employee Count": [`"${name}" employees team size`],
    "HQ Location": [`"${name}" headquarters location`],
  };
  
  for (const entry of sections) {
    const sect = entry.section;
    const mapped = sectionMap[sect] || sectionMap[sect.split(" ")[0]];
    if (mapped) queries.push(...mapped);
  }
  
  if (audit.stale.length > 0) {
    queries.push(`"${name}" latest updates 2025 2026`);
  }
  
  return [...new Set(queries)].slice(0, 12);
}

export function buildFieldSpecificQueries(name: string, fields: string[]): string[] {
  const queries: string[] = [];
  const fieldMap: Record<string, string[]> = {
    "header.foundedYear": [`"${name}" founded year`],
    "header.hq": [`"${name}" headquarters location`],
    "header.employeeCount": [`"${name}" number of employees team size`],
    "header.stage": [`"${name}" funding stage series`],
    "theTake": [`"${name}" company overview summary`],
    "about": [`"${name}" about company description`],
    "quickStats": [`"${name}" key facts stage funding employees`],
    "fundingRounds": [`"${name}" funding round valuation`],
    "valuationHistory": [`"${name}" valuation history`],
    "keyFinancialMetrics": [`"${name}" revenue ARR financial metrics`],
    "revenueStatus": [`"${name}" revenue profitability`],
    "capTableSummary": [`"${name}" investors cap table`],
    "investorCards": [`"${name}" venture capital investors`],
    "notableAngels": [`"${name}" angel investors`],
    "products": [`"${name}" product platform features`],
    "pricingModel": [`"${name}" pricing model`],
    "techStack": [`"${name}" technology stack`],
    "proprietaryTech": [`"${name}" proprietary technology`],
    "coreIP": [`"${name}" patents intellectual property`],
    "differentiationFlags": [`"${name}" competitive differentiation`],
    "marketSize": [`"${name}" market size TAM`],
    "marketDrivers": [`"${name}" market trends drivers`],
    "competitiveMatrix": [`"${name}" competitors alternatives`],
    "riskRegister": [`"${name}" risks challenges`],
    "regulatoryEnvironment": [`"${name}" regulatory compliance`],
    "leadership": [`"${name}" CEO leadership team`],
    "boardOfDirectors": [`"${name}" board of directors`],
    "keyHiresDepartures": [`"${name}" hires departures executives`],
    "gtmMotion": [`"${name}" go-to-market strategy sales`],
    "targetCustomerSegments": [`"${name}" target customers segments`],
    "distributionChannels": [`"${name}" distribution channels`],
    "salesCycleSignal": [`"${name}" sales cycle deal size`],
    "knownCustomers": [`"${name}" customers clients`],
    "partnershipEcosystem": [`"${name}" partnerships integrations`],
    "timeline": [`"${name}" milestones timeline history`],
    "news": [`"${name}" latest news`],
    "latestSignal": [`"${name}" recent news updates`],
    "sources": [`"${name}" sources references`],
    "jobs": [`"${name}" careers jobs`],
    "integrationEcosystem": [`"${name}" integrations ecosystem`],
  };

  for (const field of fields) {
    const mapped = fieldMap[field];
    if (mapped) queries.push(...mapped);
  }

  return [...new Set(queries)].slice(0, 12);
}

export function buildUpdateQueries(freshness: { stale: { section: string }[]; missing: { section: string }[] }, startup: Startup): string[] {
  const { name } = startup;
  const sections = [...freshness.stale, ...freshness.missing];
  const queries: string[] = [];
  
  const sectionMap: Record<string, string[]> = {
    "News": [`"${name}" news 2025 2026 latest`],
    "Timeline": [`"${name}" announcement milestone 2025 2026`],
    "Funding": [`"${name}" funding round 2025 2026 investors`],
    "Leadership": [`"${name}" CEO executive changes 2025 2026`],
    "Product": [`"${name}" product launch features 2025 2026`],
    "Market": [`"${name}" market competitors 2025 2026`],
    "Stage": [`"${name}" stage employees valuation 2025 2026`],
    "Quick Stats": [`"${name}" stage funding employees 2025 2026`],
    "Quick": [`"${name}" stage funding employees 2025 2026`],
  };
  
  for (const entry of sections) {
    const sect = entry.section;
    const mapped = sectionMap[sect] || sectionMap[sect.split(" ")[0]];
    if (mapped) queries.push(...mapped);
  }
  
  queries.push(`"${name}" 2025 2026 latest developments`);
  queries.push(`"${name}" recent updates announcements`);
  
  return [...new Set(queries)].slice(0, 12);
}