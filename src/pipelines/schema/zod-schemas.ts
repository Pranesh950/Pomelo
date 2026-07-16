import { z } from "zod";

const nonEmptyString = z.string().min(1);

const urlSchema = z.string().refine(
  (val) => {
    if (!val || val.trim() === "") return false;
    const placeholderPatterns = [
      /^https?:\/\/(www\.)?linkedin\.com\/search\/results\/people\//i,
      /^https?:\/\/(www\.)?google\.com\/search\?/i,
      /^https?:\/\/(www\.)?example\.com\//i,
      /^https?:\/\/linkedin\.com\/search\//i,
    ];
    if (placeholderPatterns.some(p => p.test(val.trim()))) return false;
    try {
      new URL(val);
      return true;
    } catch {
      return false;
    }
  },
  { message: "Invalid or placeholder URL" }
);

const dateString = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "Invalid date format");

export const headerSchema = z.object({
  logo: nonEmptyString,
  name: nonEmptyString,
  tagline: nonEmptyString,
  foundedYear: nonEmptyString,
  hq: nonEmptyString,
  employeeCount: nonEmptyString,
  website: nonEmptyString,
  stage: nonEmptyString,
});

export const quickStatsSchema = z.array(z.object({
  label: nonEmptyString,
  value: nonEmptyString.refine(v => {
    const bad = ["", "Unknown", "Undisclosed", "NOT_FOUND", "TBD", "N/A"];
    return !bad.includes(v.trim());
  }, { message: "Cannot be placeholder" }),
  verified: z.boolean(),
})).min(1);

export const fundingRoundsSchema = z.array(z.object({
  date: z.string(),
  roundType: nonEmptyString,
  amount: nonEmptyString,
  leadInvestors: nonEmptyString,
  valuationAtRound: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  roundNotes: z.string().optional(),
})).min(1);

export const sourcesSchema = z.array(z.object({
  claim: nonEmptyString,
  sourceName: nonEmptyString,
  url: urlSchema.optional().or(z.literal("")),
  dateAccessed: dateString,
  verified: z.boolean(),
}));

export const leadershipSchema = z.array(z.object({
  name: nonEmptyString,
  title: nonEmptyString,
  initials: nonEmptyString,
  background: nonEmptyString,
  linkedInUrl: z.string().nullable(),
  tenure: z.string().optional(),
})).min(1);

export const productsSchema = z.array(z.object({
  name: nonEmptyString,
  description: nonEmptyString,
  category: nonEmptyString,
  deploymentStatus: nonEmptyString,
  longDescription: z.string().optional(),
  keySpecs: z.string().optional(),
  knownCustomers: z.array(z.string()).optional(),
  differentiators: z.string().optional(),
  plainEnglishExplanation: z.string().optional(),
})).min(1);

export const competitiveMatrixSchema = z.array(z.object({
  name: nonEmptyString,
  type: z.enum(["direct", "indirect"]),
  funding: z.string(),
  headcount: z.string().optional(),
  keyDifferentiator: nonEmptyString,
  moatSummary: nonEmptyString,
  plainLanguageMoat: z.string().optional(),
})).min(1);

export const newsSchema = z.array(z.object({
  headline: nonEmptyString,
  source: nonEmptyString,
  date: dateString,
  summary: nonEmptyString,
  url: z.string().nullable(),
  categories: z.array(z.string()).optional(),
  isUnverified: z.boolean().optional(),
  sentiment: z.string().optional(),
}));

export const timelineSchema = z.array(z.object({
  date: dateString,
  event: nonEmptyString,
  description: nonEmptyString,
  sourceUrl: z.string().nullable(),
  category: nonEmptyString.optional(),
  impact: z.string().optional(),
})).min(1);

export const profileSchema = z.object({
  header: headerSchema,
  theTake: nonEmptyString,
  quickStats: quickStatsSchema,
  about: nonEmptyString,
  sources: sourcesSchema,
  products: productsSchema,
  leadership: leadershipSchema,
  fundingRounds: fundingRoundsSchema,
  competitiveMatrix: competitiveMatrixSchema,
  news: newsSchema,
  timeline: timelineSchema,
});

export function validateProfile(data: any): { valid: boolean; errors: string[]; cleaned?: any } {
  try {
    const result = profileSchema.safeParse(data);
    if (!result.success) {
      const errors = result.error.errors.map(e => `${e.path.join(".")}: ${e.message}`);
      return { valid: false, errors };
    }
    return { valid: true, errors: [], cleaned: result.data };
  } catch (err: any) {
    return { valid: false, errors: [err.message] };
  }
}

export function quickValidate(data: any): boolean {
  return !!(
    data &&
    data.header?.name &&
    data.theTake &&
    Array.isArray(data.products) && data.products.length > 0 &&
    Array.isArray(data.leadership) && data.leadership.length > 0 &&
    Array.isArray(data.sources) && data.sources.length > 0
  );
}