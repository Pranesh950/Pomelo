import { StartupProfile } from "../../types";
import { EvidenceBundle, EvidenceClaim } from "../shared/types";
import { computeQualityScore, getMissingFields } from "./scorer";
import { MIN_VERIFIED_CLAIMS, MIN_SOURCES, MIN_ARRAY_ENTRIES } from "../shared/constants";
import { isPlaceholderUrl, isEmptyOrPlaceholder } from "../schema/sanitizer";

interface GateResult {
  name: string;
  passed: boolean;
  message: string;
  blocking: boolean;
}

export interface QualityGateReport {
  passed: boolean;
  blockingFailures: GateResult[];
  warnings: GateResult[];
  score: number;
}

function hasPlaceholderUrls(profile: StartupProfile): boolean {
  const check = (obj: any): boolean => {
    if (!obj || typeof obj !== "object") return false;
    if (Array.isArray(obj)) return obj.some(check);
    for (const [, v] of Object.entries(obj)) {
      if (typeof v === "string" && isPlaceholderUrl(v)) return true;
      if (check(v)) return true;
    }
    return false;
  };
  return check(profile);
}

function hasRecentNews(profile: StartupProfile, days: number): boolean {
  if (!profile.news || !Array.isArray(profile.news)) return false;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return profile.news.some(n => n.date && new Date(n.date).getTime() > cutoff);
}

function coverageRatio(profile: StartupProfile, evidence: EvidenceBundle): number {
  const requiredPaths = [
    "header.stage", "header.hq", "header.foundedYear", "header.employeeCount",
    "theTake", "about", "fundingRounds", "products", "competitiveMatrix",
    "leadership", "marketSize", "timeline", "news", "sources"
  ];
  
  let covered = 0;
  for (const path of requiredPaths) {
    const claims = evidence.claims.filter(c => c.fieldPath === path || c.fieldPath.startsWith(path + "."));
    if (claims.some(c => c.status === "verified")) covered++;
  }
  return requiredPaths.length > 0 ? covered / requiredPaths.length : 0;
}

const BLOCKING_GATES = [
  {
    name: "schema-complete",
    check: (profile: StartupProfile) => {
      const coreFields = [
        "header.name", "header.website", "header.hq",
        "theTake", "about", "products", "leadership", "sources"
      ];
      const missing = coreFields.filter(path => {
        const val = path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, profile);
        const isEmptyOrPlaceholder = (v: any): boolean => {
          if (v === null || v === undefined) return true;
          if (typeof v === "string") return v.trim() === "" || ["", "—", "-", "n/a", "na", "tbd", "unknown", "undisclosed"].includes(v.trim().toLowerCase());
          if (Array.isArray(v)) return v.length === 0 || v.every(isEmptyOrPlaceholder);
          if (typeof v === "object") return Object.values(v).every(isEmptyOrPlaceholder);
          return false;
        };
        return isEmptyOrPlaceholder(val);
      });
      return { passed: missing.length === 0, message: missing.length ? `Missing required core fields: ${missing.join(", ")}` : "All required core fields present" };
    },
    blocking: true
  },
  {
    name: "array-minimums",
    check: (profile: StartupProfile) => {
      const coreArrayFields = ["products", "leadership", "sources"];
      const empty = coreArrayFields.filter(f => {
        const arr = (profile as any)[f];
        return !Array.isArray(arr) || arr.length === 0;
      });
      return { passed: empty.length === 0, message: empty.length ? `Core arrays are empty: ${empty.join(", ")}` : "All core arrays populated" };
    },
    blocking: true
  },
  {
    name: "no-placeholder-urls",
    check: (profile: StartupProfile) => {
      const hasPlaceholders = hasPlaceholderUrls(profile);
      return { passed: !hasPlaceholders, message: hasPlaceholders ? "Profile contains placeholder URLs" : "No placeholder URLs" };
    },
    blocking: true
  },
  {
    name: "min-verified-claims",
    check: (profile: StartupProfile, evidence: EvidenceBundle) => {
      const verified = evidence.claims.filter(c => c.status === "verified").length;
      return { passed: verified >= 3, message: `${verified}/3 verified claims (target: 15)` };
    },
    blocking: true
  },
  {
    name: "min-sources",
    check: (profile: StartupProfile, evidence: EvidenceBundle) => {
      const uniqueSources = new Set(evidence.claims.flatMap(c => c.sources.map(s => s.url))).size;
      return { passed: uniqueSources >= 2, message: `${uniqueSources}/2 unique sources (target: 10)` };
    },
    blocking: true
  }
];

const WARNING_GATES = [
  {
    name: "full-schema-coverage",
    check: (profile: StartupProfile) => {
      const missing = getMissingFields(profile);
      return { passed: missing.length === 0, message: missing.length ? `Missing non-core fields: ${missing.slice(0, 5).join(", ")}` : "Full schema populated" };
    },
    blocking: false
  },
  {
    name: "rich-array-entries",
    check: (profile: StartupProfile) => {
      const arrayFields = [
        "fundingRounds", "products", "competitiveMatrix", "leadership",
        "news", "timeline", "quickStats", "techStack", "marketDrivers"
      ];
      const short = arrayFields.filter(f => {
        const arr = (profile as any)[f];
        return Array.isArray(arr) && arr.length > 0 && arr.length < 3;
      });
      return { passed: short.length === 0, message: short.length ? `Arrays with sparse entries (<3): ${short.join(", ")}` : "All arrays have 3+ entries or are empty" };
    },
    blocking: false
  },
  {
    name: "target-verified-claims",
    check: (profile: StartupProfile, evidence: EvidenceBundle) => {
      const verified = evidence.claims.filter(c => c.status === "verified").length;
      return { passed: verified >= MIN_VERIFIED_CLAIMS, message: `${verified}/${MIN_VERIFIED_CLAIMS} verified claims` };
    },
    blocking: false
  },
  {
    name: "target-sources",
    check: (profile: StartupProfile, evidence: EvidenceBundle) => {
      const uniqueSources = new Set(evidence.claims.flatMap(c => c.sources.map(s => s.url))).size;
      return { passed: uniqueSources >= MIN_SOURCES, message: `${uniqueSources}/${MIN_SOURCES} unique sources` };
    },
    blocking: false
  },
  {
    name: "recency",
    check: (profile: StartupProfile) => {
      const recent = hasRecentNews(profile, 90);
      return { passed: recent, message: recent ? "Recent news present" : "No news in last 90 days" };
    },
    blocking: false
  },
  {
    name: "claim-coverage",
    check: (profile: StartupProfile, evidence: EvidenceBundle) => {
      const coverage = coverageRatio(profile, evidence);
      return { passed: coverage > 0.7, message: `Claim coverage: ${Math.round(coverage * 100)}%` };
    },
    blocking: false
  }
];

export function runQualityGates(profile: StartupProfile, evidence: EvidenceBundle): QualityGateReport {
  const results: GateResult[] = [];
  
  for (const gate of BLOCKING_GATES) {
    const { passed, message } = gate.check(profile, evidence);
    results.push({ name: gate.name, passed, message, blocking: gate.blocking });
  }
  
  for (const gate of WARNING_GATES) {
    const { passed, message } = gate.check(profile, evidence);
    results.push({ name: gate.name, passed, message, blocking: gate.blocking });
  }
  
  const blockingFailures = results.filter(r => r.blocking && !r.passed);
  const warnings = results.filter(r => !r.blocking && !r.passed);
  
  return {
    passed: blockingFailures.length === 0,
    blockingFailures,
    warnings,
    score: computeQualityScore(profile)
  };
}

export function getMissingCoreFields(profile: StartupProfile): string[] {
  const coreFields = [
    "header.name",
    "header.website",
    "header.hq",
    "theTake",
    "about",
    "products",
    "leadership",
    "sources"
  ];
  
  const missing: string[] = [];
  for (const path of coreFields) {
    const val = path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, profile);
    if (isEmptyOrPlaceholder(val)) {
      missing.push(path);
    }
  }
  
  return missing;
}

export function formatGateReport(report: QualityGateReport): string {
  const lines = [`Quality Gates: ${report.passed ? "PASSED" : "FAILED"} (Score: ${report.score})`];
  
  if (report.blockingFailures.length > 0) {
    lines.push("\n❌ BLOCKING FAILURES:");
    for (const f of report.blockingFailures) lines.push(`  - ${f.name}: ${f.message}`);
  }
  
  if (report.warnings.length > 0) {
    lines.push("\n⚠️ WARNINGS:");
    for (const w of report.warnings) lines.push(`  - ${w.name}: ${w.message}`);
  }
  
  return lines.join("\n");
}