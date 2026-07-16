import { Startup, StartupProfile } from "../../types";
import { FreshnessEntry, FreshnessResult } from "../shared/types";
import { isEmptyOrPlaceholder } from "../schema/sanitizer";
import { FRESHNESS_THRESHOLDS } from "../shared/constants";

function getNested(obj: any, path: string): any {
  return path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, obj);
}

function checkFieldStaleness(value: any, thresholdDays: number): boolean {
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

const ALL_FIELDS: { section: string; path: string; stalenessThreshold?: number }[] = [
  { section: "News", path: "profile.news", stalenessThreshold: FRESHNESS_THRESHOLDS.news },
  { section: "Timeline", path: "profile.timeline", stalenessThreshold: FRESHNESS_THRESHOLDS.timeline },
  { section: "Latest Signal", path: "profile.latestSignal", stalenessThreshold: FRESHNESS_THRESHOLDS.latestSignal },
  { section: "Funding Rounds", path: "profile.fundingRounds", stalenessThreshold: FRESHNESS_THRESHOLDS.fundingRounds },
  { section: "Leadership", path: "profile.leadership" },
  { section: "Board of Directors", path: "profile.boardOfDirectors" },
  { section: "Key Hires/Departures", path: "profile.keyHiresDepartures" },
  { section: "Products", path: "profile.products" },
  { section: "Tech Stack", path: "profile.techStack" },
  { section: "Proprietary Tech", path: "profile.proprietaryTech" },
  { section: "Core IP", path: "profile.coreIP" },
  { section: "Pricing Model", path: "profile.pricingModel" },
  { section: "Market Size", path: "profile.marketSize" },
  { section: "Market Drivers", path: "profile.marketDrivers" },
  { section: "Competitive Matrix", path: "profile.competitiveMatrix" },
  { section: "Risk Register", path: "profile.riskRegister" },
  { section: "Regulatory Environment", path: "profile.regulatoryEnvironment" },
  { section: "Known Customers", path: "profile.knownCustomers" },
  { section: "Sales Cycle Signal", path: "profile.salesCycleSignal" },
  { section: "Target Customer Segments", path: "profile.targetCustomerSegments" },
  { section: "Integration Ecosystem", path: "profile.integrationEcosystem" },
  { section: "Jobs URL", path: "profile.jobs" },
  { section: "The Take", path: "profile.theTake" },
  { section: "About", path: "profile.about" },
  { section: "Stage", path: "profile.header.stage" },
  { section: "Employee Count", path: "profile.header.employeeCount" },
  { section: "HQ", path: "profile.header.hq" },
  { section: "Key Financial Metrics", path: "profile.keyFinancialMetrics" },
  { section: "Revenue Status", path: "profile.revenueStatus" },
];

const TOP_LEVEL_FIELDS: { section: string; path: string }[] = [
  { section: "Tagline", path: "tagline" },
  { section: "Elevator Pitch", path: "elevatorPitch" },
  { section: "Founders", path: "founders" },
  { section: "Founded Year", path: "foundedYear" },
  { section: "Location", path: "location" },
];

export function auditFreshness(startup: Startup): FreshnessResult {
  const profile = startup.profile || {};
  const stale: FreshnessEntry[] = [];
  const missing: FreshnessEntry[] = [];
  
  if (startup.lastUpdated) {
    const lastUpdated = new Date(startup.lastUpdated);
    if (Date.now() - lastUpdated.getTime() > FRESHNESS_THRESHOLDS.profileAge * 24 * 60 * 60 * 1000) {
      const months = Math.round((Date.now() - lastUpdated.getTime()) / (30 * 24 * 60 * 60 * 1000));
      stale.push({ section: "Profile Age", path: "lastUpdated", issue: "stale", detail: `Profile last updated ${months} months ago` });
    }
  } else {
    missing.push({ section: "Profile Age", path: "lastUpdated", issue: "missing", detail: "No last updated date" });
  }
  
  for (const field of ALL_FIELDS) {
    const base = field.path.startsWith("profile.") ? profile : startup;
    const value = getNested(base, field.path);
    
    if (isEmptyOrPlaceholder(value)) {
      missing.push({ section: field.section, path: field.path, issue: "missing", detail: "Empty or not provided" });
    } else if (field.stalenessThreshold && checkFieldStaleness(value, field.stalenessThreshold)) {
      stale.push({ section: field.section, path: field.path, issue: "stale", detail: `Data older than ${field.stalenessThreshold} days` });
    }
  }
  
  for (const field of TOP_LEVEL_FIELDS) {
    const value = getNested(startup, field.path);
    if (isEmptyOrPlaceholder(value) || 
        (typeof value === "string" && (value.includes("innovative startup specialized in") || value.includes("Create a realistic background")))) {
      missing.push({ section: field.section, path: field.path, issue: "missing", detail: "Empty or generic placeholder" });
    }
  }
  
  if (profile.quickStats && Array.isArray(profile.quickStats)) {
    const badStats = profile.quickStats.filter((qs: any) => {
      const v = (qs.value || "").trim();
      return v === "" || v === "Unknown" || v === "Undisclosed" || v === "NOT_FOUND" || v === "TBD" || v === "N/A";
    });
    if (badStats.length > 0) {
      missing.push({ section: "Quick Stats", path: "profile.quickStats", issue: "missing", detail: `${badStats.length} entries with placeholder values` });
    }
  }
  
  const all = [...stale, ...missing];
  return { stale, missing, all };
}