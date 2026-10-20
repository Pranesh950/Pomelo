import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Startup } from "../types";

const RECOGNIZED_CATEGORIES = [
  "AI & Machine Learning",
  "Cloud & Infrastructure",
  "Developer Tools",
  "Biotech & Life Sciences",
  "Aerospace & Defense",
  "Robotics & Automation",
  "FinTech",
  "Cybersecurity",
  "HR & Productivity",
  "Creative & Design Tools",
  "CleanTech & Climate",
  "Quantum Computing",
];

const CATEGORY_SLUGS: Record<string, string> = {
  "AI & Machine Learning": "ai-machine-learning",
  "Cloud & Infrastructure": "cloud-infrastructure",
  "Developer Tools": "developer-tools",
  "Biotech & Life Sciences": "biotech-life-sciences",
  "Aerospace & Defense": "aerospace-defense",
  "Robotics & Automation": "robotics-automation",
  "FinTech": "fintech",
  "Cybersecurity": "cybersecurity",
  "HR & Productivity": "hr-productivity",
  "Creative & Design Tools": "creative-design-tools",
  "CleanTech & Climate": "cleantech-climate",
  "Quantum Computing": "quantum-computing",
};

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "AI & Machine Learning": ["ai", "machine learning", "deep learning", "intelligence", "vector database", "inference"],
  "Cloud & Infrastructure": ["cloud computing", "cloud platform", "infrastructure", "cloud"],
  "Developer Tools": ["developer tools", "devtools", "saas", "dev tool", "open source backend", "user management", "authentication"],
  "Biotech & Life Sciences": ["biotech", "life science", "biology", "genomics", "life sciences", "wearable"],
  "Aerospace & Defense": ["aerospace", "defense", "space", "aviation"],
  "Robotics & Automation": ["robot", "automation", "autonomous"],
  "FinTech": ["fintech", "fin tech", "financial", "payments"],
  "Cybersecurity": ["cyber", "security", "infosec"],
  "HR & Productivity": ["hr tech", "human resources", "productivity", "workforce", "hr"],
  "Creative & Design Tools": ["graphic design", "creative tools", "design", "creative"],
  "CleanTech & Climate": ["clean", "climate", "energy", "renewable", "sustainable"],
  "Quantum Computing": ["quantum"],
};

function matchesCategory(industry: string | undefined | null, categoryName: string): boolean {
  const ind = (industry || "").toLowerCase();
  const cat = categoryName.toLowerCase();
  if (!ind || !cat) return false;
  if (ind.includes(cat) || cat.includes(ind)) return true;
  return (CATEGORY_KEYWORDS[categoryName] || []).some(kw => ind.includes(kw));
}

export default function DirectoryPage({ startups }: { startups: Startup[] }) {
  const [searchQuery, setSearchQuery] = useState("");

  const query = searchQuery.toLowerCase().trim();

  const filteredStartups = query
    ? startups.filter(s => {
        const name = (s.name || "").toLowerCase();
        const tagline = (s.tagline || "").toLowerCase();
        const industry = (s.industry || "").toLowerCase();
        const pitch = (s.elevatorPitch || "").toLowerCase();
        return name.includes(query) || tagline.includes(query) || industry.includes(query) || pitch.includes(query);
      })
    : startups;

  const grouped: Record<string, Startup[]> = {};

  for (const cat of RECOGNIZED_CATEGORIES) {
    const matches = filteredStartups.filter(s => matchesCategory(s.industry, cat));
    if (matches.length > 0) {
      grouped[cat] = matches;
    }
  }

  // Also catch any startups that didn't match any recognized category
  const categorizedIds = new Set(
    Object.values(grouped).flat().map(s => s.id)
  );
  const uncategorized = filteredStartups.filter(s => !categorizedIds.has(s.id));
  if (uncategorized.length > 0) {
    grouped["Other"] = uncategorized;
  }

  const totalCount = filteredStartups.length;
  const categoryEntries = Object.entries(grouped);

  return (
    <div className="py-12 md:py-16 max-w-4xl mx-auto px-4">
      {/* Header */}
      <div className="mb-10">
        <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-3">
          All Startups Directory
        </h1>
        <p className="text-sm text-gray-500 font-mono leading-relaxed max-w-2xl">
          Browse all {totalCount} startups in the StartupWiki directory, organized by industry category. 
          Each profile includes AI-researched data on funding, financial metrics, competitive analysis, and team insights.
        </p>
      </div>

      {/* Search bar */}
      <div className="mb-8 max-w-md">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search startups..."
            className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-[#e0e0d8] rounded-md text-black placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-gray-300 transition-colors"
          />
        </div>
        {query && (
          <p className="mt-2 text-xs font-mono text-gray-400">
            {totalCount} result{totalCount !== 1 ? "s" : ""} for "{searchQuery}"
          </p>
        )}
      </div>

      {/* Category sections */}
      <div className="space-y-10">
        {categoryEntries.map(([catName, catStartups]) => {
          const slug = CATEGORY_SLUGS[catName];

          // Sort startups alphabetically within each category
          const sorted = [...catStartups].sort((a, b) =>
            (a.name || "").toLowerCase().localeCompare((b.name || "").toLowerCase())
          );

          return (
            <section key={catName}>
              <div className="flex items-center gap-3 mb-4">
                <h2 className="font-sans text-lg font-bold text-black">
                  {catName}
                </h2>
                <span className="text-[10px] font-mono text-gray-400 bg-[#f6f6ef] px-2 py-0.5 rounded-sm border border-[#e0e0d8]">
                  {sorted.length}
                </span>
                {slug && (
                  <Link
                    to={`/category/${slug}`}
                    className="text-[10px] font-mono text-gray-400 hover:text-black hover:underline ml-auto"
                  >
                    view category →
                  </Link>
                )}
              </div>

              {/* Startup links grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5">
                {sorted.map((s) => (
                  <Link
                    key={s.id}
                    to={`/startup/${s.id}`}
                    className="group flex items-center gap-2 py-1 text-sm font-mono text-gray-600 hover:text-black transition-colors"
                  >
                    <span className="text-xs opacity-60 shrink-0">
                      {s.profile?.header?.logo || "🚀"}
                    </span>
                    <span className="truncate group-hover:underline">
                      {s.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* Footer navigation */}
      <div className="mt-16 pt-8 border-t border-[#e0e0d8]">
        <div className="flex flex-wrap gap-4 text-xs font-mono text-gray-400">
          <Link to="/" className="hover:text-black hover:underline">
            ← Back to Home
          </Link>
          <Link to="/blog" className="hover:text-black hover:underline">
            Blog
          </Link>
          <Link to="/about" className="hover:text-black hover:underline">
            About
          </Link>
          <Link to="/api-docs" className="hover:text-black hover:underline">
            API
          </Link>
        </div>
      </div>
    </div>
  );
}
