import { StartupProfile } from "../../types";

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

export function isPlaceholderString(v: any): boolean {
  if (typeof v !== "string") return false;
  return PLACEHOLDER_STRINGS.has(v.trim().toLowerCase());
}

export function isPlaceholderUrl(v: any): boolean {
  if (typeof v !== "string") return false;
  const t = v.trim();
  if (!t) return true;
  if (isPlaceholderString(t)) return true;
  return URL_PLACEHOLDER_PATTERNS.some(p => p.test(t));
}

export function isEmptyOrPlaceholder(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t) return true;
    if (isPlaceholderString(t)) return true;
    return false;
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return true;
    return v.every(x => isEmptyOrPlaceholder(x));
  }
  if (typeof v === "object") {
    return Object.values(v).every(x => isEmptyOrPlaceholder(x));
  }
  if (typeof v === "number") return v === 0;
  return false;
}

export function safeStr(v: any): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  if (isPlaceholderString(t)) return null;
  return t;
}

export function safeUrl(v: any): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || isPlaceholderUrl(t)) return null;
  return t;
}

export function safeStrOr(v: any, fallback: string): string {
  const r = safeStr(v);
  return r === null ? fallback : r;
}

export function safeArrStr(a: any): string[] {
  if (!Array.isArray(a)) return [];
  return a.map(v => String(v ?? "")).filter(v => v && v.trim() !== "");
}

export function sanitizeStartupProfile(raw: any): StartupProfile {
  if (!raw || typeof raw !== "object") raw = {};
  
  const safeArr = (a: any): any[] => Array.isArray(a) ? a : [];
  const safeBool = (v: any, def: boolean = false): boolean => typeof v === "boolean" ? v : def;
  
  const clean = (obj: any): any => {
    if (obj === null || obj === undefined) return null;
    if (typeof obj === "string") {
      const t = obj.trim();
      if (!t || isPlaceholderString(t)) return null;
      return t;
    }
    if (Array.isArray(obj)) {
      const cleaned = obj.map(clean).filter(v => v !== null && v !== undefined && !(typeof v === "object" && Object.keys(v).length === 0));
      return cleaned.length > 0 ? cleaned : null;
    }
    if (typeof obj === "object") {
      const out: any = {};
      for (const [k, v] of Object.entries(obj)) {
        const cv = clean(v);
        if (cv !== null && cv !== undefined) out[k] = cv;
      }
      return Object.keys(out).length > 0 ? out : null;
    }
    return obj;
  };
  
  return clean(raw) as StartupProfile;
}

export function sanitizeTopLevelFields(startup: any): any {
  const result = { ...startup };
  
  if (result.tagline) result.tagline = safeStrOr(result.tagline, "");
  if (result.elevatorPitch) result.elevatorPitch = safeStrOr(result.elevatorPitch, "");
  if (result.foundedYear) result.foundedYear = safeStrOr(result.foundedYear, "");
  if (result.location) result.location = safeStrOr(result.location, "");
  if (result.websiteUrl) result.websiteUrl = safeUrl(result.websiteUrl) || "";
  if (result.logoEmoji) result.logoEmoji = safeStrOr(result.logoEmoji, "🚀");
  if (result.founders) result.founders = safeArrStr(result.founders);
  
  return result;
}