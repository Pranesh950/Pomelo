export default function ApiDocs() {
  const baseUrl = "https://startupwiki.com";

  return (
    <div className="py-12 md:py-20 max-w-3xl mx-auto px-4">
      <div className="mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-mono font-bold uppercase tracking-wider mb-4">
          Free & Open
        </div>
        <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-3">
          StartupWiki API
        </h1>
        <p className="text-sm text-gray-700 leading-relaxed font-sans">
          The StartupWiki API gives you programmatic access to our directory of
          AI-researched startup profiles. It{" "}
          <strong className="text-black">completely free</strong> — no API key
          required, no sign-up, no rate limit charges. Just fetch and go.
        </p>
      </div>

      <section className="mb-10">
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Who should use this?
        </h2>
        <div className="space-y-4">
          <div className="border-l-2 border-black pl-4">
            <h3 className="font-sans font-bold text-sm text-black">
              Investors & Analysts
            </h3>
            <p className="text-sm text-gray-700 mt-1">
              Pull structured data on private companies — funding rounds,
              financial metrics, leadership, competitive positioning — without
              paying for expensive databases.
            </p>
          </div>
          <div className="border-l-2 border-gray-300 pl-4">
            <h3 className="font-sans font-bold text-sm text-black">
              Researchers & Journalists
            </h3>
            <p className="text-sm text-gray-700 mt-1">
              Access AI-researched startup profiles for market analysis, industry
              reports, or data journalism. Each profile includes sourced claims
              and verification badges.
            </p>
          </div>
          <div className="border-l-2 border-gray-300 pl-4">
            <h3 className="font-sans font-bold text-sm text-black">
              Developers & Hobbyists
            </h3>
            <p className="text-sm text-gray-700 mt-1">
              Build apps, dashboards, or visualizations on top of our directory.
              The API returns clean JSON — use it however you like.
            </p>
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Endpoints
        </h2>

        <div className="bg-white border border-[#e0e0d8] rounded-sm mb-4">
          <div className="flex items-center gap-3 px-4 py-3 border-b border-[#e0e0d8] bg-[#f6f6ef]">
            <span className="px-2 py-0.5 rounded-sm bg-emerald-600 text-white text-[10px] font-mono font-bold uppercase tracking-wider">
              GET
            </span>
            <code className="text-sm font-mono text-gray-800 font-semibold">
              /api/startups
            </code>
          </div>
          <div className="px-4 py-3 space-y-2 text-sm text-gray-700">
            <p>
              Returns a lightweight directory of all startups in the wiki. Each
              entry includes the startup's id, name, industry, tagline, location,
              founded year, website URL, and last updated timestamp.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-3 font-mono text-[11px] text-gray-600 overflow-x-auto">
              <pre>{`fetch("${baseUrl}/api/startups")
  .then(r => r.json())
  .then(data => console.log(data));`}</pre>
            </div>
            <details className="mt-2">
              <summary className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 cursor-pointer hover:text-black">
                Example response (truncated)
              </summary>
              <pre className="mt-2 bg-gray-50 border border-gray-200 rounded-sm p-3 font-mono text-[10px] text-gray-600 overflow-x-auto leading-relaxed">
{`[
  {
    "id": "anthropic",
    "name": "Anthropic",
    "industry": "AI",
    "tagline": "Building safe and capable AI systems",
    "location": "San Francisco, CA",
    "foundedYear": "2021",
    "websiteUrl": "https://anthropic.com",
    "lastUpdated": "2026-06-15T19:39:11.437Z"
  },
  ...
]`}
              </pre>
            </details>
          </div>
        </div>

        <div className="bg-white border border-[#e0e0d8] rounded-sm">
          <div className="flex items-center gap-3 px-4 py-3 border-b border-[#e0e0d8] bg-[#f6f6ef]">
            <span className="px-2 py-0.5 rounded-sm bg-emerald-600 text-white text-[10px] font-mono font-bold uppercase tracking-wider">
              GET
            </span>
            <code className="text-sm font-mono text-gray-800 font-semibold">
              /api/startups/&#123;id&#125;
            </code>
          </div>
          <div className="px-4 py-3 space-y-2 text-sm text-gray-700">
            <p>
              Returns the full profile for a single startup, including all
              sections: header, theTake, financials, investors, products, market,
              team, timeline, news, sources, and more.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-3 font-mono text-[11px] text-gray-600 overflow-x-auto">
              <pre>{`fetch("${baseUrl}/api/startups/anthropic")
  .then(r => r.json())
  .then(data => console.log(data));`}</pre>
            </div>
            <details className="mt-2">
              <summary className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 cursor-pointer hover:text-black">
                Example response (sections overview)
              </summary>
              <pre className="mt-2 bg-gray-50 border border-gray-200 rounded-sm p-3 font-mono text-[10px] text-gray-600 overflow-x-auto leading-relaxed">
{`{
  "id": "anthropic",
  "name": "Anthropic",
  "industry": "AI",
  "tagline": "Building safe and capable AI systems",
  "profile": {
    "header": { "name": "Anthropic", "stage": "Series D", ... },
    "theTake": "Anthropic is positioning itself...",
    "fundingRounds": [ { "roundType": "Series D", ... }, ... ],
    "keyFinancialMetrics": { "arr": "~$200M", ... },
    "products": [ { "name": "Claude", ... }, ... ],
    "leadership": [ { "name": "Dario Amodei", ... }, ... ],
    "competitiveMatrix": [ ... ],
    "riskRegister": [ ... ],
    "timeline": [ ... ],
    "sources": [ ... ],
    ...
  }
}`}
              </pre>
            </details>
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Rate Limits & Fair Use
        </h2>
        <div className="bg-white border border-[#e0e0d8] rounded-sm p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-0.5 rounded-sm bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-mono font-bold uppercase tracking-wider">
              Limit
            </span>
            <span className="text-gray-700">
              <strong>60 requests per minute</strong> per IP address
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-0.5 rounded-sm bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-mono font-bold uppercase tracking-wider">
              Headers
            </span>
            <span className="text-gray-700">
              Every response includes{" "}
              <code className="text-[10px] font-mono bg-gray-100 px-1 py-0.5 rounded">
                X-RateLimit-Limit
              </code>
              ,{" "}
              <code className="text-[10px] font-mono bg-gray-100 px-1 py-0.5 rounded">
                X-RateLimit-Remaining
              </code>
              , and{" "}
              <code className="text-[10px] font-mono bg-gray-100 px-1 py-0.5 rounded">
                X-RateLimit-Reset
              </code>
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-0.5 rounded-sm bg-red-50 text-red-700 border border-red-200 text-[9px] font-mono font-bold uppercase tracking-wider">
              429
            </span>
            <span className="text-gray-700">
              If you exceed the rate limit, the API returns a 429 response with a
              <code className="text-[10px] font-mono bg-gray-100 px-1 py-0.5 rounded">
                Retry-After
              </code>{" "}
              header.
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-0.5 rounded-sm bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-mono font-bold uppercase tracking-wider">
              Caching
            </span>
            <span className="text-gray-700">
              Responses are cached for 5 minutes. Data is refreshed with each
              site deployment.{" "}
              <code className="text-[10px] font-mono bg-gray-100 px-1 py-0.5 rounded">
                Cache-Control: public, max-age=300
              </code>
            </span>
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-3 leading-relaxed">
          This API runs on a free infrastructure. The rate limit protects it
          from abuse. If you need a higher limit for a legitimate project, reach
          out — we're happy to work something out.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Usage Guidelines
        </h2>
        <div className="space-y-3 text-sm text-gray-700">
          <div className="flex items-start gap-3">
            <span className="text-emerald-600 font-bold text-xs mt-0.5">✓</span>
            <span>
              Use the data for research, apps, dashboards, and analysis.
            </span>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-emerald-600 font-bold text-xs mt-0.5">✓</span>
            <span>
              Cache responses on your end to reduce redundant requests.
            </span>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-emerald-600 font-bold text-xs mt-0.5">✓</span>
            <span>
              You must attribute StartupWiki as the source and include a link to{" "}
              <a href="https://startupwiki.com" target="_blank" rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-medium">startupwiki.com</a>{" "}
              when displaying the data publicly.
            </span>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-red-500 font-bold text-xs mt-0.5">✗</span>
            <span>
              Do not scrape at high frequency — the rate limit is enforced.
            </span>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-red-500 font-bold text-xs mt-0.5">✗</span>
            <span>
              Do not re-sell the API or the data as a paid service.
            </span>
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Data Freshness
        </h2>
        <p className="text-sm text-gray-700 leading-relaxed">
          Startup profiles are generated by an AI pipeline and updated when new
          information is available. The API reflects the state of the directory
          at the time of the last deployment. Startup profiles are sourced from
          public registries, indexed news media, and official company
          disclosures. AI-generated estimates are clearly labeled.
        </p>
      </section>

      <section>
        <h2 className="font-sans text-lg font-bold text-black mb-3">
          Need Help?
        </h2>
        <p className="text-sm text-gray-700 leading-relaxed">
          Found a bug? Want a feature? Have questions about the data? Open an
          issue on our GitHub repository or reach out directly. This is a
          community project — contributions and feedback are welcome.
        </p>
      </section>

      <div className="mt-12 pt-6 border-t border-[#e0e0d8] text-[10px] text-gray-400 font-mono leading-relaxed">
        <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">
          Disclaimer
        </p>
        <p>
          The content provided through this API is for informational and research
          purposes only. It does not constitute financial advice, investment
          recommendation, or solicitation. Always verify critical information
          independently before making any decisions.
        </p>
      </div>
    </div>
  );
}
