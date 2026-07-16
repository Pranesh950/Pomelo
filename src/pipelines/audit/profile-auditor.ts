import { Startup, StartupProfile } from "../../types";
import { AuditEntry, AuditResult } from "../shared/types";
import { isEmptyOrPlaceholder } from "../schema/sanitizer";
import { FRESHNESS_THRESHOLDS } from "../shared/constants";

function getNested(obj: any, path: string): any {
  return path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, obj);
}

function isArraySparse(arr: any[], minLength: number = 3): boolean {
  return Array.isArray(arr) && arr.length > 0 && arr.length < minLength;
}

function isObjectPartial(obj: any): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const values = Object.values(obj);
  const filled = values.filter(v => !isEmptyOrPlaceholder(v)).length;
  return filled > 0 && filled < values.length;
}

function checkStaleness(value: any, thresholdDays: number): boolean {
  if (!value) return false;
  if (Array.isArray(value)) {
    return value.every(item => {
      if (!item.date) return true;
      const date = new Date(item.date);
      return isNaN(date.getTime()) || (Date.now() - date.getTime()) > thresholdDays * 24 * 60 * 60 * 1000;
    });
  }
  return false;
}

const PROFILE_FIELDS: { section: string; path: string; minArrayLength?: number; stalenessThreshold?: number }[] = [
  { section: "Stage", path: "profile.header.stage" },
  { section: "Employee Count", path: "profile.header.employeeCount" },
  { section: "HQ Location", path: "profile.header.hq" },
  { section: "The Take", path: "profile.theTake" },
  { section: "About", path: "profile.about" },
  { section: "Quick Stats", path: "profile.quickStats", minArrayLength: 4 },
  { section: "Funding Rounds", path: "profile.fundingRounds", minArrayLength: 3, stalenessThreshold: FRESHNESS_THRESHOLDS.fundingRounds },
  { section: "Valuation History", path: "profile.valuationHistory", minArrayLength: 2 },
  { section: "Key Financial Metrics", path: "profile.keyFinancialMetrics" },
  { section: "Revenue Status", path: "profile.revenueStatus" },
  { section: "Cap Table Summary", path: "profile.capTableSummary", minArrayLength: 3 },
  { section: "Investor Cards", path: "profile.investorCards", minArrayLength: 3 },
  { section: "Notable Angels", path: "profile.notableAngels", minArrayLength: 3 },
  { section: "Products", path: "profile.products", minArrayLength: 3 },
  { section: "Pricing Model", path: "profile.pricingModel" },
  { section: "Tech Stack", path: "profile.techStack", minArrayLength: 3 },
  { section: "Proprietary Tech", path: "profile.proprietaryTech", minArrayLength: 2 },
  { section: "Core IP", path: "profile.coreIP" },
  { section: "Differentiation Flags", path: "profile.differentiationFlags" },
  { section: "Market Size", path: "profile.marketSize" },
  { section: "Market Drivers", path: "profile.marketDrivers", minArrayLength: 3 },
  { section: "Competitive Matrix", path: "profile.competitiveMatrix", minArrayLength: 4 },
  { section: "Risk Register", path: "profile.riskRegister", minArrayLength: 3 },
  { section: "Regulatory Environment", path: "profile.regulatoryEnvironment" },
  { section: "Leadership", path: "profile.leadership", minArrayLength: 3 },
  { section: "Board of Directors", path: "profile.boardOfDirectors", minArrayLength: 2 },
  { section: "Key Hires/Departures", path: "profile.keyHiresDepartures" },
  { section: "GTM Motion", path: "profile.gtmMotion" },
  { section: "Target Customer Segments", path: "profile.targetCustomerSegments", minArrayLength: 3 },
  { section: "Distribution Channels", path: "profile.distributionChannels", minArrayLength: 3 },
  { section: "Sales Cycle Signal", path: "profile.salesCycleSignal" },
  { section: "Known Customers", path: "profile.knownCustomers", minArrayLength: 3 },
  { section: "Partnership Ecosystem", path: "profile.partnershipEcosystem", minArrayLength: 3 },
  { section: "Timeline", path: "profile.timeline", minArrayLength: 3, stalenessThreshold: FRESHNESS_THRESHOLDS.timeline },
  { section: "News", path: "profile.news", minArrayLength: 3, stalenessThreshold: FRESHNESS_THRESHOLDS.news },
  { section: "Latest Signal", path: "profile.latestSignal", minArrayLength: 2, stalenessThreshold: FRESHNESS_THRESHOLDS.latestSignal },
  { section: "Sources", path: "profile.sources", minArrayLength: 10 },
  { section: "Jobs URL", path: "profile.jobs" },
  { section: "Integration Ecosystem", path: "profile.integrationEcosystem", minArrayLength: 3 },
];

const TOP_LEVEL_FIELDS: { section: string; path: string }[] = [
  { section: "Tagline", path: "tagline" },
  { section: "Elevator Pitch", path: "elevatorPitch" },
  { section: "Founders", path: "founders" },
  { section: "Founded Year", path: "foundedYear" },
  { section: "Location", path: "location" },
];

export function auditProfile(startup: Startup): AuditResult {
  const profile = startup.profile || {};
  const missing: AuditEntry[] = [];
  const sparse: AuditEntry[] = [];
  const partial: AuditEntry[] = [];
  const stale: AuditEntry[] = [];
  
  for (const field of PROFILE_FIELDS) {
    const value = getNested(profile, field.path);
    
    if (isEmptyOrPlaceholder(value)) {
      missing.push({ section: field.section, path: field.path, status: "missing", detail: "Empty or not provided" });
    } else if (field.minArrayLength && isArraySparse(value, field.minArrayLength)) {
      sparse.push({ section: field.section, path: field.path, status: "sparse", detail: `Only ${value.length} entries (aim for ${field.minArrayLength}+)` });
    } else if (isObjectPartial(value)) {
      const filled = Object.values(value).filter(v => !isEmptyOrPlaceholder(v)).length;
      const total = Object.keys(value).length;
      partial.push({ section: field.section, path: field.path, status: "partial", detail: `${filled}/${total} sub-fields filled` });
    }
    
    if (field.stalenessThreshold && checkStaleness(value, field.stalenessThreshold)) {
      stale.push({ section: field.section, path: field.path, status: "stale", detail: `Data older than ${field.stalenessThreshold} days` });
    }
  }
  
  for (const field of TOP_LEVEL_FIELDS) {
    const value = getNested(startup, field.path);
    if (isEmptyOrPlaceholder(value) || 
        (typeof value === "string" && (value.includes("innovative startup specialized in") || value.includes("Create a realistic background")))) {
      missing.push({ section: field.section, path: field.path, status: "missing", detail: "Empty or generic placeholder" });
    }
  }
  
  if (startup.lastUpdated) {
    const lastUpdated = new Date(startup.lastUpdated);
    if (Date.now() - lastUpdated.getTime() > FRESHNESS_THRESHOLDS.profileAge * 24 * 60 * 60 * 1000) {
      const months = Math.round((Date.now() - lastUpdated.getTime()) / (30 * 24 * 60 * 60 * 1000));
      stale.push({ section: "Last Updated", path: "lastUpdated", status: "stale", detail: `Profile last updated ${months} months ago` });
    }
  }
  
  const all = [...missing, ...sparse, ...partial, ...stale];
  return { missing, sparse, partial, stale, all };
}