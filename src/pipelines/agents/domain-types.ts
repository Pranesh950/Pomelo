import type { StartupProfile, AgentLogEntry } from "../../types";
import type { ResolvedEntity } from "../research/entity-resolver";

export interface AgentInput {
  name: string;
  industry: string;
  entity: ResolvedEntity;
  context: string;
  websiteUrl?: string;
  elevatorPitchTitle?: string;
  elevatorPitchDescription?: string;
  tempId?: string;
}

export interface AgentOutput {
  sections: Record<string, any>;
  sources: StartupProfile["sources"];
  agentLog: AgentLogEntry[];
  /** URLs from search results that were provided to the agent as context.
   * Used by the hallucination guard to validate that claims map to real sources. */
  searchResultUrls?: string[];
  /** Raw scraped page text from top search results.
   * Used by the hallucination guard for content cross-referencing. */
  scrapedContentText?: string;
}
