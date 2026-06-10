/**
 * Types defining a Startup and its detailed AI-generated profile for StartupWiki.
 */

export interface Startup {
  id: string; // slug-friendly URL or UUID
  name: string;
  industry: string;
  tagline: string;
  elevatorPitch: string;
  logoEmoji: string; // Emoji character representing the startup
  websiteUrl?: string;
  foundedYear: string;
  location: string;
  founders: string[];
  lastUpdated: string; // ISO datetime string
  profile: StartupProfile;
  agentLogs?: AgentLogEntry[];
  createdBy?: string;
  creatorEmail?: string;
  logoImage?: string; // data URL or uploaded image path for company logo
  bannerImage?: string; // data URL or uploaded image path for banner
}

export interface AgentLogEntry {
  type: "system" | "research" | "sandbox" | "debate" | "synthesis";
  agent: string;
  message: string;
  timestamp: string;
  metadata?: {
    query?: string;
    sources?: { title: string; url: string }[];
    code?: string;
    output?: string;
    expression?: string;
  };
}

export interface StartupProfile {
  summary: string; // A concise overview paragraph
  editorialSpotlight: {
    paragraphs: string[];
    verdict: string;
  };
  features: FeatureItem[];
  metrics: StartupMetric[]; // exactly 6 items
  swotAnalysis: SWOTAnalysis;
  bullCase: string[];
  bearCase: string[];
  competitors: CompetitorAnalysis[];
  timeline: Milestone[];
  team: TeamMember[];
  fundingRounds: FundingRound[];
  news: NewsArticle[];
  businessModel: BusinessModel; // kept for compatibility / backward stability
  marketSize?: MarketSizeInfo;
  unitEconomics?: UnitEconomicsInfo;
  riskMitigation?: RiskItem[];
  goToMarket?: GoToMarketInfo;
  capitalAllocation?: AllocationItem[];
  sources?: { title: string; url: string; type: string }[];
  
  founded_year_confidence?: string;
  founded_year_source?: string;
  founded_year_quote?: string;
  total_funding_confidence?: string;
  total_funding_source?: string;
  total_funding_quote?: string;
  founders_confidence?: string;
  founders_source?: string;
  founders_quote?: string;
  headquarters_confidence?: string;
  headquarters_source?: string;
  headquarters_quote?: string;
  revenue_model_confidence?: string;
  revenue_model_source?: string;
  revenue_model_quote?: string;
  jobs?: JobPosition[];
}

export interface JobPosition {
  title: string;
  department: string;
  location: string;
  salaryRange?: string;
  description: string;
  url?: string;
}

export interface MarketSizeInfo {
  tam: string;
  sam: string;
  som: string;
  cagr: string;
  growthDrivers: string[];
}

export interface UnitEconomicsInfo {
  expectedLtv: string;
  cac: string;
  paybackPeriodMonths: string;
  grossMarginPercent: string;
  monthlyBurnRate: string;
  runwayMonths: string;
}

export interface RiskItem {
  riskCategory: string; // e.g. "Technology", "Regulatory", "Execution"
  threatDescription: string;
  mitigationTactic: string;
}

export interface GoToMarketInfo {
  targetSegments: string[];
  channels: string[];
  salesCycle: string;
  description: string;
}

export interface AllocationItem {
  category: string; // e.g., "R&D", "Sales & Marketing", "Operations"
  percentage: string; // e.g., "40%"
  details: string;
}

export interface FeatureItem {
  name: string;
  description: string;
}

export interface StartupMetric {
  label: string; // e.g., "Funding Stage", "Valuation", "Team Size", "Founded", "Headquarters", "Major Backers"
  value: string;
  context?: string; // e.g. "(est.)" or "(approx)"
}

export interface SWOTAnalysis {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface CompetitorAnalysis {
  name: string;
  description: string;
  differentiation: string; // Strategic Differentiation
}

export interface Milestone {
  date: string; // e.g., "Jun 2024"
  event: string; // e.g., "Dream Machine goes viral"
  description: string; // Context copy
}

export interface TeamMember {
  name: string;
  role: string;
  bioSnippet: string;
  linkedinUrl?: string; // professional link
}

export interface FundingRound {
  roundName: string; // e.g. "Series A"
  amount: string; // e.g. "$12,000,000"
  date: string; // e.g. "Jan 2024"
  leadInvestors: string; // e.g. "Sequoia Capital"
}

export interface NewsArticle {
  headline: string;
  abstract: string;
  publisher: string;
  date: string;
  url?: string;
}

export interface BusinessModel {
  revenueStreams: string[];
  customerSegments: string[];
  pricingStrategy: string;
}

export interface PendingSubmission {
  id: string;
  name: string;
  industry: string;
  elevatorPitch: string;
  submittedBy: string;
  submitterEmail: string;
  status: "pending" | "approved" | "generating" | "completed" | "failed";
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  tempId?: string;
  error?: string;
  startupId?: string;
}

export interface StartupSubmission {
  name: string;
  industry: string;
  elevatorPitch: string;
}
