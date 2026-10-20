// Shared link-graph helpers used by prerender.mjs and backfill-similar.mjs.
//
// Two invariants this module owns:
// 1. Every similarStartupIds entry points at a real, public startup — so the
//    "Similar companies" bar never renders a link that 404s.
// 2. Every startup page is reachable through the crawl graph: each startup
//    page links to peers in the same/overlapping industry (similarity set),
//    and every category page lists ALL its startups, so the graph has no
//    orphan pages.

export const SIMILAR_COUNT = 5;

/**
 * Public-visibility filter — MUST stay in sync with the prerender's exclusion
 * chain. Startups hidden from the public site (admin_only, or the blocked
 * "strip"/Stripchat entries) must never be linked to, and pages for them
 * are never generated. ("cognition" was re-instated as public in Sept 2026.)
 * Match blocked names exactly so legitimate companies like Stripe are not hidden.
 */
export function isPublicStartup(s) {
  if (!s || !s.id) return false;
  if (s.visibility === "admin_only") return false;
  const n = (s.name || "").toLowerCase();
  const i = (s.id || "").toLowerCase();
  const isStrip = n === "strip" || i === "strip" || n.includes("stripchat") || i.includes("stripchat");
  return !isStrip;
}

// Mirrors CATEGORY_KEYWORDS in src/App.tsx — keep both in sync.
// Used so prerendered category pages list exactly what the SPA category page
// filters in, and so every startup maps to a crawlable category page.
export const CATEGORY_KEYWORDS = {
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

function normalizeIndustry(ind) {
  return (ind || "").toLowerCase().trim();
}

function splitIndustry(s) {
  return normalizeIndustry(s)
    .split(/[&,/]/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function squash(s) {
  return normalizeIndustry(s).replace(/[\s&,/-]+/g, "");
}

// Loose industry matching so "B2B SaaS" overlaps "B2B" and
// "AI / Developer Tools" overlaps "Developer Tools". Category aliases let
// e.g. "Fintech" match the recognized category "FinTech".
export function industriesOverlap(a, b, categoryAliases) {
  if (!a || !b) return false;
  const x = normalizeIndustry(a);
  const y = normalizeIndustry(b);
  if (x === y || x.includes(y) || y.includes(x)) return true;

  const partsX = splitIndustry(x);
  const partsY = splitIndustry(y);
  for (const px of partsX) {
    for (const py of partsY) {
      if (px === py || px.includes(py) || py.includes(px)) return true;
    }
  }

  if (squash(x) === squash(y)) return true;

  if (Array.isArray(categoryAliases)) {
    for (const alias of categoryAliases) {
      const al = normalizeIndustry(alias);
      if (!al) continue;
      if (x === al || y === al) return true;
      if (squash(x) === squash(al) || squash(y) === squash(al)) return true;
      const partsAl = splitIndustry(al);
      for (const pAl of partsAl) {
        if (
          partsX.some((p) => p === pAl || p.includes(pAl) || pAl.includes(p)) &&
          partsY.some((p) => p === pAl || p.includes(pAl) || pAl.includes(p))
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Resolve the similar-startup set for one startup.
 *
 * 1. Keeps valid similarStartupIds, prunes dangling ones (missing or
 *    non-public peers).
 * 2. Backfills from same/overlapping-industry peers.
 * 3. If still short, backfills from startups in the same category
 *    (categoryOf: Map<startupId, slug>, optional).
 * 4. Final fallback: top-quality startups directory-wide, so the bar always
 *    has links and no page ships empty.
 *
 * Ordering is deterministic: profileQuality desc, then alphabetical.
 *
 * @returns {string[]} up to SIMILAR_COUNT valid startup ids
 */
export function resolveSimilarIds(startup, allStartups, categoryAliases, categoryOf) {
  const peers = (allStartups || []).filter((s) => isPublicStartup(s) && s.id !== startup.id);

  const validIds = (startup.similarStartupIds || [])
    .map((id) => (peers.some((s) => s.id === id) ? id : null))
    .filter(Boolean);

  const chosen = [...validIds];
  const chosenSet = new Set(chosen);

  const ranked = (list) =>
    list.sort(
      (a, b) =>
        (b.profileQuality || 0) - (a.profileQuality || 0) ||
        String(a.name || a.id).localeCompare(String(b.name || b.id))
    );

  const take = (candidates) => {
    for (const c of candidates) {
      if (chosen.length >= SIMILAR_COUNT) break;
      if (chosenSet.has(c.id)) continue;
      chosen.push(c.id);
      chosenSet.add(c.id);
    }
  };

  if (chosen.length < SIMILAR_COUNT && startup.industry) {
    take(
      ranked(
        peers.filter(
          (s) => s.industry && industriesOverlap(s.industry, startup.industry, categoryAliases)
        )
      )
    );
  }

  if (chosen.length < SIMILAR_COUNT && categoryOf) {
    const myCat = categoryOf.get(startup.id);
    if (myCat) {
      take(ranked(peers.filter((s) => categoryOf.get(s.id) === myCat)));
    }
  }

  if (chosen.length < SIMILAR_COUNT) {
    take(ranked([...peers]));
  }

  return chosen;
}

/**
 * Build the full link graph: startupId -> similar ids array (validated +
 * backfilled). Only public startups are included.
 *
 * @returns {Map<string, string[]>}
 */
export function buildLinkSets(startups, categoryAliases, categoryOf) {
  const publicStartups = (startups || []).filter(isPublicStartup);
  const result = new Map();
  for (const startup of publicStartups) {
    result.set(startup.id, resolveSimilarIds(startup, publicStartups, categoryAliases, categoryOf));
  }
  return result;
}

/**
 * Map each startup to its recognized category slug, using the same matching
 * rules as the SPA (exact slug, substring, and CATEGORY_KEYWORDS matching).
 * @returns {Map<string, string>} startupId -> category slug ("" if none)
 */
export function buildCategoryMap(startups, recognizedCategories, categorySlugs) {
  const map = new Map();
  for (const s of startups || []) {
    if (!s.id) continue;
    const ind = s.industry || "";
    let slug = categorySlugs[ind] || "";
    if (!slug) {
      const indLower = normalizeIndustry(ind);
      for (const cat of recognizedCategories) {
        const catLower = normalizeIndustry(cat);
        if (indLower.includes(catLower) || catLower.includes(indLower)) {
          slug = categorySlugs[cat] || "";
          if (slug) break;
        }
      }
    }
    if (!slug) {
      // Keyword match — mirrors matchesCategoryIndustry() in src/App.tsx.
      const indLower = normalizeIndustry(ind);
      for (const cat of recognizedCategories) {
        const keywords = CATEGORY_KEYWORDS[cat] || [];
        if (keywords.some((kw) => indLower.includes(kw))) {
          slug = categorySlugs[cat] || "";
          if (slug) break;
        }
      }
    }
    map.set(s.id, slug);
  }
  return map;
}
