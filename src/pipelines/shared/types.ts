import type { Startup, StartupProfile, AgentLogEntry } from "../../types";

export interface ProgressEvent {
  stage: string;
  percent: number;
  message?: string;
  metadata?: Record<string, any>;
}

export type ProgressCallback = (event: ProgressEvent) => void;

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  provider: string;
  rank: number;
}

export interface WebSearchResponse {
  provider: string;
  query: string;
  results: SearchResult[];
  error?: string;
}

export interface EvidenceSource {
  url: string;
  title: string;
  snippet: string;
  provider: string;
  rank: number;
  recencyDays?: number;
  relevanceScore: number;
}

export interface EvidenceClaim {
  claim: string;
  value: any;
  confidence: number;
  sources: EvidenceSource[];
  contradictedBy?: EvidenceSource[];
  status: "verified" | "estimated" | "disputed" | "unknown";
  fieldPath: string;
}

export interface EvidenceBundle {
  claims: EvidenceClaim[];
  entityName: string;
  extractedAt: string;
  rawContext?: string[];
}

export interface AuditEntry {
  section: string;
  path: string;
  status: "missing" | "sparse" | "partial" | "stale";
  detail: string;
}

export interface AuditResult {
  missing: AuditEntry[];
  sparse: AuditEntry[];
  partial: AuditEntry[];
  stale: AuditEntry[];
  all: AuditEntry[];
}

export interface FreshnessEntry {
  section: string;
  path: string;
  issue: "stale" | "missing";
  detail: string;
}

export interface FreshnessResult {
  stale: FreshnessEntry[];
  missing: FreshnessEntry[];
  all: FreshnessEntry[];
}

export interface WritePipelineInput {
  name: string;
  industry: string;
  tagline?: string;
  elevatorPitch?: string;
  websiteUrl?: string;
  foundedYear?: string;
  location?: string;
  founders?: string[];
  context?: string;
  tempId?: string;
  onProgress?: ProgressCallback;
}

export interface WritePipelineOutput {
  startup: Startup;
  profileQuality: number;
  agentLogs: AgentLogEntry[];
  evidence: EvidenceBundle;
}

export interface ImprovePipelineInput {
  startup: Startup;
  tempId?: string;
  context?: string;
  onProgress?: ProgressCallback;
}

export interface ImprovePipelineOutput {
  startup: Startup;
  profileQuality: number;
  agentLogs: AgentLogEntry[];
  audit: AuditResult;
  updated: boolean;
  summary: string;
}

export interface UpdatePipelineInput {
  startup: Startup;
  tempId?: string;
  forceRefresh?: boolean;
  onProgress?: ProgressCallback;
}

export interface UpdatePipelineOutput {
  startup: Startup;
  profileQuality: number;
  agentLogs: AgentLogEntry[];
  freshness: FreshnessResult;
  updated: boolean;
  summary: string;
}

export interface LLMClientOptions {
  systemPrompt?: string;
  userPrompt: string;
  responseJson?: boolean;
  temperature?: number;
  maxTokens?: number;
  tempId?: string;
  schema?: any;
}

export interface LLMClient {
  call(options: LLMClientOptions): Promise<string>;
  stream(options: LLMClientOptions, onToken: (token: string) => void): Promise<string>;
}

export interface FieldProvenance {
  value: any;
  source: "write" | "improve" | "update" | "manual";
  evidenceRef?: string;
  confidence: number;
  lastVerified: string;
}

export interface ProfileWithProvenance extends StartupProfile {
  _provenance?: Record<string, FieldProvenance>;
}