import type { AgentInput } from "../agents/domain-types";

export function buildAgentQueries(
  input: AgentInput,
  keywords: string[]
): string[] {
  const domains: string[] = [];

  if (input.entity?.domain) {
    domains.push(input.entity.domain.replace(/^www\./, ""));
  }
  if (input.websiteUrl) {
    try {
      const d = new URL(input.websiteUrl).hostname.replace(/^www\./, "");
      if (!domains.includes(d)) domains.push(d);
    } catch {}
  }
  if (input.context) {
    const urlMatch = input.context.match(/https?:\/\/([^\s\/]+)/);
    if (urlMatch) {
      const d = urlMatch[1].replace(/^www\./, "");
      if (!domains.includes(d)) domains.push(d);
    }
  }

  const tag = domains.length > 0 ? domains[0] : "";

  return keywords.map((kw) => {
    const parts = [`"${input.name}"`];
    if (tag) parts.push(tag);
    parts.push(kw);
    return parts.join(" ");
  });
}
