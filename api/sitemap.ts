import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";

const STARTUPS_JSON = join(process.cwd(), "startups.json");
const SERVICE_ACCOUNT_PATH = join(process.cwd(), "firebase-service-account.json");

const RECOGNIZED_CATEGORIES = [
  "AI & Machine Learning", "Cloud & Infrastructure", "Developer Tools",
  "Biotech & Life Sciences", "Aerospace & Defense", "Robotics & Automation",
  "FinTech", "Cybersecurity", "HR & Productivity", "Creative & Design Tools",
  "CleanTech & Climate", "Quantum Computing"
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
  "Quantum Computing": "quantum-computing"
};

const SITE_URL = (process.env.SITE_URL || "https://startupwiki.tech").replace(/\/+$/, "");

async function fetchStartupsFromFirestore(): Promise<any[]> {
  try {
    const admin = await import("firebase-admin");
    if (admin.getApps().length === 0) {
      if (existsSync(SERVICE_ACCOUNT_PATH)) {
        const sa = JSON.parse(readFileSync(SERVICE_ACCOUNT_PATH, "utf-8"));
        admin.initializeApp({ credential: admin.cert(sa) });
      } else {
        admin.initializeApp({ projectId: "startupwiki-bf552" });
      }
    }
    const { getFirestore } = await import("firebase-admin/firestore");
    const db = getFirestore();
    db.settings({ ignoreUndefinedProperties: true });
    const snapshot = await db.collection("startups").get();
    const list: any[] = [];
    snapshot.forEach((doc: any) => list.push({ id: doc.id, ...doc.data() }));
    return list;
  } catch (e: any) {
    console.warn("[Sitemap] Firestore unavailable:", e.message);
    return [];
  }
}

export default async function handler(_req: any, res: any) {
  try {
    const urls: { loc: string; priority: string; lastmod?: string }[] = [
      { loc: `${SITE_URL}/`, priority: "1.0" },
      { loc: `${SITE_URL}/about`, priority: "0.5" },
      { loc: `${SITE_URL}/api-docs`, priority: "0.5" },
      { loc: `${SITE_URL}/blog`, priority: "0.7" },
      { loc: `${SITE_URL}/launch`, priority: "0.8" },
      { loc: `${SITE_URL}/giveaway`, priority: "0.5" },
      { loc: `${SITE_URL}/login`, priority: "0.3" },
      { loc: `${SITE_URL}/signup`, priority: "0.3" },
    ];

    // Startup pages: primary from Firestore, fallback to local JSON
    let firestoreStartups: any[] = [];
    try {
      firestoreStartups = await fetchStartupsFromFirestore();
    } catch {}

    // Build the full startup pool for category filtering (Firestore + local JSON fallback)
    const allStartups = firestoreStartups.length > 0
      ? firestoreStartups
      : (existsSync(STARTUPS_JSON) ? JSON.parse(readFileSync(STARTUPS_JSON, "utf-8")) : []);

    // Category pages — only include categories that actually have startups
    const CATEGORY_KEYWORDS: Record<string, string[]> = {
      "AI & Machine Learning": ["ai", "machine learning", "deep learning", "intelligence"],
      "Cloud & Infrastructure": ["cloud", "infrastructure"],
      "Developer Tools": ["developer tools", "devtools", "saas", "dev tool"],
      "Biotech & Life Sciences": ["biotech", "life science", "biology", "genomics"],
      "Aerospace & Defense": ["aerospace", "defense", "space"],
      "Robotics & Automation": ["robot", "automation"],
      "FinTech": ["fintech", "fin tech", "financial"],
      "Cybersecurity": ["cyber", "security", "infosec"],
      "HR & Productivity": ["hr", "human resources", "productivity"],
      "Creative & Design Tools": ["design", "creative"],
      "CleanTech & Climate": ["clean", "climate", "energy", "renewable"],
      "Quantum Computing": ["quantum"],
    };
    for (const cat of RECOGNIZED_CATEGORIES) {
      const slug = CATEGORY_SLUGS[cat];
      if (!slug) continue;
      const kw = CATEGORY_KEYWORDS[cat] || [];
      const hasStartups = allStartups.some((s: any) => {
        const ind = (s.industry || "").toLowerCase();
        return ind.includes(cat.toLowerCase()) || kw.some(k => ind.includes(k));
      });
      if (hasStartups) {
        urls.push({ loc: `${SITE_URL}/category/${slug}`, priority: "0.7" });
      }
    }

    const firestoreIds = new Set(firestoreStartups.map((s: any) => s.id));
    const seenIds = new Set<string>();

    // Add Firestore startups first
    for (const s of firestoreStartups) {
      if (s.visibility !== "admin_only" && s.id && !seenIds.has(s.id)) {
        seenIds.add(s.id);
        urls.push({
          loc: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
          priority: "0.8",
          lastmod: s.lastUpdated,
        });
      }
    }

    // Fallback: add startups from local JSON that aren't already in Firestore
    if (existsSync(STARTUPS_JSON)) {
      const localList = JSON.parse(readFileSync(STARTUPS_JSON, "utf-8"));
      for (const s of localList) {
        if (s.visibility !== "admin_only" && s.id && !seenIds.has(s.id)) {
          seenIds.add(s.id);
          urls.push({
            loc: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
            priority: "0.8",
            lastmod: s.lastUpdated,
          });
        }
      }
    }

    // Blog posts (from content/posts)
    const contentDir = join(process.cwd(), "content", "posts");
    if (existsSync(contentDir)) {
      const files = readdirSync(contentDir).filter(f => f.endsWith(".md") || f.endsWith(".mdx"));
      for (const file of files) {
        try {
          const raw = readFileSync(join(contentDir, file), "utf-8");
          const slug = raw.match(/slug:\s*["']?([^"'\n]+)/)?.[1] || file.replace(/\.mdx?$/, "");
          const date = raw.match(/publishedDate:\s*["']?([^"'\n]+)/)?.[1];
          if (slug && !raw.includes("draft: true")) {
            urls.push({
              loc: `${SITE_URL}/blog/${slug}`,
              priority: "0.6",
              lastmod: date,
            });
          }
        } catch {}
      }
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    ${u.lastmod ? `    <lastmod>${new Date(u.lastmod).toISOString().split('T')[0]}</lastmod>` : ''}
    <changefreq>weekly</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

    res.setHeader("Content-Type", "application/xml");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).send(xml);
  } catch (err: any) {
    console.error("[Sitemap Error]:", err);
    res.status(500).json({ error: "Failed to generate sitemap" });
  }
}
