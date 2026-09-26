// Routing Middleware (Vercel) — runs before the filesystem for every matched
// request. Two jobs, both aimed at agents and crawlers rather than browsers:
//
//   1. Content negotiation: a page URL asked for with `Accept: text/markdown`
//      serves the Markdown twin that scripts/prerender.mjs writes beside the
//      page (same path with a `.md` suffix), with Content-Type text/markdown.
//      Clients that do not ask for Markdown get the HTML page unchanged.
//
//   2. `/.md` — the Markdown twin of the homepage. The homepage's twin is also
//      written to /index.md; `/.md` is aliased here because a dotfile at the
//      site root is not reliably served as a static file.
//
// Everything else falls through untouched: returning nothing lets the request
// continue to the filesystem routes and rewrites, exactly as without middleware.

export const config = {
  // Everything except function paths and binary/static asset extensions.
  // `.md` paths stay in the matcher on purpose (the `/.md` alias needs them).
  matcher: [
    "/((?!api/|uploads/|assets/|images/|badges/|.*\\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map|mp4|webm|pdf|txt|xml|json)$).*)",
  ],
};

// True when the client explicitly asks for Markdown and does not rank HTML
// higher. Wildcards (Accept: */* from plain curl, or a browser's text/html,...)
// never trigger Markdown — those clients want the page itself.
function acceptsMarkdown(header: string | null): boolean {
  if (!header) return false;
  let mdQ = -1;
  let htmlQ = -1;
  for (const part of header.split(",")) {
    const [type, ...params] = part.trim().split(";");
    const qParam = params.map((p) => p.trim()).find((p) => p.toLowerCase().startsWith("q="));
    const quality = qParam ? parseFloat(qParam.slice(2)) : 1;
    if (Number.isNaN(quality)) continue;
    const t = type.trim().toLowerCase();
    if (t === "text/markdown" || t === "text/x-markdown") {
      mdQ = Math.max(mdQ, quality);
    } else if (t === "text/html" || t === "application/xhtml+xml") {
      htmlQ = Math.max(htmlQ, quality);
    }
  }
  return mdQ > 0 && mdQ >= htmlQ;
}

// The Markdown twin that scripts/prerender.mjs writes beside a page, or null
// when the path is not a page route (assets, files with extensions, …).
function twinPath(pathname: string): string | null {
  if (pathname === "/.md") return "/index.md";
  if (pathname === "/" || pathname === "/index" || pathname === "/index.html") return "/index.md";
  if (pathname.endsWith(".md")) return null;
  // Page routes are extensionless; anything else is a file of its own.
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (lastSegment.includes(".")) return null;
  return `${pathname.replace(/\/$/, "")}.md`;
}

export default async function middleware(request: Request) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  const target = pathname === "/.md" ? "/index.md" : twinPath(pathname);
  if (target && (pathname === "/.md" || (request.method === "GET" && acceptsMarkdown(request.headers.get("accept"))))) {
    try {
      const twinUrl = new URL(target, request.url);
      const response = await fetch(twinUrl.toString(), {
        method: "GET",
        headers: { accept: "text/markdown" },
      });
      if (response.ok) {
        const body = await response.text();
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=0, must-revalidate",
          },
        });
      }
    } catch {
      // Twin unavailable — fall through to the normal page below.
    }
  }

  // No Markdown requested (or no twin): continue routing untouched.
  return undefined;
}
