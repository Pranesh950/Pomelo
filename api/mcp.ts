// MCP server endpoint — advertised at /.well-known/mcp.json.
//
// Minimal streamable-HTTP MCP server (JSON-RPC 2.0). It answers `initialize`,
// `tools/list` and `tools/call` with no authentication, so an agent that finds
// the descriptor can act in the product (read the directory) instead of only
// reading about it. Tools are strictly read-only and backed by the same
// startups.json ledger that api/sitemap.ts serves from — no key, no writes.

import { readFileSync, existsSync } from "fs";
import { join } from "path";

const STARTUPS_JSON = join(process.cwd(), "startups.json");
const SITE_URL = (process.env.SITE_URL || "https://startupwiki.tech").replace(/\/+$/, "");

const PROTOCOL_VERSION = "2025-06-18";

const TOOLS = [
  {
    name: "get_startup_profile",
    description:
      "Return the full research profile of one startup from the StartupWiki directory: header, the take, about, key metrics, funding rounds, leadership, competitors, timeline, news and sources.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description:
            "Startup slug, e.g. \"anthropic\". Slugs appear in URLs like https://startupwiki.tech/startup/anthropic and in the sitemap.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "search_startups",
    description:
      "Search the StartupWiki startup directory by name, industry, tagline or location. Returns matching startups with a link to each profile.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Free-text query, e.g. \"fintech\" or \"Anthropic\"." },
        limit: { type: "integer", description: "Maximum number of results to return (default 10, max 50)." },
      },
      required: ["query"],
    },
  },
];

function readStartups(): any[] {
  if (!existsSync(STARTUPS_JSON)) return [];
  try {
    const list = JSON.parse(readFileSync(STARTUPS_JSON, "utf-8"));
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s: any) => s && s.id && s.id !== "_meta" && s.visibility !== "admin_only"
    );
  } catch {
    return [];
  }
}

function summarize(s: any) {
  return {
    id: s.id,
    name: s.name || s.id,
    industry: s.industry || "",
    tagline: s.tagline || s.elevatorPitch || "",
    location: s.location || "",
    url: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
  };
}

function rpcResult(id: any, result: any) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: any, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function callTool(name: string, args: any) {
  const startups = readStartups();
  if (name === "get_startup_profile") {
    const id = String(args?.id || "").trim().toLowerCase();
    const found = startups.find((s) => String(s.id).toLowerCase() === id);
    if (!found) {
      return { isError: true, content: [{ type: "text", text: `No public startup with id "${id}".` }] };
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ...summarize(found), profile: found.profile || {} }, null, 2),
        },
      ],
    };
  }
  if (name === "search_startups") {
    const query = String(args?.query || "").trim().toLowerCase();
    const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 50);
    const terms = query.split(/\s+/).filter(Boolean);
    const matches = startups
      .filter((s) => {
        const haystack = `${s.name || ""} ${s.industry || ""} ${s.tagline || ""} ${s.elevatorPitch || ""} ${s.location || ""}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .slice(0, limit)
      .map(summarize);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ query, count: matches.length, results: matches }, null, 2),
        },
      ],
    };
  }
  return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
}

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    // Streamable HTTP allows a GET for server-initiated streams; this server
    // sends none, so say so instead of hanging.
    res.setHeader("Allow", "POST, GET");
    return res.status(405).json({ error: "This MCP endpoint accepts JSON-RPC 2.0 over POST." });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return res.status(400).json(rpcError(body?.id ?? null, -32600, "Invalid JSON-RPC 2.0 request"));
  }

  const { id, method, params } = body;

  // Notifications (no id) get an empty acknowledgement.
  if (id === undefined || id === null) {
    return res.status(202).end();
  }

  try {
    switch (method) {
      case "initialize":
        return res.json(
          rpcResult(id, {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: {
              name: "startupwiki",
              version: "1.0.0",
              description: "Read-only access to the StartupWiki startup directory.",
            },
          })
        );
      case "ping":
        return res.json(rpcResult(id, {}));
      case "tools/list":
        return res.json(rpcResult(id, { tools: TOOLS }));
      case "tools/call": {
        const name = String(params?.name || "");
        const result = callTool(name, params?.arguments || {});
        return res.json(rpcResult(id, result));
      }
      default:
        return res.json(rpcError(id, -32601, `Method not found: ${method}`));
    }
  } catch (err: any) {
    return res.json(rpcError(id, -32603, err?.message || "Internal error"));
  }
}
