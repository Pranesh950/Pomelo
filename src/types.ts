export interface Startup {
  id: string;
  name: string;
  industry: string;
  tagline: string;
  elevatorPitch: string;
  logoEmoji: string;
  websiteUrl?: string;
  foundedYear: string;
  location: string;
  founders: string[];
  lastUpdated: string;
  profile: StartupProfile;
  agentLogs?: AgentLogEntry[];
  createdBy?: string;
  creatorEmail?: string;
  visibility?: string;
  logoImage?: string;
  bannerImage?: string;
  bannerAttribution?: string;
  stars?: { [email: string]: string };
  profileQuality?: number;
  similarStartupIds?: string[];
}

export interface AgentLogEntry {
  type: string;
  agent: string;
  message: string;
  timestamp: string;
  metadata?: any;
}

export interface StartupProfile {
  header: {
    logo: string;
    name: string;
    tagline: string;
    foundedYear: string;
    hq: string;
    employeeCount: string;
    website: string;
    stage: string;
  };
  theTake: string;
  quickStats: Array<{ label: string; value: string; verified: boolean }>;
  about: string;
  latestSignal: Array<{ headline: string; abstract: string; publisher: string; date: string; url: string }>;

  fundingRounds: Array<{
    date: string;
    roundType: string;
    amount: string;
    leadInvestors: string;
    valuationAtRound: string;
    sourceUrl: string;
    roundNotes: string;
  }>;
  valuationHistory: Array<{ round: string; valuation: string; date: string; impliedGrowth: string }>;
  keyFinancialMetrics: { grossMargin: string; ltvCac: string; paybackPeriod: string; arr: string; burnMultiple: string; revenueGrowth: string };
  revenueStatus: { text: string; sourced: boolean; source?: string };
  capTableSummary: Array<{ investor: string; tier: string; notes: string; ownershipEstimate: string }>;

  investorCards: Array<{
    firmName: string;
    tier: string;
    roundsParticipated: string[];
    totalEstimatedCheck: string;
    fundStageFocus: string;
    profileUrl: string;
    firmDescription: string;
    notablePortfolio: string;
    investorType: string;
    partnerName: string;
    firmWebsite: string;
  }>;
  roundByRound: Array<{ round: string; investors: Array<{ name: string; role: string }>; roundHighlights: string }>;
  notableAngels: Array<{ name: string; background: string; linkedInUrl: string; notableInvestments: string; investmentFocus: string; expertise: string }>;

  products: Array<{
    name: string;
    description: string;
    category: string;
    deploymentStatus: string;
    longDescription?: string;
    keySpecs?: string;
    knownCustomers?: string[];
    differentiators?: string;
    plainEnglishExplanation: string;
  }>;
  platforms: Array<{
    name: string;
    description: string;
    howItWorks: string;
    productsItPowers: string[];
  }>;
  pricingModel: string;
  integrationEcosystem: Array<{ name: string; description: string; integrationType: string }>;

  techStack: Array<{ category: string; technologies: string[]; plainEnglishExplanation: string }>;
  proprietaryTech: Array<{
    name: string;
    description: string;
    category: string;
    keySpecs?: string;
    differentiators?: string;
    plainEnglishExplanation: string;
  }>;
  coreIP: {
    patents: Array<{ title: string; status: string; url?: string }>;
    proprietarySystems: string[];
    keyClaims: string[];
    plainLanguageSummary: string;
  };
  differentiationFlags: { technicallyNovel: string[]; commerciallyPositioned: string[]; summarySentence: string };

  marketSize: { tam: string; sam: string; som: string; marketGrowthRate: string };
  marketDrivers: Array<{ driver: string; impact: string }>;
  competitiveMatrix: Array<{
    name: string;
    type: string;
    funding: string;
    headcount: string;
    keyDifferentiator: string;
    moatSummary: string;
    plainLanguageMoat: string;
  }>;
  riskRegister: Array<{
    category: string;
    description: string;
    mitigation: string;
    severity: string;
    confidence: string;
    plainLanguageSummary: string;
  }>;
  regulatoryEnvironment: {
    relevantLaws: string[];
    oversightBodies: string[];
    pendingLegislation: string[];
    notes: string;
    overallRisk: string;
  };

  leadership: Array<{
    name: string;
    title: string;
    initials: string;
    background: string;
    linkedInUrl: string;
    tenure: string;
  }>;
  boardOfDirectors: Array<{
    name: string;
    title: string;
    affiliation: string;
    isInvestorSeat: boolean;
    tenure: string;
  }>;
  keyHiresDepartures: {
    notableHires: Array<{ name: string; title: string; date: string; previousCompany?: string; impact: string }>;
    notableDepartures: Array<{ name: string; title: string; date: string; impact: string }>;
  };
  orgSizeByFunction: Array<{ function: string; percentage: string; headcount: string }>;

  gtmMotion: string;
  targetCustomerSegments: Array<{ segment: string; tags: string[]; segmentSize: string }>;
  distributionChannels: Array<{ channel: string; efficiency: string }>;
  salesCycleSignal: { estimatedCycleLength: string; dealSizeRange: string; winRate: string };
  knownCustomers: Array<{ name: string; description?: string; isPublic: boolean; useCase: string }>;
  partnershipEcosystem: Array<{ partner: string; type: string; description: string; maturity: string }>;

  timeline: Array<{
    date: string;
    event: string;
    description: string;
    sourceUrl: string;
    category: string;
    impact: string;
  }>;

  news: Array<{
    headline: string;
    source: string;
    date: string;
    summary: string;
    url: string;
    categories: string[];
    isUnverified: boolean;
    sentiment: string;
  }>;

  sources: Array<{
    claim: string;
    sourceName: string;
    url: string;
    dateAccessed: string;
    verified: boolean;
  }>;

  jobs: string;
  adminEdits?: Array<{ note: string; timestamp: string; editor?: string }>;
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

export interface MicroCompany {
  id: string;
  name: string;
  logoEmoji: string;
  launchDate: string;
  status: string;
  founderTwitter: string;
  founderLinkedIn: string;
  founderGithub: string;
  oneSentencePitch: string;
  frontendBackend: string;
  databaseHosting: string;
  thirdPartyApis: string;
  pmfIndicators: string;
  launchHistory: string;
  distributionChannels: string;
  pricingModel: string;
  fundingType: string;
  screenshotImage?: string;
  submitterEmail?: string;
  lastUpdated: string;
  createdBy?: string;
  boostedUntil?: string;
}

export interface MicroSuggestion {
  id: string;
  name: string;
  logoEmoji: string;
  oneSentencePitch: string;
  frontendBackend: string;
  databaseHosting: string;
  thirdPartyApis: string;
  pricingModel: string;
  fundingType: string;
  screenshotImage?: string;
  founderTwitter: string;
  founderLinkedIn: string;
  founderGithub: string;
  status: "pending" | "approved" | "rejected";
  submittedBy: string;
  submitterEmail: string;
  createdAt: string;
}

export interface LaunchRecord {
  id: string;
  websiteUrl: string;
  name: string;
  category: string;
  tagline: string;
  about: string;
  longDescription: string;
  problem?: string;
  marketingToolCategory?: string;
  logoUrl?: string;
  gallery: string[];
  mainImageIndex: number;
  maker: string;
  launchDate: string;
  launchUntil: string;
  verifiedAt: string;
  createdBy?: string;
  submitterEmail?: string;
  votes?: number;
}

export interface StartupSubmission {
  name: string;
  industry: string;
  elevatorPitch: string;
}


