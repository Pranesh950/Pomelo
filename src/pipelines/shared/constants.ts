export const PLACEHOLDER_STRINGS = new Set([
  "", "—", "-", "n/a", "na", "tbd", "to be determined", "unknown",
  "undisclosed", "not disclosed", "not_found", "notfound", "none",
  "null", "no company description available.", "no editorial verdict available.",
  "no public revenue disclosed", "not available", "no editorial verdict",
  "no description available", "metric", "product", "competitor", "executive",
  "general", "milestone", "news article", "not specified",
  "innovative startup specialized in", "create a realistic background",
  "no information available", "no data available"
]);

export const URL_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^https?:\/\/(www\.)?linkedin\.com\/search\/results\/people\//i,
  /^https?:\/\/(www\.)?google\.com\/search\?/i,
  /^https?:\/\/(www\.)?example\.com\//i,
  /^https?:\/\/linkedin\.com\/search\//i,
];

export const QUALITY_WEIGHTED_FIELDS: { path: string; weight: number }[] = [
  { path: "theTake", weight: 3 },
  { path: "about", weight: 3 },
  { path: "header.stage", weight: 2 },
  { path: "header.hq", weight: 1 },
  { path: "header.employeeCount", weight: 1 },
  { path: "header.foundedYear", weight: 1 },
  { path: "quickStats", weight: 3 },
  { path: "fundingRounds", weight: 4 },
  { path: "keyFinancialMetrics", weight: 3 },
  { path: "revenueStatus", weight: 2 },
  { path: "products", weight: 4 },
  { path: "competitiveMatrix", weight: 3 },
  { path: "leadership", weight: 3 },
  { path: "marketSize", weight: 2 },
  { path: "timeline", weight: 2 },
  { path: "news", weight: 3 },
  { path: "sources", weight: 2 },
  { path: "techStack", weight: 1 },
  { path: "pricingModel", weight: 1 },
  { path: "gtmMotion", weight: 1 },
  { path: "knownCustomers", weight: 2 },
  { path: "riskRegister", weight: 1 },
  { path: "differentiationFlags", weight: 1 },
  { path: "proprietaryTech", weight: 1 },
  { path: "targetCustomerSegments", weight: 1 },
  { path: "partnershipEcosystem", weight: 1 },
  { path: "latestSignal", weight: 2 },
  { path: "investorCards", weight: 2 },
  { path: "integrationEcosystem", weight: 1 },
];

export const FRESHNESS_THRESHOLDS = {
  news: 90,
  latestSignal: 90,
  timeline: 180,
  fundingRounds: 540,
  profileAge: 90,
};

export const MIN_ARRAY_ENTRIES = 3;
export const MIN_SOURCES = 10;
export const MIN_VERIFIED_CLAIMS = 15;