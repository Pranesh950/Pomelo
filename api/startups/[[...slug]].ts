import { readFileSync, existsSync } from "fs";
import { join } from "path";

interface RateEntry {
  count: number;
  resetTime: number;
}

const rateMap = new Map<string, RateEntry>();

const RATE_LIMIT_REQ = 60;
const RATE_WINDOW_MS = 60_000;

function getClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function checkRateLimit(
  ip: string
): { allowed: boolean; remaining: number; resetTime: number } {
  const now = Date.now();
  const entry = rateMap.get(ip);

  if (!entry || now > entry.resetTime) {
    rateMap.set(ip, { count: 1, resetTime: now + RATE_WINDOW_MS });
    return {
      allowed: true,
      remaining: RATE_LIMIT_REQ - 1,
      resetTime: now + RATE_WINDOW_MS,
    };
  }

  entry.count++;
  return {
    allowed: entry.count <= RATE_LIMIT_REQ,
    remaining: Math.max(0, RATE_LIMIT_REQ - entry.count),
    resetTime: entry.resetTime,
  };
}

const BACKEND_ENDPOINTS = ["chat", "scan", "enhance", "refine", "save"];

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  const body = JSON.stringify(data);
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      ...extraHeaders,
    },
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  try {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/$/, "");
    const slug = pathname.replace("/api/startups/", "");
    const distRoot = join(process.cwd(), "dist");

    if (!slug) {
      return jsonResponse(
        { error: "Directory listing is not available. Fetch individual startups by ID: /api/startups/{id}" },
        400
      );
    }

    if (slug.includes("/")) {
      const parts = slug.split("/");
      const subEndpoint = parts[1];
      if (BACKEND_ENDPOINTS.includes(subEndpoint)) {
        return jsonResponse({
          error: `The '${subEndpoint}' endpoint is only available when the backend server is running. Run 'npm run dev' locally to use this feature.`,
        }, 501);
      }
      return jsonResponse(
        { error: `Startup '${slug}' not found.` },
        404
      );
    }

    if (request.method !== "GET") {
      return jsonResponse({ error: "Only GET requests are allowed for this endpoint" }, 405);
    }

    const ip = getClientIp(request);
    const { allowed, remaining, resetTime } = checkRateLimit(ip);

    const rateLimitHeaders: Record<string, string> = {
      "X-RateLimit-Limit": String(RATE_LIMIT_REQ),
      "X-RateLimit-Remaining": String(remaining),
      "X-RateLimit-Reset": String(Math.ceil(resetTime / 1000)),
    };

    if (!allowed) {
      return jsonResponse(
        {
          error:
            "Too many requests. Rate limit: 60 requests per minute per IP. See https://startupwiki.com/api-docs for details.",
        },
        429,
        {
          "Retry-After": String(
            Math.ceil((resetTime - Date.now()) / 1000)
          ),
          ...rateLimitHeaders,
        }
      );
    }

    const filePath = join(distRoot, "api", "startups", `${slug}.json`);
    if (!existsSync(filePath)) {
      return jsonResponse(
        { error: `Startup '${slug}' not found.` },
        404
      );
    }
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    return jsonResponse(data, 200, rateLimitHeaders);
  } catch (err: any) {
    console.error("[API Error]:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
}
