import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate, useLocation, useSearchParams, Link } from "react-router-dom";
import { Search, ArrowUp, Sparkles, BookOpen, Clock, AlertCircle, RefreshCw, HelpCircle, AlertTriangle, Flame, Star, ImageIcon, Building2, Rocket, ExternalLink, Plus, Edit3, Trash2, Github, Linkedin, Twitter, ChevronDown, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup, PendingSubmission, MicroCompany } from "./types";
import StartupArticle from "./components/StartupArticle";
import ApiDocs from "./components/ApiDocs";
import BlogIndex from "./components/BlogIndex";
import BlogPost from "./components/BlogPost";
import GiveawayBanner from "./components/GiveawayBanner";
import GiveawayPage from "./components/GiveawayPage";
import LaunchPage, { LaunchSpotlight } from "./components/LaunchPage";
import LaunchSubmissionForm from "./components/LaunchSubmissionForm";
import SubmissionForm from "./components/SubmissionForm";
import LiveStreamView from "./components/LiveStreamView";
import MicroCompanyForm from "./components/MicroCompanyForm";
import MicroBusinessSubmissionForm from "./components/MicroBusinessSubmissionForm";
import { LoginPage, SignupPage, SIGNUP_KEY, SIGNUP_URL } from "./components/AuthPages";
import fallbackStartups from "../startups.json";

import { auth, db, googleProvider, adminFetch } from "./firebase";
import { deleteUser, getAdditionalUserInfo, onAuthStateChanged, signInWithPopup, signOut, User } from "firebase/auth";
import { doc, deleteDoc, setDoc, collection, getDocs, onSnapshot, query } from "firebase/firestore";
import { LaunchRecord } from "./types";

// Helper to filter Cognition, Strip, duplicate Solugen, and visibility-restricted entries
function processStartupsList(rawList: Startup[], currentUserEmail?: string): Startup[] {
  if (!Array.isArray(rawList)) return [];

  const ADMIN_EMAIL = "pranesh.shivaraj.k@gmail.com";
  const isAdmin = currentUserEmail?.toLowerCase().trim() === ADMIN_EMAIL;

  // 0. Remove visibility:admin_only for non-admin users
  let filtered = rawList.filter((s) => {
    if (s.visibility === "admin_only" && !isAdmin) return false;
    return true;
  });

  // 1. Remove cognition and strip
  filtered = filtered.filter((s) => {
    const nameLower = (s.name || "").toLowerCase();
    const idLower = (s.id || "").toLowerCase();
    const isCognition = nameLower.includes("cognition") || idLower.includes("cognition");
    const isStrip = nameLower.includes("strip") || idLower.includes("strip");
    return !isCognition && !isStrip;
  });

  // 2. Deduplicate by id (keep first occurrence)
  const seenIds = new Set<string>();
  filtered = filtered.filter((s) => {
    const key = s.id ? s.id.toLowerCase().trim() : "";
    if (!key) return true;
    if (seenIds.has(key)) return false;
    seenIds.add(key);
    return true;
  });

  // 3. Deduplicate solugen by name (case-insensitive)
  const solugenItems = filtered.filter((s) => (s.name || "").toLowerCase().trim() === "solugen");
  if (solugenItems.length <= 1) {
    return filtered;
  }

  const keepItem = solugenItems.find((s) => s.id === "solugen") || solugenItems[0];
  return filtered.filter((s) => {
    const nameLower = (s.name || "").toLowerCase().trim();
    if (nameLower === "solugen") {
      return s.id === keepItem.id;
    }
    return true;
  });
}

const RECOGNIZED_SIZES = ["All", "Early Stage", "Micro", "Growth", "Scale-up"];

const RECOGNIZED_CATEGORIES = [
  "All",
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

const RECOGNIZED_TYPES = ["All", "Startups", "Micro SaaS"];

/** Matches a startup's industry string against a category name using CATEGORY_KEYWORDS */
function matchesCategoryIndustry(industry: string | undefined | null, categoryName: string): boolean {
  const ind = (industry || "").toLowerCase();
  const cat = (categoryName || "").toLowerCase();
  if (!ind || !cat) return false;
  if (ind.includes(cat) || cat.includes(ind)) return true;
  return (CATEGORY_KEYWORDS[categoryName] || []).some(kw => ind.includes(kw));
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "AI & Machine Learning": ["ai", "machine learning", "deep learning", "intelligence", "vector database", "inference"],
  "Cloud & Infrastructure": ["cloud computing", "cloud platform", "infrastructure", "cloud"],
  "Developer Tools": ["developer tools", "devtools", "saas", "dev tool", "open source backend", "user management", "authentication"],
  "Biotech & Life Sciences": ["biotech", "life science", "biology", "genomics", "life sciences"],
  "Aerospace & Defense": ["aerospace", "defense", "space", "aviation"],
  "Robotics & Automation": ["robot", "automation", "autonomous"],
  "FinTech": ["fintech", "fin tech", "financial", "payments"],
  "Cybersecurity": ["cyber", "security", "infosec"],
  "HR & Productivity": ["hr tech", "human resources", "productivity", "workforce", "hr"],
  "Creative & Design Tools": ["graphic design", "creative tools", "design", "creative"],
  "CleanTech & Climate": ["clean", "climate", "energy", "renewable", "sustainable"],
  "Quantum Computing": ["quantum"],
};

const CATEGORY_STARTUPS: Record<string, string[]> = {
  "AI & Machine Learning": [
    "anthropic", "pinecone", "replicate", "arcade-ai", "mercor", "thinking-machines-lab",
    "poka-labs", "scale-ai", "deepgram", "snapmagic", "testerarmy", "martini",
    "corelayer", "reframe", "synthetic-sciences", "valgo", "hillclimb", "caddy",
    "f2", "hera", "diligencesquared", "foresight", "theora", "preseen", "bitboard",
    "getcrux", "voicepanel", "pandasai", "upsolve-ai", "netter", "sharpe",
    "overstand-labs", "betterbasket"
  ],
  "Cloud & Infrastructure": [
    "modal", "supabase", "vercel", "clerk", "sails-co", "button-computer"
  ],
  "Developer Tools": [
    "replit", "optimizely", "cognito", "algolia", "retool", "gitprime", "mio",
    "flock-safety", "font-awesome", "chatfuel", "readme", "circuitlab", "rainforest",
    "simantic", "hyperprobe", "prized", "insforge", "gigacatalyst", "runtime",
    "openprose", "armature", "oddpool", "lamina-labs", "superlog", "atrisa",
    "zenbu", "lightsprint", "replicas", "stage", "aurorin-cad", "canary", "glue",
    "superset", "approxima", "visibl-semiconductors", "sparkles", "ashr", "zatanna",
    "21st", "sentrial", "rev1", "sonarly", "linzumi", "coasts", "rivet", "fastshot",
    "lemma", "perseus", "arcten", "specific", "sourcebot", "compyle", "atlasgrid",
    "minro", "daridev", "the-context-company", "locus", "movedot", "sol",
    "interfere", "stagewise", "floot", "idler",
    "segment", "mixpanel", "heap", "datost"
  ],
  "Biotech & Life Sciences": [
    "solugen", "benchling-1", "altos-labs", "vilya", "insitro",
    "colossal-biosciences", "egenesis", "mammoth-biosciences", "synthego"
  ],
  "Aerospace & Defense": ["anduril"],
  "Robotics & Automation": [],
  "FinTech": ["cohesion"],
  "Cybersecurity": ["antigen"],
  "HR & Productivity": ["rippling", "deel", "giveffect"],
  "Creative & Design Tools": ["canva", "zeplin", "povio", "shortkit", "aspect", "semiotic", "sigmanticai"],
  "CleanTech & Climate": [],
  "Quantum Computing": [],
};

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

const SLUG_TO_CATEGORY: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_SLUGS).map(([cat, slug]) => [slug, cat])
);

const CATEGORY_CONTENT: Record<string, { intro: string; editorial: string; faq?: { q: string; a: string }[] }> = {
  "AI & Machine Learning": {
    intro: "Explore our directory of AI and Machine Learning startups — companies building foundation models, LLMs, computer vision systems, vector databases, inference infrastructure, and vertical AI applications. These startups span generative AI, enterprise AI, robotics intelligence, and more.",
    editorial: "The AI and Machine Learning sector continues to attract the largest share of venture capital globally. From seed-stage foundation model labs to growth-stage enterprise AI platforms, this category covers the full spectrum of artificial intelligence innovation. Key sub-sectors include large language models (LLMs), computer vision, natural language processing, AI infrastructure (GPUs, vector databases), and vertical AI applications for healthcare, finance, legal, and creative industries.",
    faq: [
      { q: "What is the difference between AI and Machine Learning?", a: "AI (Artificial Intelligence) is the broad field of creating intelligent systems. Machine Learning is a subset of AI where systems learn from data without explicit programming. Deep Learning is a further subset using neural networks." },
      { q: "What are the top AI startup categories?", a: "Top categories include foundation models/LLMs, AI infrastructure, vertical AI applications (healthcare, legal, finance), computer vision, NLP, and AI-powered developer tools." },
      { q: "How much VC funding do AI startups raise?", a: "AI startups raised over $50 billion globally in 2024-2025, with foundation models and AI infrastructure capturing the largest rounds." },
    ]
  },
  "Cloud & Infrastructure": {
    intro: "Browse cloud computing and infrastructure startups — companies building cloud platforms, DevOps tools, database systems, networking solutions, and edge computing infrastructure that power the modern internet.",
    editorial: "Cloud and infrastructure startups form the backbone of the digital economy. This category includes cloud-native platforms, database systems (SQL, NoSQL, vector), DevOps and CI/CD tools, observability platforms, edge computing solutions, and content delivery networks. These companies typically serve developer and enterprise customers with infrastructure-as-a-service models.",
    faq: [
      { q: "What is cloud infrastructure?", a: "Cloud infrastructure refers to the hardware and software components needed for cloud computing — including servers, storage, networking, virtualization, and management software that enable on-demand computing resources." },
      { q: "What are the main types of cloud startups?", a: "Key types include IaaS (Infrastructure as a Service), PaaS (Platform as a Service), database-as-a-service, DevOps tools, observability platforms, and edge computing solutions." },
    ]
  },
  "Developer Tools": {
    intro: "Discover developer tools and DevTools startups — companies building IDEs, code editors, version control systems, API platforms, testing frameworks, monitoring tools, and productivity software for software engineers.",
    editorial: "Developer tools startups serve the growing global population of software engineers. This category encompasses API development platforms, code generation tools, testing and QA automation, performance monitoring, feature management, developer portals, and open-source infrastructure. Many DevTools companies use open-core business models with free tiers for individual developers and paid enterprise plans.",
    faq: [
      { q: "What are DevTools startups?", a: "DevTools (Developer Tools) startups build products that help software engineers write, test, deploy, and monitor code more efficiently. Examples include GitHub, GitLab, Datadog, and HashiCorp." },
      { q: "How do DevTools companies make money?", a: "Most use a freemium or open-core model — free for individual developers, with paid tiers for teams and enterprises needing advanced features, security, and support." },
    ]
  },
  "Biotech & Life Sciences": {
    intro: "Explore biotech and life sciences startups — companies advancing drug discovery, genomics, synthetic biology, medical devices, diagnostics, and therapeutic platforms that are transforming healthcare.",
    editorial: "The biotech and life sciences sector spans early-stage research to clinical-stage therapeutics. Key areas include CRISPR gene editing, mRNA therapeutics, AI-powered drug discovery, precision medicine, synthetic biology, and novel diagnostic platforms. These companies often require significant capital for R&D and clinical trials, with long development timelines but transformative potential.",
  },
  "Aerospace & Defense": {
    intro: "Discover aerospace and defense startups — companies building satellites, launch vehicles, space infrastructure, defense technology, drone systems, and advanced aviation solutions.",
    editorial: "The aerospace and defense startup ecosystem has expanded dramatically with declining launch costs and growing commercial space markets. Key segments include satellite manufacturing and operations, launch services, space situational awareness, defense technology (C4ISR, autonomous systems), advanced air mobility (eVTOL), and drone infrastructure.",
  },
  "Robotics & Automation": {
    intro: "Browse robotics and automation startups — companies developing industrial robots, collaborative robots (cobots), autonomous mobile robots (AMRs), robotic process automation (RPA), and intelligent automation platforms.",
    editorial: "Robotics and automation startups are transforming manufacturing, logistics, healthcare, and service industries. Key categories include industrial robotics, warehouse automation, last-mile delivery robots, surgical robots, exoskeletons, and software automation (RPA, workflow automation). Advances in AI vision and manipulation are expanding robotics capabilities beyond structured environments.",
  },
  "FinTech": {
    intro: "Explore FinTech startups — companies revolutionizing payments, banking, lending, insurance, wealth management, capital markets, and blockchain-based financial services.",
    editorial: "FinTech remains one of the most active VC categories globally. Key segments include payments infrastructure, neobanking, buy-now-pay-later (BNPL), embedded finance, insurance tech (InsurTech), wealth management (WealthTech), regulatory technology (RegTech), and blockchain/crypto infrastructure. FinTech startups often face significant regulatory requirements but address massive addressable markets.",
    faq: [
      { q: "What is FinTech?", a: "Financial Technology (FinTech) refers to companies that use technology to improve or automate financial services and processes, from mobile payments to algorithmic trading and cryptocurrency." },
      { q: "What are the biggest FinTech categories?", a: "Major categories include payments, digital banking, lending, insurance, wealth management, regulatory compliance, and blockchain/crypto infrastructure." },
    ]
  },
  "Cybersecurity": {
    intro: "Discover cybersecurity startups — companies building solutions for network security, endpoint protection, cloud security, identity management, threat intelligence, zero trust, and security operations.",
    editorial: "Cybersecurity startups address an ever-expanding threat landscape. Key categories include security information and event management (SIEM), extended detection and response (XDR), cloud security posture management (CSPM), identity and access management (IAM), zero-trust networking, application security (AppSec), and managed security services. The cybersecurity market continues to grow as organizations face increasing attack sophistication and regulatory pressure.",
    faq: [
      { q: "What is cybersecurity?", a: "Cybersecurity is the practice of protecting systems, networks, and programs from digital attacks. It encompasses technologies, processes, and controls designed to protect data confidentiality, integrity, and availability." },
      { q: "What are the main areas of cybersecurity?", a: "Key areas include network security, endpoint security, cloud security, application security, identity management, data security, and security operations/SOC." },
    ]
  },
  "HR & Productivity": {
    intro: "Browse HR and productivity startups — companies building workforce management platforms, collaboration tools, employee engagement solutions, talent acquisition software, and workplace productivity tools.",
    editorial: "HR and productivity startups serve the evolving workplace. Key segments include human resource information systems (HRIS), applicant tracking systems (ATS), performance management, employee engagement, collaboration platforms, project management tools, and workforce analytics. The shift to remote and hybrid work has accelerated demand for digital workplace solutions.",
  },
  "Creative & Design Tools": {
    intro: "Discover creative and design tool startups — companies building graphic design platforms, video editing software, 3D modeling tools, creative collaboration platforms, AI-powered creative tools, and digital asset management.",
    editorial: "Creative and design tools startups serve the growing creator economy and professional design market. Key categories include graphic design (Canva-style platforms), video editing and production, 3D modeling and rendering, UI/UX design tools, digital asset management (DAM), and AI-powered creative tools for image generation, video synthesis, and design automation.",
  },
  "CleanTech & Climate": {
    intro: "Explore CleanTech and climate tech startups — companies advancing renewable energy, carbon capture, electric vehicles, battery storage, sustainable materials, circular economy solutions, and climate analytics.",
    editorial: "CleanTech and climate tech represent one of the fastest-growing VC sectors. Key areas include renewable energy generation (solar, wind, geothermal), energy storage (lithium-ion, solid-state, flow batteries), electric vehicle infrastructure, carbon capture and removal, sustainable agriculture, green hydrogen, circular economy platforms, and climate risk analytics. These companies often combine deep tech with regulatory tailwinds.",
    faq: [
      { q: "What is CleanTech?", a: "Clean Technology (CleanTech) refers to products, services, and processes that use renewable materials and energy sources, reduce emissions, or minimize environmental impact through resource efficiency." },
      { q: "What is climate tech vs cleantech?", a: "Climate tech is a broader term encompassing technologies specifically focused on reducing greenhouse gas emissions and addressing climate change, while cleantech traditionally covers a wider range of environmental technologies including water, air, and waste." },
    ]
  },
  "Quantum Computing": {
    intro: "Discover quantum computing startups — companies building quantum processors, quantum annealers, error correction technology, quantum software platforms, and quantum-as-a-service solutions.",
    editorial: "Quantum computing startups are working to build the next paradigm of computation. Key approaches include superconducting qubits, trapped ions, photonic quantum computing, neutral atoms, and topological qubits. Beyond hardware, the ecosystem includes quantum software platforms, error correction, quantum networking, and quantum sensing. While still early-stage, quantum computing has potential applications in drug discovery, materials science, cryptography, and optimization.",
    faq: [
      { q: "What is quantum computing?", a: "Quantum computing uses quantum-mechanical phenomena like superposition and entanglement to perform computations that would be intractable for classical computers." },
      { q: "When will quantum computers be commercially useful?", a: "Estimates range from 2027-2035 for fault-tolerant quantum computers capable of solving practically useful problems beyond classical capabilities." },
    ]
  },
};

export default function App() {
  const location = useLocation();
  const { id: urlStartupId, slug: categorySlug } = useParams();
  const isMicroRoute = location.pathname.startsWith('/micro/');
  const isLaunchRoute = location.pathname === '/launch';
  const isLaunchSubmitRoute = location.pathname === '/launch/submit';
  const isCategoryRoute = location.pathname.startsWith('/category/');
  const urlMicroId = isMicroRoute ? urlStartupId : null;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [startups, setStartups] = useState<Startup[]>([]);
  const searchQuery = searchParams.get('q') || '';
  const selectedCategory = searchParams.get('industry') || 'All';
  const selectedSize = searchParams.get('stage') || 'All';
  const selectedType = searchParams.get('type') || 'All';

  const isFilterActive = !!(searchQuery || selectedCategory !== "All" || selectedSize !== "All" || selectedType !== "All");

  function matchesStage(stageValue: string): boolean {
    if (selectedSize === "All") return true;
    const v = stageValue.toLowerCase();
    const checks: Record<string, string[]> = {
      "Early Stage": ["seed", "pre-seed", "angel", "pre revenue", "early stage vc"],
      "Micro": ["micro", "solo", "bootstrapped", "side project"],
      "Growth": ["series a", "series b", "growth"],
      "Scale-up": ["series c", "series d", "series e", "series f", "series g", "series h", "series i", "series j", "late stage", "scale", "public"],
    };
    return checks[selectedSize]?.some(s => v.includes(s)) ?? false;
  }

  function updateFilter(key: string, value: string) {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (!value || value === 'All') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      return next;
    }, { replace: true });
  }

  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDropdown) return;
    const handler = () => setActiveDropdown(null);
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, [activeDropdown]);

  const [selectedStartupId, setSelectedStartupId] = useState<string | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill startup name if they click to submit straight from a searched non-existent name
  const [prefilledSubName, setPrefilledSubName] = useState("");

  // Live streaming temp IDs — supports multiple concurrent pipelines
  const [streamingTempIds, setStreamingTempIds] = useState<string[]>([]);
  const [minimizedTempIds, setMinimizedTempIds] = useState<string[]>([]);
  const streamConnectedResolveRef = useRef<Map<string, () => void>>(new Map());
  const tempIdToPendingIdRef = useRef<Map<string, string>>(new Map());
  const handleStreamConnected = useCallback((tempId: string) => {
    streamConnectedResolveRef.current.get(tempId)?.();
    streamConnectedResolveRef.current.delete(tempId);
  }, []);

  // Firebase auth state tracking
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isPurging, setIsPurging] = useState(false);

  const userEmail = currentUser?.email?.toLowerCase().trim();
  const isAuthorisedEditor = userEmail === "pranesh.shivaraj.k@gmail.com";

  // Anonymous visitors can browse every profile. A one-time prompt introduces
  // the limited-time lifetime Pro giveaway after their first profile view.
  const GIVEAWAY_PROMPT_KEY = "startupwiki:giveawayPromptShown:v2";
  const [showGiveawayPrompt, setShowGiveawayPrompt] = useState(false);

  const handleProfileNavigation = useCallback((path: string) => {
    navigate(path);
  }, [navigate]);

  // About page
  const [showAbout, setShowAbout] = useState(false);

  // API docs page
  const [showApiDocs, setShowApiDocs] = useState(false);

  // Category page state
  const [showCategory, setShowCategory] = useState(false);
  const [selectedCategoryRoute, setSelectedCategoryRoute] = useState<string | null>(null);

  // Blog page
  const [showBlog, setShowBlog] = useState(false);


  // Lifetime Pro giveaway page
  const [showGiveaway, setShowGiveaway] = useState(false);

  // Trending state
  const [trending, setTrending] = useState<any[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  // Admin approvals state
  const [showApprovals, setShowApprovals] = useState(false);
  const [showNoBanner, setShowNoBanner] = useState(false);
  const [pendingSubmissions, setPendingSubmissions] = useState<PendingSubmission[]>([]);

  const [approvingIds, setApprovingIds] = useState<string[]>([]);

  // Admin flags state
  const [showFlags, setShowFlags] = useState(false);

  const [flags, setFlags] = useState<any[]>([]);
  const [resolvingFlagId, setResolvingFlagId] = useState<string | null>(null);

  // Micro companies state
  const [microCompanies, setMicroCompanies] = useState<MicroCompany[]>([]);
  const [showMicroForm, setShowMicroForm] = useState(false);
  const [editingMicro, setEditingMicro] = useState<MicroCompany | null>(null);
  const [selectedMicroId, setSelectedMicroId] = useState<string | null>(null);
  const lastLuckyRef = useRef<string | null>(null);

  // Micro business submission state
  const [launches, setLaunches] = useState<LaunchRecord[]>([]);
  const [showMicroSubmissionForm, setShowMicroSubmissionForm] = useState(false);
  const [microSuggestions, setMicroSuggestions] = useState<any[]>([]);
  const [showMicroApprovals, setShowMicroApprovals] = useState(false);
  const [approvingMicroIds, setApprovingMicroIds] = useState<string[]>([]);

  // Scroll-to-top visibility
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 500);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Recent blog posts for homepage teaser
  const [recentBlogPosts, setRecentBlogPosts] = useState<any[]>([]);
  useEffect(() => {
    fetch('/api/blog/posts')
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => { if (Array.isArray(data)) setRecentBlogPosts(data.filter((p: any) => !p.draft).slice(0, 3)); })
      .catch(() => {});
  }, []);

  // Load pending submissions from Firestore for admin
  useEffect(() => {
    if (!isAuthorisedEditor) {
      setPendingSubmissions([]);
      return;
    }

    const q = query(collection(db, "suggestions"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: PendingSubmission[] = snapshot.docs.map(d => d.data() as PendingSubmission);
      setPendingSubmissions(list);
    }, (err) => {
      console.error("Failed to load suggestions:", err);
    });

    return () => unsubscribe();
  }, [isAuthorisedEditor]);

  useEffect(() => {
    if (!isAuthorisedEditor || !showFlags) {
      setFlags([]);
      return;
    }

    let cancelled = false;

    const fetchFlags = async () => {
      try {
        const res = await fetch("/api/flags");
        if (res.ok && !cancelled) {
          const data = await res.json();
          setFlags(data);
        }
      } catch (err) {
        console.error("Failed to load flags:", err);
      }
    };

    fetchFlags();

    return () => {
      cancelled = true;
    };
  }, [isAuthorisedEditor, showFlags]);

  // Load micro suggestions from Firestore for admin approval tab
  useEffect(() => {
    if (!isAuthorisedEditor) {
      setMicroSuggestions([]);
      return;
    }

    const q = query(collection(db, "unapproved_micro_businesses"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() as any }));
      setMicroSuggestions(list);
    }, (err) => {
      console.error("Failed to load micro suggestions:", err);
    });

    return () => unsubscribe();
  }, [isAuthorisedEditor]);

  // Load micro companies from Firestore
  useEffect(() => {
    const q = query(collection(db, "micro_companies"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() as MicroCompany }));
      setMicroCompanies(list);
    }, (err) => {
      console.error("Failed to load micro companies:", err);
    });
    return () => unsubscribe();
  }, []);

  const handleResolveFlag = async (flagId: string) => {
    if (!currentUser) return;
    setResolvingFlagId(flagId);
    try {
      const res = await fetch(`/api/flags/${flagId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolvedBy: currentUser.email })
      });
      if (res.ok) {
        setFlags(prev => prev.map(f => f.id === flagId ? { ...f, status: "resolved", resolvedAt: new Date().toISOString(), resolvedBy: currentUser.email } : f));
      }
    } catch (err) {
      console.error("Failed to resolve flag:", err);
    } finally {
      setResolvingFlagId(null);
    }
  };

  // Load active, verified product launches for the launch board.
  useEffect(() => {
    fetch("/api/launches")
      .then((res) => res.ok ? res.json() : Promise.reject())
      .then((data) => { if (Array.isArray(data)) setLaunches(data); })
      .catch(() => setLaunches([]));
  }, []);

  // Trending — single fetch on mount (no polling, endpoint not yet implemented)
  useEffect(() => {
    setTrendingLoading(false);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    const timeout = setTimeout(() => setAuthLoading(false), 5000);
    return () => { unsubscribe(); clearTimeout(timeout); };
  }, []);

  // Show the giveaway prompt once after the first profile view in this browser.
  // Mark it as shown only when it is actually displayed, so re-renders cannot
  // cancel the timer after consuming the one-time flag.
  useEffect(() => {
    if (authLoading || currentUser || (!selectedStartupId && !selectedMicroId)) return;
    const profileLoaded = selectedStartupId
      ? startups.some((startup) => startup.id === selectedStartupId)
      : microCompanies.some((company) => company.id === selectedMicroId);
    if (!profileLoaded) return;

    const timer = window.setTimeout(() => {
      try {
        if (localStorage.getItem(GIVEAWAY_PROMPT_KEY) === "1") return;
        localStorage.setItem(GIVEAWAY_PROMPT_KEY, "1");
      } catch {
        // Without localStorage, this remains a once-per-session prompt.
      }
      setShowGiveawayPrompt(true);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [authLoading, currentUser, selectedStartupId, selectedMicroId, startups.length, microCompanies.length]);

  // Sync URL to state for deep-linking
  useEffect(() => {
    if (urlMicroId) {
      setSelectedMicroId(urlMicroId);
      setSelectedStartupId(null);
      setShowAbout(false);
      setShowApiDocs(false);
      setShowGiveaway(false);
    } else if (urlStartupId) {
      setSelectedStartupId(urlStartupId);
      setSelectedMicroId(null);
      setShowAbout(false);
      setShowApiDocs(false);
      setShowGiveaway(false);
    } else if (location.pathname === '/about') {
      setShowAbout(true);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setSelectedStartupId(null);
    } else if (location.pathname === '/api-docs') {
      setShowApiDocs(true);
      setShowAbout(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setSelectedStartupId(null);
    } else if (location.pathname === '/launch/submit') {
      setShowAbout(false);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setShowCategory(false);
      setSelectedStartupId(null);
      setSelectedMicroId(null);
    } else if (location.pathname === '/launch') {
      setShowAbout(false);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setShowCategory(false);
      setSelectedStartupId(null);
      setSelectedMicroId(null);
    } else if (location.pathname === '/giveaway') {
      setShowAbout(false);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowCategory(false);
      setSelectedStartupId(null);
      setSelectedMicroId(null);
    } else if (location.pathname === '/blog' || location.pathname.startsWith('/blog/')) {
      setShowBlog(true);
      setShowAbout(false);
      setShowApiDocs(false);
      setShowGiveaway(false);
      setShowCategory(false);
      setSelectedStartupId(null);
    } else if (isCategoryRoute && categorySlug) {
      const resolvedCategory = SLUG_TO_CATEGORY[categorySlug] || null;
      setShowCategory(true);
      setSelectedCategoryRoute(resolvedCategory);
      setShowAbout(false);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setSelectedStartupId(null);
      // Apply the category filter
      if (resolvedCategory && resolvedCategory !== 'All') {
        setSearchParams(prev => {
          const next = new URLSearchParams(prev);
          next.set('industry', resolvedCategory);
          return next;
        }, { replace: true });
      }
    } else {
      setSelectedStartupId(null);
      setShowAbout(false);
      setShowApiDocs(false);
      setShowBlog(false);
      setShowGiveaway(false);
      setShowCategory(false);
      setSelectedCategoryRoute(null);
    }
  }, [urlStartupId, urlMicroId, categorySlug, isCategoryRoute, location.pathname]);


  // Where the user was heading before auth. goToLogin records it so returning
  // users can be sent back there after a successful sign-in.
  const authReturnPath = () => {
    const from = (location.state as { from?: string } | null)?.from;
    return from && from !== "/login" ? from : "/";
  };

  // Navigate to the login page while remembering the page the user came from
  // (e.g. /launch/submit), so auth doesn't strand them on /login.
  const goToLogin = () => {
    navigate("/login", { state: { from: location.pathname + location.search } });
  };

  const handleSignIn = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (getAdditionalUserInfo(cred)?.isNewUser) {
        // A fresh Google account is only legitimate when created through the
        // keyed signup page. Signing in as a new user anywhere else (e.g. the
        // login page) is unauthorized: delete the account and route the
        // visitor to the signup page instead.
        const onSignupPage = location.pathname === "/signup" && location.search === `?key=${SIGNUP_KEY}`;
        if (!onSignupPage) {
          try {
            await deleteUser(cred.user);
          } catch (deleteErr) {
            console.error("Browser could not remove unauthorized new account; trying server cleanup:", deleteErr);
            try {
              await adminFetch("/api/auth/remove-new-user", { method: "POST" });
            } catch (serverErr) {
              console.error("Server could not remove unauthorized new account:", serverErr);
            }
          }
          await signOut(auth).catch(() => {});
          navigate(SIGNUP_URL, { replace: true });
          return;
        }
        // Legitimate signup: the popup just created the account, so keep the
        // user signed in. SignupPage sees the new session and walks them
        // through the newsletter step, then on to /launch/submit.
        return;
      }
      // Returning user: leave the login page and head back where they started.
      navigate(authReturnPath(), { replace: true });
    } catch (err: any) {
      if (err.code === 'auth/popup-blocked') {
        setError("Sign in popup was blocked. Please allow popups for this site and try again.");
      } else if (err.code === 'auth/popup-closed-by-user') {
        // User closed the popup, no need to show an error
      } else {
        setError("Sign in failed: " + err.message);
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/');
    } catch (err: any) {
      setError("Sign out failed: " + err.message);
    }
  };

  // Helper: write a startup to Firebase (no-op if not logged in)
  const syncToFirebase = useCallback(async (startup: Startup) => {
    if (!currentUser) return;
    try {
      await setDoc(doc(db, "startups", startup.id), {
        ...startup,
        schemaVersion: 1,
        createdBy: startup.createdBy || currentUser.uid,
        creatorEmail: startup.creatorEmail || currentUser.email || ""
      });
    } catch (e) {
      console.error("Firebase sync failed:", e);
    }
  }, [currentUser]);

  // Cache startups to avoid unnecessary re-renders
  const startupCache = useRef<string>("");

  // Load startups: Firestore snapshot listener (realtime, zero polling) or server fallback
  useEffect(() => {
    if (currentUser) {
      setIsLoading(true);
      const q = query(collection(db, "startups"));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list: Startup[] = snapshot.docs.map(d => d.data() as Startup);
        const processed = processStartupsList(list, currentUser.email || undefined);
        const cacheKey = JSON.stringify(processed.map(s => s.id + s.lastUpdated));
        if (cacheKey !== startupCache.current) {
          startupCache.current = cacheKey;
          // Use Firestore data if non-empty, otherwise fall back to bundled JSON
          if (processed.length > 0) {
            setStartups(processed);
          } else {
            setStartups(processStartupsList(fallbackStartups as unknown as Startup[], currentUser.email || undefined));
          }
        }
        setIsLoading(false);
      }, async (err) => {
        console.error("Firebase listener failed:", err);
        // Fallback 1: single fetch from server API
        try {
          const res = await fetch("/api/startups");
          if (res.ok) {
            const list: Startup[] = await res.json();
            setStartups(processStartupsList(list, currentUser?.email));
            setIsLoading(false);
            return;
          }
        } catch (_) {}
        // Fallback 2: use bundled JSON snapshot (works on Vercel without a server)
        const list = fallbackStartups as unknown as Startup[];
        setStartups(processStartupsList(list, currentUser?.email));
        setIsLoading(false);
      });
      return () => unsubscribe();
    } else {
      // Not logged in: try server API, fall back to bundled JSON
      setIsLoading(true);
      fetch("/api/startups").then(res => {
        if (res.ok) return res.json();
        throw new Error("Server returned " + res.status);
      }).then(list => {
        if (Array.isArray(list)) {
          setStartups(processStartupsList(list));
        }
      }).catch(() => {
        setStartups(processStartupsList(fallbackStartups as unknown as Startup[]));
      }).finally(() => setIsLoading(false));
    }
  }, [currentUser]);

  // Automated DB Cleanup Routine (safely runs when matching items are owned by the active user to avoid rules errors)
  useEffect(() => {
    if (startups.length === 0 || !currentUser) return;

    const cleanup = async () => {
      // Find unwanted entries that were created by the current user so they can be deleted safely
      const cognitionOwned = startups.filter(s => (s.name.toLowerCase().includes("cognition") || s.id.toLowerCase().includes("cognition")) && s.createdBy === currentUser.uid);
      const stripOwned = startups.filter(s => (s.name.toLowerCase().includes("strip") || s.id.toLowerCase().includes("strip")) && s.createdBy === currentUser.uid);
      const solugenItems = startups.filter(s => s.name.toLowerCase().trim() === "solugen");

      // 1. Delete Cognition & Strip(pe) created by current user
      for (const item of [...cognitionOwned, ...stripOwned]) {
        console.log(`[Auto Cleanup] Deleting owned unwanted database item: ${item.name} (${item.id})`);
        try {
          await deleteDoc(doc(db, "startups", item.id));
        } catch (e) {
          console.log("Auto Cleanup skipped or succeeded via different session:", e);
        }
      }

      // 2. Delete duplicate Solugen entries created by current user (keep only one, prefer id = "solugen")
      if (solugenItems.length > 1) {
        const originalIndex = solugenItems.findIndex(s => s.id === "solugen");
        const keepItem = originalIndex !== -1 ? solugenItems[originalIndex] : solugenItems[0];
        const duplicatesOwned = solugenItems.filter(s => s.id !== keepItem.id && s.createdBy === currentUser.uid);

        for (const item of duplicatesOwned) {
          console.log(`[Auto Cleanup] Deleting duplicate Solugen entry created by user: ${item.id}`);
          try {
            await deleteDoc(doc(db, "startups", item.id));
          } catch (e) {
            console.log("Auto Cleanup duplicate delete skipped:", e);
          }
        }
      }
    };

    cleanup();
  }, [startups, currentUser]);

  // Filter listings based on category selection & search input
  const filteredStartups = startups.filter((startup) => {
    const query = searchQuery.toLowerCase().trim();
    const industry = (startup.industry || "").toLowerCase();
    
    // Category check
    const matchesCategory = selectedCategory === "All" || 
      industry.includes(selectedCategory.toLowerCase()) ||
      (CATEGORY_KEYWORDS[selectedCategory]?.some(kw => industry.includes(kw)) ?? false);

    if (!matchesCategory) return false;

    // Size check
    if (!matchesStage(startup.profile?.header?.stage || "")) return false;

    if (!query) return true;

    return (
      (startup.name || "").toLowerCase().includes(query) ||
      industry.includes(query) ||
      (startup.tagline || "").toLowerCase().includes(query) ||
      (startup.elevatorPitch || "").toLowerCase().includes(query)
    );
  });

  // Sort startups by lastUpdated (newest first) for the sliding bar
  const sortedStartups = [...startups].sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());

  // Fill a carousel with up to `limit` profiles by walking quality brackets from
  // highest to lowest, sorting each bracket by recency (lastUpdated desc). Falls
  // through to lower brackets until the requested count is reached or the pool
  // is exhausted.
  function fillByQualityTiers(pool: Startup[], limit: number = 10): Startup[] {
    const sortedByTime = [...pool].sort(
      (a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime()
    );
    const brackets: ((s: Startup) => boolean)[] = [
      (s) => (s.profileQuality ?? 0) >= 1,
      (s) => (s.profileQuality ?? 0) >= 0.95,
      (s) => (s.profileQuality ?? 0) >= 0.9,
      (s) => (s.profileQuality ?? 0) >= 0.85,
      (s) => (s.profileQuality ?? 0) >= 0.8,
      (_s) => true,
    ];
    const picked: Startup[] = [];
    const used = new Set<string>();
    for (const matches of brackets) {
      if (picked.length >= limit) break;
      for (const s of sortedByTime) {
        if (picked.length >= limit) break;
        const key = s.id || s.name;
        if (!key || used.has(key)) continue;
        if (matches(s)) {
          picked.push(s);
          used.add(key);
        }
      }
    }
    return picked;
  }

  // Filtered micro companies (only when Micro SaaS type is selected)
  const filteredMicroCompanies = selectedType === "Micro SaaS"
    ? microCompanies.filter(mc => {
        // Text search
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const matchesText = mc.name.toLowerCase().includes(q) ||
            mc.oneSentencePitch.toLowerCase().includes(q) ||
            mc.frontendBackend.toLowerCase().includes(q) ||
            mc.thirdPartyApis.toLowerCase().includes(q);
          if (!matchesText) return false;
        }

        // Industry check — search micro's text fields for category keywords
        if (selectedCategory !== "All") {
          const mcText = (mc.name + " " + mc.oneSentencePitch + " " + (mc.frontendBackend || "") + " " + (mc.thirdPartyApis || "") + " " + (mc.databaseHosting || "")).toLowerCase();
          const matchesIndustry = mcText.includes(selectedCategory.toLowerCase()) ||
            (CATEGORY_KEYWORDS[selectedCategory]?.some(kw => mcText.includes(kw)) ?? false);
          if (!matchesIndustry) return false;
        }

        // Stage check — map micro's status to stage keywords
        if (selectedSize !== "All" && !matchesStage(mc.status || "")) return false;

        return true;
      })
    : [];

  // Display items: search results (startups only) or recently added startups
  const displayItems: any[] = isFilterActive
    ? selectedType === "Micro SaaS"
      ? filteredMicroCompanies
      : filteredStartups.map(s => {
          const t = (trending as any[]).find(t => t.id === s.id);
          return { ...s, starCount: t?.starCount ?? 0, trendingScore: t?.trendingScore ?? 0 };
        })
    : fillByQualityTiers(sortedStartups, 30);

  // Tiered top 10 for the carousel — highest quality brackets first, recency within (only when not filtering)
  const recentStartups = sortedStartups.slice(0, 10);

  const handleCreateSuccess = (newStartup: Startup) => {
    setStartups((prev) => [newStartup, ...prev]);
    setIsSubmitOpen(false);
    navigate('/startup/' + newStartup.id);
    syncToFirebase(newStartup);
  };

  const handleRefineSuccess = (updatedStartup: Startup) => {
    setStartups((prev) =>
      prev.map((s) => (s.id === updatedStartup.id ? updatedStartup : s))
    );
    syncToFirebase(updatedStartup);
  };

  const handleDeleteSuccess = (id: string) => {
    setStartups((prev) => prev.filter((s) => s.id !== id));
    navigate('/');
  };

  const handlePurgeAll = async () => {
    if (!window.confirm("ARE YOU ABSOLUTELY SURE YOU WANT TO PERMANENTLY DELETE ALL ARTICLES FROM THE DATABASE? This cannot be undone.")) {
      return;
    }
    if (!window.confirm(`This will permanently delete ALL ${startups.length} articles. Are you really sure?`)) {
      return;
    }
    
    setIsPurging(true);
    setError(null);
    try {
      const results = await Promise.allSettled(startups.map(async (startup) => {
        await adminFetch(`/api/startups/${startup.id}`, { method: "DELETE" });
        const startupRef = doc(db, "startups", startup.id);
        await deleteDoc(startupRef).catch(() => {});
      }));
      const failed = results.filter(r => r.status === "rejected").length;
      if (failed > 0) {
        setError(`Purge completed with ${failed} failure(s).`);
      }
      setStartups([]);
      navigate('/');
    } catch (err: any) {
      setError("Failed to purge articles: " + (err.message || err));
    } finally {
      setIsPurging(false);
    }
  };

  // Approve a pending submission — triggers pipeline, keeps LiveStreamView alive for banner/attribution
  const handleApproveSubmission = async (pending: PendingSubmission) => {
    if (!currentUser || !isAuthorisedEditor) return;

    const tempId = "job_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();
    tempIdToPendingIdRef.current.set(tempId, pending.id);
    setApprovingIds(prev => [...prev, pending.id]);
    setStreamingTempIds(prev => [...prev, tempId]);
    setShowApprovals(false);
    setShowFlags(false);
    setShowMicroApprovals(false);

    // Wait for LiveStreamView to mount and establish SSE connection (with timeout)
    await Promise.race([
      new Promise<void>(resolve => {
        streamConnectedResolveRef.current.set(tempId, resolve);
      }),
      new Promise<void>(resolve => setTimeout(() => resolve(), 10000))
    ]);

    // Mark as generating in Firestore
    await setDoc(doc(db, "suggestions", pending.id), {
      status: "generating",
      approvedBy: currentUser.email,
      approvedAt: new Date().toISOString()
    }, { merge: true }).catch(() => {});

    try {
      const response = await fetch("/api/startups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: pending.name,
            industry: pending.industry,
            elevatorPitch: pending.elevatorPitch || "",
            tagline: "",
            foundedYear: "",
            location: "",
            founders: "",
            websiteUrl: "",
            answers: {},
            skipClarification: true,
            tempId,
            suggestionId: pending.id
          }),
      });

      if (!response.ok) {
        let errorMessage = "Generation failed.";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch {}
        throw new Error(errorMessage);
      }

      // Don't auto-mark completed — LiveStreamView's "Save to Directory" handles that
      // Don't remove from streamingTempIds — keep LiveStreamView alive for banner/attribution
    } catch (err: any) {
      console.error("Generation failed:", err);
    } finally {
      setApprovingIds(prev => prev.filter(id => id !== pending.id));
    }
  };

  // Delete a failed submission
  const handleDeleteSuggestion = async (pending: PendingSubmission) => {
    await deleteDoc(doc(db, "suggestions", pending.id)).catch(() => {});
    setPendingSubmissions(prev => prev.filter(s => s.id !== pending.id));
  };

  // Reject a pending submission
  const handleRejectSubmission = async (pending: PendingSubmission) => {
    if (!isAuthorisedEditor) return;
    await setDoc(doc(db, "suggestions", pending.id), {
      status: "rejected"
    }, { merge: true }).catch(() => {});
  };

  // Approve a micro business application (creates micro company entry in Firestore)
  const handleApproveMicroSuggestion = async (sug: any) => {
    if (!isAuthorisedEditor) return;
    setApprovingMicroIds(prev => [...prev, sug.id]);
    try {
      const mcName = (sug.name || "").trim();
      const mcId = mcName.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
      let finalId = mcId;
      let count = 1;
      while (microCompanies.some(m => m.id === finalId)) {
        finalId = `${mcId}-${count}`;
        count++;
      }

      const micro: MicroCompany = {
        id: finalId,
        name: sug.name,
        logoEmoji: sug.logoEmoji || "🚀",
        launchDate: "",
        status: "Active",
        founderTwitter: sug.founderTwitter || "",
        founderLinkedIn: sug.founderLinkedIn || "",
        founderGithub: sug.founderGithub || "",
        oneSentencePitch: sug.oneSentencePitch || "",
        frontendBackend: sug.frontendBackend || "",
        databaseHosting: sug.databaseHosting || "",
        thirdPartyApis: sug.thirdPartyApis || "",
        pmfIndicators: "",
        launchHistory: "",
        distributionChannels: "",
        pricingModel: sug.pricingModel || "",
        fundingType: sug.fundingType || "Self-Funded / Bootstrapped",
        screenshotImage: sug.screenshotImage || "",
        submitterEmail: sug.submitterEmail || "",
        lastUpdated: new Date().toISOString(),
        createdBy: currentUser?.email || "admin",
      };

      await setDoc(doc(db, "micro_companies", finalId), micro);
      await deleteDoc(doc(db, "unapproved_micro_businesses", sug.id));

      setMicroSuggestions(prev => prev.filter(s => s.id !== sug.id));
      setMicroCompanies(prev => [micro, ...prev]);
    } catch (err) {
      console.error("Failed to approve micro suggestion:", err);
    } finally {
      setApprovingMicroIds(prev => prev.filter(id => id !== sug.id));
    }
  };

  // Reject a micro business application
  const handleRejectMicroSuggestion = async (sug: any) => {
    if (!isAuthorisedEditor) return;
    try {
      await deleteDoc(doc(db, "unapproved_micro_businesses", sug.id));
      setMicroSuggestions(prev => prev.filter(s => s.id !== sug.id));
    } catch (err) {
      console.error("Failed to reject micro suggestion:", err);
    }
  };

  // Delete a micro business application
  const handleDeleteMicroSuggestion = async (sug: any) => {
    if (!isAuthorisedEditor) return;
    try {
      await deleteDoc(doc(db, "unapproved_micro_businesses", sug.id));
      setMicroSuggestions(prev => prev.filter(s => s.id !== sug.id));
    } catch (err) {
      console.error("Failed to delete micro suggestion:", err);
    }
  };

  // Boost a micro company — sets boostedUntil to 1 hour from now
  const handleBoostMicro = async (mc: MicroCompany) => {
    if (!isAuthorisedEditor) return;
    const boostedUntil = new Date(Date.now() + 3600000).toISOString();
    try {
      await setDoc(doc(db, "micro_companies", mc.id), { boostedUntil }, { merge: true });
      setMicroCompanies(prev => prev.map(m => m.id === mc.id ? { ...m, boostedUntil } : m));
    } catch (err) {
      console.error("Failed to boost micro company:", err);
    }
  };

  // Top 8 micro companies for main page: boosted (non-expired) first, then most recent
  const displayMicroCompanies = (() => {
    const now = Date.now();
    const boosted = microCompanies.filter(mc => mc.boostedUntil && new Date(mc.boostedUntil).getTime() > now);
    const rest = microCompanies.filter(mc => !mc.boostedUntil || new Date(mc.boostedUntil).getTime() <= now);
    rest.sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
    return [...boosted, ...rest].slice(0, 8);
  })();

  // Safe fetch single startup by ID
  const selectedStartup = startups.find((s) => s.id === selectedStartupId);
  const selectedMicro = microCompanies.find((m) => m.id === selectedMicroId);

  // Resolve similar startups for the selected startup: explicit similarStartupIds
  // first, falling back to same-industry companies (best profileQuality first).
  const similarStartups: Startup[] = useMemo(() => {
    if (!selectedStartup) return [];
    const byId = (selectedStartup.similarStartupIds || [])
      .map(id => startups.find(s => s.id === id))
      .filter((s): s is Startup => s !== undefined);
    if (byId.length >= 3) return byId;
    const fallback = startups
      .filter(s => s.id !== selectedStartup.id && s.industry && s.industry === selectedStartup.industry)
      .sort((a, b) => (b.profileQuality || 0) - (a.profileQuality || 0))
      .slice(0, 5 - byId.length);
    return [...byId, ...fallback];
  }, [selectedStartup, startups]);

  // Update meta tags for SEO based on selected startup
  useEffect(() => {
    const setMeta = (attr: string, name: string, content: string) => {
      if (!content) return;
      const key = attr === 'property' ? 'property' : 'name';
      let el = document.querySelector(`meta[${key}="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(key, name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const removeMeta = (attr: string, name: string) => {
      const key = attr === 'property' ? 'property' : 'name';
      const el = document.querySelector(`meta[${key}="${name}"]`);
      if (el) el.remove();
    };

    if (selectedMicro) {
      document.title = `${selectedMicro.name} - StartupWiki | Micro SaaS`;
      setMeta('name', 'description', selectedMicro.oneSentencePitch || '');
      setMeta('property', 'og:title', `${selectedMicro.name} - StartupWiki`);
      setMeta('property', 'og:description', selectedMicro.oneSentencePitch || '');
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:url', window.location.href);
      setMeta('name', 'twitter:card', 'summary_large_image');
      setMeta('name', 'twitter:title', `${selectedMicro.name} - StartupWiki`);
      setMeta('name', 'twitter:description', selectedMicro.oneSentencePitch || '');
    } else if (selectedStartup) {
      document.title = `${selectedStartup.name} - StartupWiki | AI Startup Research Directory`;
      setMeta('name', 'description', selectedStartup.elevatorPitch || selectedStartup.tagline || '');
      setMeta('property', 'og:title', `${selectedStartup.name} - StartupWiki`);
      setMeta('property', 'og:description', selectedStartup.elevatorPitch || selectedStartup.tagline || '');
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:url', window.location.href);
      setMeta('name', 'twitter:card', 'summary_large_image');
      setMeta('name', 'twitter:title', `${selectedStartup.name} - StartupWiki`);
      setMeta('name', 'twitter:description', selectedStartup.elevatorPitch || selectedStartup.tagline || '');
    } else if (location.pathname === '/api-docs') {
      document.title = 'API Docs - StartupWiki | Free Startup Research API';
      setMeta('name', 'description', 'Free and open API for StartupWiki — access AI-researched startup profiles, funding data, financial metrics, and more. No API key required.');
      setMeta('property', 'og:title', 'API Docs - StartupWiki');
    } else if (location.pathname === '/about') {
      document.title = 'About - StartupWiki | AI Startup Research Directory';
      setMeta('name', 'description', 'StartupWiki is a community-driven AI-powered research directory of global startup ventures.');
      setMeta('property', 'og:title', 'About - StartupWiki');
    } else if (location.pathname === '/blog') {
      document.title = 'Blog - StartupWiki | Insights & Updates';
      setMeta('name', 'description', 'Insights, deep dives, and updates from the StartupWiki team.');
      setMeta('property', 'og:title', 'Blog - StartupWiki');
    } else if (location.pathname === '/startups') {
      document.title = 'All Startups A-Z - StartupWiki Directory';
      setMeta('name', 'description', `Complete A-Z directory of all ${startups.length} startups on StartupWiki with AI-researched profiles, funding data and competitive analysis.`);
      setMeta('property', 'og:title', 'All Startups A-Z - StartupWiki');
    } else if (location.pathname === '/launch/submit') {
      document.title = 'Submit a Launch - StartupWiki';
      setMeta('name', 'description', 'Submit your product to the StartupWiki launch board — verify the Featured on StartupWiki badge on your website and get discovered by the community.');
      setMeta('property', 'og:title', 'Submit a Launch - StartupWiki');
      setMeta('name', 'robots', 'noindex');
    } else if (location.pathname === '/launch') {
      document.title = 'Launch Board - StartupWiki | Discover New Products';
      setMeta('name', 'description', 'Discover and upvote new products from independent makers and ambitious startups on the StartupWiki launch board.');
      setMeta('property', 'og:title', 'Launch Board - StartupWiki');
      setMeta('property', 'og:description', 'Discover and upvote new products from independent makers and ambitious startups on the StartupWiki launch board.');
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:url', window.location.href);
      setMeta('name', 'twitter:card', 'summary_large_image');
      setMeta('name', 'twitter:title', 'Launch Board - StartupWiki');
      setMeta('name', 'twitter:description', 'Discover and upvote new products from independent makers and ambitious startups on the StartupWiki launch board.');
    } else if (location.pathname === '/giveaway') {
      setMeta('name', 'description', 'Get the magic sign-up link for a limited-time giveaway of lifetime StartupWiki Pro subscriptions by subscribing to the StartupWiki Substack.');
      setMeta('property', 'og:title', 'Lifetime Pro Giveaway - StartupWiki');
      setMeta('property', 'og:description', 'A limited-time giveaway of lifetime StartupWiki Pro subscriptions for Substack subscribers.');
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:url', window.location.href);
      setMeta('name', 'twitter:card', 'summary_large_image');
      setMeta('name', 'twitter:title', 'Lifetime Pro Giveaway - StartupWiki');
      setMeta('name', 'twitter:description', 'Get the magic sign-up link by subscribing to the StartupWiki Substack.');
    } else if (isCategoryRoute && selectedCategoryRoute) {
      const catName = selectedCategoryRoute;
      const content = CATEGORY_CONTENT[catName];
      const catDesc = content?.intro || `Browse our directory of ${catName} startups with AI-researched profiles.`;
      document.title = `${catName} Startups - StartupWiki Directory`;
      setMeta('name', 'description', catDesc);
      setMeta('property', 'og:title', `${catName} Startups - StartupWiki`);
      setMeta('property', 'og:description', catDesc);
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:url', window.location.href);
      setMeta('name', 'twitter:card', 'summary_large_image');
      setMeta('name', 'twitter:title', `${catName} Startups - StartupWiki`);
      setMeta('name', 'twitter:description', catDesc);
      if (filteredStartups.length === 0) {
        setMeta('name', 'robots', 'noindex');
      } else {
        removeMeta('name', 'robots');
      }
    } else if (urlStartupId && startups.length > 0 && !selectedStartup) {
      document.title = 'Startup not found - StartupWiki';
      setMeta('name', 'description', 'The requested startup profile could not be found.');
      setMeta('name', 'robots', 'noindex');
    } else {
      document.title = 'StartupWiki - AI-Powered Startup Research Directory';
      removeMeta('property', 'og:title');
      removeMeta('name', 'description');
      removeMeta('property', 'og:description');
      removeMeta('name', 'robots');
      removeMeta('property', 'og:type');
      removeMeta('property', 'og:url');
      removeMeta('name', 'twitter:card');
      removeMeta('name', 'twitter:title');
      removeMeta('name', 'twitter:description');
    }

    // JSON-LD structured data
    const existingLd = document.querySelector('script[type="application/ld+json"]');
    if (existingLd) existingLd.remove();

    const ldScript = document.createElement('script');
    ldScript.type = 'application/ld+json';
    if (selectedMicro) {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": `${selectedMicro.name} - StartupWiki`,
        "description": selectedMicro.oneSentencePitch || '',
        "url": window.location.href,
        "about": {
          "@type": "Organization",
          "name": selectedMicro.name,
          "description": selectedMicro.oneSentencePitch || '',
        }
      });
    } else if (selectedStartup) {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": `${selectedStartup.name} - StartupWiki`,
        "description": selectedStartup.elevatorPitch || selectedStartup.tagline || '',
        "url": window.location.href,
        "about": {
          "@type": "Organization",
          "name": selectedStartup.name,
          "description": selectedStartup.tagline || '',
          "industry": selectedStartup.industry,
        }
      });
    } else if (location.pathname === '/api-docs') {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": "API Docs - StartupWiki",
        "description": "Free and open API for StartupWiki — access AI-researched startup profiles with no API key required.",
      });
    } else if (location.pathname === '/about') {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": "About - StartupWiki",
        "description": "StartupWiki is a community-driven AI-powered research directory of global startup ventures.",
      });
    } else if (location.pathname === '/blog') {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": "Blog - StartupWiki",
        "description": "Insights, deep dives, and updates from the StartupWiki team.",
      });
    } else if (location.pathname === '/launch') {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": ["CollectionPage", "ItemList"],
        "name": "StartupWiki Launch Board",
        "description": "Discover and upvote new products from independent makers and ambitious startups.",
        "url": window.location.href,
      });
    } else if (location.pathname === '/giveaway') {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": "Lifetime Pro Giveaway - StartupWiki",
        "description": "A limited-time giveaway of lifetime StartupWiki Pro subscriptions for Substack subscribers.",
        "url": window.location.href,
      });
    } else if (isCategoryRoute && selectedCategoryRoute) {
      const catName = selectedCategoryRoute;
      const content = CATEGORY_CONTENT[catName];
      const catDesc = content?.intro || `Browse our directory of ${catName} startups.`;
      const filteredForSchema = filteredStartups.slice(0, 30).map((s, i) => ({
        "@type": "ListItem",
        "position": i + 1,
        "item": {
          "@type": "Organization",
          "name": s.name,
          "url": `${window.location.origin}/startup/${encodeURIComponent(s.id)}`,
          "description": s.tagline || s.elevatorPitch || '',
        }
      }));
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": ["CollectionPage", "ItemList"],
        "name": `${catName} Startups Directory`,
        "description": catDesc,
        "url": window.location.href,
        "numberOfItems": filteredStartups.length,
        "itemListElement": filteredForSchema,
        "breadcrumb": {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": window.location.origin + "/" },
            { "@type": "ListItem", "position": 2, "name": catName, "item": window.location.href }
          ]
        }
      });
    } else {
      ldScript.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "StartupWiki",
        "description": "AI-Powered Startup Research Directory",
        "url": window.location.origin + "/",
      });
    }
    document.head.appendChild(ldScript);
  }, [selectedMicro, selectedStartup, urlStartupId, startups.length, location.pathname, isCategoryRoute, selectedCategoryRoute, filteredStartups]);

  return (
    <div className="min-h-screen bg-[#f6f6ef] pb-16 text-[#1a1a1a]">
      
      {/* Dynamic Top Authentication Navigation Bar (Minimalist Light Theme Style) */}
      <div className="w-full bg-white sticky top-0 z-40 border-b border-[#e0e0d8] min-h-11 flex items-center py-1">
        <div className="mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 sm:gap-3 flex-wrap">
            <button
              onClick={() => {
                navigate('/');
                setStreamingTempIds([]);
                setMinimizedTempIds([]);
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                setShowMicroForm(false);
                setEditingMicro(null);
                setSelectedMicroId(null);
              }}
              className="font-sans font-bold tracking-tight text-sm text-[#1a1a1a] hover:opacity-85 focus:outline-none cursor-pointer flex items-center gap-1.5"
            >
              <span className="font-black text-[#1a1a1a]">StartupWiki</span>
            </button>
            <span className="text-gray-300">|</span>
            <button
              onClick={() => {
                navigate('/');
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                setSelectedMicroId(null);
              }}
              className={`text-xs font-mono cursor-pointer transition-colors ${
                location.pathname === '/' && !isFilterActive ? 'text-black font-bold' : 'text-gray-500 hover:text-black hover:underline'
              }`}
            >
              Home
            </button>
            <button
              onClick={() => {
                setShowAbout(true);
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                navigate('/about');
              }}
              className={`text-xs font-mono cursor-pointer transition-colors ${
                location.pathname === '/about' ? 'text-black font-bold' : 'text-gray-500 hover:text-black hover:underline'
              }`}
            >
              About
            </button>
            <button
              onClick={() => {
                setShowApiDocs(true);
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                navigate('/api-docs');
              }}
              className={`text-xs font-mono cursor-pointer transition-colors ${
                location.pathname === '/api-docs' ? 'text-black font-bold' : 'text-gray-500 hover:text-black hover:underline'
              }`}
            >
              API
            </button>
            <button
              onClick={() => {
                setShowBlog(true);
                setShowAbout(false);
                setShowApiDocs(false);
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                navigate('/blog');
              }}
              className={`text-xs font-mono cursor-pointer transition-colors ${
                location.pathname.startsWith('/blog') ? 'text-black font-bold' : 'text-gray-500 hover:text-black hover:underline'
              }`}
            >
              Blog
            </button>
            <button
              onClick={() => {
                navigate('/launch');
                setShowAbout(false);
                setShowApiDocs(false);
                setShowBlog(false);
                setShowGiveaway(false);
                setShowApprovals(false);
                setShowFlags(false);
                setShowMicroApprovals(false);
                setShowMicroForm(false);
                setSelectedStartupId(null);
                setSelectedMicroId(null);
              }}
              className={`text-xs font-mono cursor-pointer transition-colors ${
                (isLaunchRoute || isLaunchSubmitRoute) ? 'text-black font-bold' : 'text-gray-500 hover:text-black hover:underline'
              }`}
            >
              Launch
            </button>
            <Link
              to="/category/ai-machine-learning"
              className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer"
            >
              AI
            </Link>
            <Link
              to="/category/fintech"
              className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer"
            >
              FinTech
            </Link>
            <Link
              to="/category/cybersecurity"
              className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer"
            >
              Security
            </Link>
            <Link
              to="/category/cleantech-climate"
              className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer"
            >
              Climate
            </Link>
            <span className="hidden sm:inline text-gray-300">|</span>
            <a href="https://www.linkedin.com/in/startup-wiki-955b53417/" target="_blank" rel="noopener noreferrer" className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer">
              LinkedIn
            </a>
            <a href="https://startupwiki.substack.com/" target="_blank" rel="noopener noreferrer" className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer">
              Substack
            </a>
            <a href="https://medium.com/@beelings.app" target="_blank" rel="noopener noreferrer" className="hidden sm:inline text-xs font-mono text-gray-500 hover:text-black hover:underline cursor-pointer">
              Medium
            </a>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            {authLoading ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-200 border-t-black"></div>
            ) : currentUser ? (
              <div className="flex items-center gap-3 text-gray-700">
                {currentUser.photoURL ? (
                  <img src={currentUser.photoURL} alt={currentUser.displayName || ""} referrerPolicy="no-referrer" className="h-5 w-5 rounded-sm border border-[#e0e0d8]" />
                ) : (
                  <div className="h-5 w-5 rounded-sm bg-black flex items-center justify-center font-mono text-[9px] font-bold text-white">
                    {currentUser.email?.[0].toUpperCase() || "U"}
                  </div>
                )}
                <span className="font-semibold hidden sm:inline text-gray-800">{currentUser.displayName || currentUser.email}</span>
                <span className="text-gray-300">|</span>
                <button
                  onClick={handleSignOut}
                  className="hover:underline cursor-pointer font-bold uppercase tracking-wider text-[10px] text-gray-700"
                >
                  logout
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigate('/login')}
                className="hover:underline cursor-pointer font-bold uppercase tracking-wider text-[10px] text-gray-700"
              >
                login
              </button>
            )}
          </div>
        </div>
      </div>

      {!currentUser && <GiveawayBanner />}

      {/* Outer Layout Grid Container */}
      <div className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${streamingTempIds.length > 0 ? "flex flex-col lg:flex-row gap-6" : ""}`}>
        
        {/* Left column: main content (directory) */}
        <div className={streamingTempIds.length > 0 ? "flex-1 min-w-0" : ""}>
          {location.pathname === '/login' ? (
            <LoginPage onSignIn={handleSignIn} />
          ) : location.pathname === '/signup' && location.search === `?key=${SIGNUP_KEY}` ? (
            <SignupPage onSignIn={handleSignIn} currentUser={currentUser} />
          ) : isLaunchSubmitRoute ? (
            <LaunchSubmissionForm
              currentUser={currentUser}
              onClose={() => navigate('/launch')}
              onSignIn={() => navigate('/login')}
              onSubmitted={(launch) => {
                setLaunches((prev) => [launch, ...prev]);
                navigate('/launch');
              }}
            />
          ) : isLaunchRoute ? (
            <LaunchPage launches={launches} />
          ) : showGiveaway ? (
            <GiveawayPage />
          ) : showApiDocs ? (
            <ApiDocs />
          ) : showAbout ? (
            <div className="py-12 md:py-20 max-w-3xl mx-auto px-4">
              <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-8">About StartupWiki</h1>

              <section className="mb-10">
                <h2 className="font-sans text-lg font-bold text-black mb-3">What is StartupWiki?</h2>
                <p className="text-sm text-gray-700 leading-relaxed font-sans">
                  StartupWiki is a community-driven research directory of global startup ventures. It&apos;s a living
                  encyclopedia that uses a multi-agent AI system to research, verify, and compile detailed profiles
                  of private companies — from early-stage startups to growth-stage scale-ups.
                </p>
                <p className="text-sm text-gray-700 leading-relaxed font-sans mt-3">
                  Unlike traditional databases that rely on manual curation or paid API feeds, StartupWiki
                  combines crowdsourced suggestions with automated AI-powered research to create comprehensive,
                  fact-checked profiles that include financial analysis, competitive positioning, SWOT analysis,
                  and editorial spotlights.
                </p>
              </section>

              <section className="mb-10">
                <h2 className="font-sans text-lg font-bold text-black mb-3">Use Cases</h2>
                <div className="space-y-4">
                  <div className="border-l-2 border-black pl-4">
                    <h3 className="font-sans font-bold text-sm text-black">Investor Research</h3>
                    <p className="text-sm text-gray-700 mt-1">
                      Quickly evaluate startups with AI-generated financial models, unit economics, VC bull/bear
                      debates, and market size analysis — all grounded in real web search data.
                    </p>
                  </div>
                  <div className="border-l-2 border-gray-300 pl-4">
                    <h3 className="font-sans font-bold text-sm text-black">Competitive Intelligence</h3>
                    <p className="text-sm text-gray-700 mt-1">
                      Discover emerging companies across categories like AI, Biotech, CleanTech, FinTech, and more.
                      Each profile includes competitor mappings and differentiation analysis.
                    </p>
                  </div>
                  <div className="border-l-2 border-gray-300 pl-4">
                    <h3 className="font-sans font-bold text-sm text-black">Market Mapping</h3>
                    <p className="text-sm text-gray-700 mt-1">
                      Browse the directory by category to understand which sectors are active, which startups
                      are hiring, and where venture capital is flowing.
                    </p>
                  </div>
                  <div className="border-l-2 border-gray-300 pl-4">
                    <h3 className="font-sans font-bold text-sm text-black">Community Knowledge</h3>
                    <p className="text-sm text-gray-700 mt-1">
                      Anyone can suggest a startup for profiling. Submissions enter a review queue, are approved
                      by editors, and are automatically researched and compiled into the directory.
                    </p>
                  </div>
                </div>
              </section>

              <section className="mb-10">
                <h2 className="font-sans text-lg font-bold text-black mb-3">How It Works</h2>
                <div className="space-y-6">
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-black text-white text-xs font-bold font-mono">1</div>
                    <div>
                      <h3 className="font-sans font-bold text-sm text-black">Suggest a Startup</h3>
                      <p className="text-sm text-gray-700 mt-0.5">
                        Submit the name, industry, and optional pitch for any private startup. Your suggestion
                        enters a moderation queue for editorial review.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-black text-white text-xs font-bold font-mono">2</div>
                    <div>
                      <h3 className="font-sans font-bold text-sm text-black">Editorial Approval</h3>
                      <p className="text-sm text-gray-700 mt-0.5">
                        Editors review the suggestion to ensure it meets the directory guidelines (private
                        companies only, meaningful information provided).
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-black text-white text-xs font-bold font-mono">3</div>
                    <div>
                      <h3 className="font-sans font-bold text-sm text-black">Multi-Agent Research</h3>
                      <p className="text-sm text-gray-700 mt-0.5">
                        Once approved, an autonomous AI pipeline fires off — SEC pre-clearance, deep web research,
                        financial sandboxing, VC debate simulations, and editorial synthesis — all visible in
                        real-time via live streaming.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-black text-white text-xs font-bold font-mono">4</div>
                    <div>
                      <h3 className="font-sans font-bold text-sm text-black">Profile Published</h3>
                      <p className="text-sm text-gray-700 mt-0.5">
                        The completed profile — featuring financial metrics, SWOT, competitive analysis, editorial
                        spotlight, and sourcing — is added to the public directory for everyone to explore.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <h2 className="font-sans text-lg font-bold text-black mb-3">Technology</h2>
                <p className="text-sm text-gray-700 leading-relaxed font-sans">
                  StartupWiki uses a multi-agent AI system orchestrated through a Node.js/Express server. Each
                  agent performs a specialized role: SEC pre-clearance, factual research and verification,
                  financial modeling, VC bull/bear debate, and editorial compilation. All research is grounded
                  in live web search results and industry benchmarks.
                </p>
                <p className="text-sm text-gray-700 leading-relaxed font-sans mt-3">
                  The frontend is built with React, TypeScript, and Tailwind CSS. Live streaming of the
                  generation process uses Server-Sent Events (SSE) for real-time updates.
                </p>
              </section>
            </div>
          ) : showBlog ? (
            location.pathname.startsWith('/blog/') ? <BlogPost /> : <BlogIndex />
          ) : streamingTempIds.length > 0 ? (
            <div className="w-full sm:w-96 shrink-0 h-auto sm:h-[calc(100vh-3rem)] overflow-y-auto border-l border-[#e0e0d8] -mr-4 sm:-mr-6 lg:-mr-8 pl-4 sm:pl-6 lg:pl-8 space-y-4">
              {streamingTempIds.map(tempId => (
                <div key={tempId}>
                <LiveStreamView
                  tempId={tempId}
                  isMinimized={minimizedTempIds.includes(tempId)}
                  onMinimize={() => {
                    setMinimizedTempIds(prev =>
                      prev.includes(tempId)
                        ? prev.filter(id => id !== tempId)
                        : [...prev, tempId]
                    );
                  }}
                  onClose={() => {
                    setStreamingTempIds(prev => prev.filter(id => id !== tempId));
                    setMinimizedTempIds(prev => prev.filter(id => id !== tempId));
                    tempIdToPendingIdRef.current.delete(tempId);
                  }}
                  onConnected={() => handleStreamConnected(tempId)}
                  onSave={async (profile, bannerImage, bannerAttribution) => {
                    const enriched = { ...profile, bannerImage: bannerImage || profile.bannerImage || "", bannerAttribution: bannerAttribution || "" };
                    try {
                      await adminFetch(`/api/startups/${profile.id}/save`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(enriched)
                      });
                    } catch (e) {
                      console.error("Server save failed:", e);
                    }
                    try {
                      if (currentUser) {
                        await setDoc(doc(db, "startups", profile.id), {
                          ...enriched,
                          schemaVersion: 1,
                          createdBy: currentUser.uid,
                          creatorEmail: currentUser.email || ""
                        });
                      }
                    } catch (e) {
                      console.error("Firestore save failed:", e);
                    }
                    // Mark suggestion as completed in Firestore
                    const pendingId = tempIdToPendingIdRef.current.get(tempId);
                    if (pendingId) {
                      await setDoc(doc(db, "suggestions", pendingId), {
                        status: "completed",
                        startupId: profile.id
                      }, { merge: true }).catch(() => {});
                      tempIdToPendingIdRef.current.delete(tempId);
                    }
                    setStreamingTempIds(prev => prev.filter(id => id !== tempId));
                    setMinimizedTempIds(prev => prev.filter(id => id !== tempId));
                  }}
                />
                </div>
              ))}
            </div>
          ) : selectedMicro ? (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
            >
              <div className="py-12 md:py-20 max-w-4xl mx-auto px-4">
                <button
                  onClick={() => { navigate('/'); }}
                  className="mb-8 flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 hover:text-black transition-colors cursor-pointer"
                >
                  ← Back to Directory
                </button>

                <div className="bg-white border border-[#e0e0d8] rounded-sm p-8">
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex items-center gap-4">
                      <span className="text-4xl">{selectedMicro.logoEmoji || "🚀"}</span>
                      <div>
                        <h1 className="font-sans text-2xl font-black tracking-tight text-black">{selectedMicro.name}</h1>
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider ${
                          selectedMicro.status?.toLowerCase().includes("active")
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}>
                          {selectedMicro.status || "N/A"}
                        </span>
                        {isAuthorisedEditor && (selectedMicro.submitterEmail || selectedMicro.createdBy) && (
                          <span className="block mt-1.5 text-[9px] font-mono text-gray-400">
                            Submitted by: {selectedMicro.submitterEmail || selectedMicro.createdBy}
                          </span>
                        )}
                      </div>
                    </div>
                    {isAuthorisedEditor && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleBoostMicro(selectedMicro)}
                          className="p-1.5 bg-white border border-[#e0e0d8] rounded-sm text-gray-400 hover:text-amber-600 hover:border-amber-300 transition-all cursor-pointer"
                          title="Boost (1 hour)"
                        >
                          <Flame className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => { setEditingMicro(selectedMicro); setShowMicroForm(true); }}
                          className="p-1.5 bg-white border border-[#e0e0d8] rounded-sm text-gray-400 hover:text-black hover:border-black transition-all cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Delete "${selectedMicro.name}"?`)) return;
                            try {
                              await deleteDoc(doc(db, "micro_companies", selectedMicro.id));
                              setMicroCompanies(prev => prev.filter(m => m.id !== selectedMicro.id));
                              navigate('/');
                            } catch (err) {
                              console.error("Failed to delete:", err);
                            }
                          }}
                          className="p-1.5 bg-white border border-[#e0e0d8] rounded-sm text-gray-400 hover:text-red-600 hover:border-red-300 transition-all cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedMicro.screenshotImage && (
                    <div className="mb-8 rounded-sm overflow-hidden border border-[#e0e0d8]">
                      <img src={selectedMicro.screenshotImage} alt={selectedMicro.name} className="w-full object-cover max-h-80" />
                    </div>
                  )}

                  {selectedMicro.oneSentencePitch && (
                    <p className="text-sm text-gray-700 leading-relaxed mb-8 italic border-l-2 border-black pl-4">"{selectedMicro.oneSentencePitch}"</p>
                  )}

                  {isAuthorisedEditor && (
                    <div className="mb-8 rounded-sm border border-blue-200 bg-blue-50 p-4 text-[10px] font-mono text-blue-800">
                      <div className="font-bold uppercase tracking-wider mb-1 text-blue-600">Admin Info</div>
                      <div>Submitted by: {selectedMicro.submitterEmail || selectedMicro.createdBy || "Unknown"}</div>
                      {selectedMicro.lastUpdated && <div>Last updated: {new Date(selectedMicro.lastUpdated).toLocaleDateString()}</div>}
                      {selectedMicro.boostedUntil && new Date(selectedMicro.boostedUntil).getTime() > Date.now() ? (
                        <div className="mt-1 flex items-center gap-1 text-amber-700">
                          <Flame className="h-3 w-3" /> Boosted until {new Date(selectedMicro.boostedUntil).toLocaleTimeString()}
                        </div>
                      ) : selectedMicro.boostedUntil ? (
                        <div className="mt-1 text-gray-500">Boost expired</div>
                      ) : null}
                    </div>
                  )}

                  <div className="space-y-8">
                    {/* Core Overview */}
                    <section>
                      <h2 className="font-mono text-[10px] tracking-widest text-gray-500 uppercase font-bold mb-3">🚀 Core Overview</h2>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Launch Date</span>
                          <p className="text-gray-800 font-medium">{selectedMicro.launchDate || "—"}</p>
                        </div>
                        <div className="md:col-span-2">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Founder Profiles</span>
                          <div className="flex items-center gap-3 mt-1">
                            {selectedMicro.founderTwitter && (
                              <a href={selectedMicro.founderTwitter} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-gray-500 hover:text-black transition-colors text-xs">
                                <Twitter className="h-3.5 w-3.5" /> X/Twitter
                              </a>
                            )}
                            {selectedMicro.founderLinkedIn && (
                              <a href={selectedMicro.founderLinkedIn} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-gray-500 hover:text-black transition-colors text-xs">
                                <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                              </a>
                            )}
                            {selectedMicro.founderGithub && (
                              <a href={selectedMicro.founderGithub} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-gray-500 hover:text-black transition-colors text-xs">
                                <Github className="h-3.5 w-3.5" /> GitHub
                              </a>
                            )}
                            {!selectedMicro.founderTwitter && !selectedMicro.founderLinkedIn && !selectedMicro.founderGithub && (
                              <span className="text-gray-400 text-xs">Not listed</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Technical Architecture */}
                    <section className="border-t border-[#e0e0d8] pt-6">
                      <h2 className="font-mono text-[10px] tracking-widest text-gray-500 uppercase font-bold mb-3">🛠️ Technical Architecture</h2>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Frontend / Backend</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.frontendBackend || "—"}</p>
                        </div>
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Database & Hosting</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.databaseHosting || "—"}</p>
                        </div>
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Third-Party APIs</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.thirdPartyApis || "—"}</p>
                        </div>
                      </div>
                    </section>

                    {/* Growth & Distribution */}
                    <section className="border-t border-[#e0e0d8] pt-6">
                      <h2 className="font-mono text-[10px] tracking-widest text-gray-500 uppercase font-bold mb-3">📈 Growth & Distribution</h2>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">PMF Indicators</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.pmfIndicators || "—"}</p>
                        </div>
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Launch History</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.launchHistory || "—"}</p>
                        </div>
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Distribution Channels</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.distributionChannels || "—"}</p>
                        </div>
                      </div>
                    </section>

                    {/* Monetization */}
                    <section className="border-t border-[#e0e0d8] pt-6">
                      <h2 className="font-mono text-[10px] tracking-widest text-gray-500 uppercase font-bold mb-3">💰 Monetization</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Pricing Model</span>
                          <p className="text-gray-800 mt-1">{selectedMicro.pricingModel || "—"}</p>
                        </div>
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Funding Type</span>
                          <p className="text-gray-800 mt-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold">
                              {selectedMicro.fundingType || "Self-Funded / Bootstrapped"}
                            </span>
                          </p>
                        </div>
                      </div>
                    </section>
                  </div>

                  <div className="mt-8 pt-4 border-t border-[#e0e0d8] text-[10px] font-mono text-gray-400">
                    Last updated: {new Date(selectedMicro.lastUpdated).toLocaleDateString()}
                  </div>
                </div>
              </div>
            </motion.div>
          ) : selectedStartup ? (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
            >
              <StartupArticle
                startup={selectedStartup}
                similarStartups={similarStartups}
                onBack={() => {
                  navigate(-1);
                }}
                onDelete={handleDeleteSuccess}
                onUpdate={handleRefineSuccess}
              />
            </motion.div>
          ) : (
            
              /* VIEW: Interactive Directory Grid and Search */
            <div className="flex flex-col items-center pt-12 md:pt-20">
              
              {/* Category Page Header */}
              {showCategory && selectedCategoryRoute && (
                <div className="w-full max-w-4xl mx-auto px-4 mb-8">
                  {/* Breadcrumb */}
                  <nav className="flex items-center gap-1.5 text-[10px] font-mono text-gray-400 mb-4" aria-label="Breadcrumb">
                    <Link to="/" className="hover:text-black transition-colors">Home</Link>
                    <ChevronRight className="h-3 w-3" />
                    <span className="text-black font-semibold">{selectedCategoryRoute}</span>
                  </nav>
                  {/* Category Title */}
                  <h1 className="font-sans text-3xl font-black tracking-tight text-black md:text-4xl leading-none">
                    {selectedCategoryRoute} Startups
                  </h1>
                  <p className="mt-3 text-xs font-sans text-gray-600 leading-relaxed max-w-2xl">
                    {CATEGORY_CONTENT[selectedCategoryRoute]?.intro || `Browse our directory of ${selectedCategoryRoute} startups.`}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-[10px] font-mono text-gray-500 bg-[#f6f6ef] px-2 py-0.5 rounded-sm border border-[#e0e0d8]">
                      {startups.filter(s => matchesCategoryIndustry(s.industry, selectedCategoryRoute)).length} {startups.filter(s => matchesCategoryIndustry(s.industry, selectedCategoryRoute)).length === 1 ? 'startup' : 'startups'} listed
                    </span>
                    <Link
                      to="/"
                      className="text-[10px] font-mono text-gray-500 hover:text-black hover:underline transition-colors"
                    >
                      View All Categories →
                    </Link>
                  </div>
                </div>
              )}

              {/* Dynamic Startup Grid for Category Pages — ALL startups matching this industry */}
              {showCategory && selectedCategoryRoute && (
                <div className="w-full max-w-5xl mx-auto px-4 mb-8">
                  {(() => {
                    const categoryStartups = startups.filter(s =>
                      matchesCategoryIndustry(s.industry, selectedCategoryRoute)
                    );
                    if (categoryStartups.length === 0) {
                      return (
                        <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                            <BookOpen className="h-4 w-4 text-gray-400" />
                          </div>
                          <h4 className="font-sans font-bold text-sm text-gray-900">No Startups in This Category Yet</h4>
                          <p className="mt-1.5 text-xs text-gray-500 leading-relaxed font-sans">
                            This category doesn't have any startups yet. New profiles are being generated daily. Check back soon or browse our other categories.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-wrap justify-center gap-4">
                        {categoryStartups.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => handleProfileNavigation('/startup/' + item.id)}
                            className="shrink-0 w-56 group flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                          >
                            {item.screenshotImage && (
                              <div className="h-28 overflow-hidden bg-gray-50 border-b border-[#e0e0d8]">
                                <img src={item.screenshotImage} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                              </div>
                            )}
                            <div className="p-3 flex flex-col gap-1.5">
                              <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                                {item.name}
                              </h3>
                              {item.tagline && (
                                <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                  {item.tagline}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.industry && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                    {item.industry}
                                  </span>
                                )}
                                {item.profile?.header?.stage && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                    {item.profile.header.stage}
                                  </span>
                                )}
                                {item.location && (
                                  <span className="text-[9px] font-mono text-gray-400">
                                    {item.location}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Elegant Header Pairings — hidden during search and category pages */}
              {!isFilterActive && !showCategory && (
                <header className="text-center select-none mb-8">
                  <h1 className="font-sans text-4xl font-black tracking-tight text-black md:text-5xl leading-none">
                    StartupWiki
                  </h1>
                </header>
              )}

              {/* Flat styled Search Input Bar — hidden on category pages */}
              {!showCategory && (
              <div className="relative mx-auto w-full max-w-xl px-4">
                <div className="relative flex items-center bg-white border border-[#e0e0d8] focus-within:border-blackrounded-full shadow-none transition-all"
                          >
                            <Search className="absolute left-4 h-4 w-4 text-gray-400" />
                            <input
                              type="text"
                              placeholder="Search startup name, industry, pitch details..."
                              value={searchQuery}
                              onChange={(e) => updateFilter('q', e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && searchQuery.trim()) {
                                  const matched = filteredStartups[0];
                                  if (matched) {
                                    handleProfileNavigation('/startup/' + matched.id);
                                  } else {
                                    setPrefilledSubName(searchQuery);
                                    setIsSubmitOpen(true);
                                  }
                                }
                              }}
                              className="w-full bg-transparent py-3 pl-11 pr-20 text-sm text-gray-950 outline-none"
                              id="main-search-input"
                  />
                  {searchQuery ? (
                    <button
                      onClick={() => updateFilter('q', '')}
                      className="absolute right-2 px-3 py-1.5 text-gray-400 hover:text-black rounded-sm text-xs font-mono font-bold transition-all"
                    >
                      CLEAR
                    </button>
                  ) : null}
                </div>
                {!isFilterActive && (
                  <div className="flex justify-center mt-3">
                    <button
                      onClick={() => {
                        const pickFrom = (displayItems.length > 0 ? displayItems : startups).filter(s => s.id);
                        if (pickFrom.length > 0) {
                          let idx = Math.floor(Math.random() * pickFrom.length);
                          while (pickFrom.length > 1 && pickFrom[idx].id === lastLuckyRef.current) {
                            idx = (idx + 1) % pickFrom.length;
                          }
                          lastLuckyRef.current = pickFrom[idx].id;
                          handleProfileNavigation('/startup/' + pickFrom[idx].id);
                        }
                      }}
                      className="px-4 py-2 text-[10px] font-mono font-bold tracking-wider text-gray-500 hover:text-black hover:bg-white border border-transparent hover:border-[#e0e0d8] rounded-sm transition-all cursor-pointer"
                    >
                      I'm Feeling Lucky
                    </button>
                  </div>
                )}
              </div>
              )}

              {/* Submit Startup Button — hidden during search and category pages */}
              {!isFilterActive && !showCategory && (
                <div className="mt-8 flex justify-center text-center gap-3">
                  <button
                    onClick={() => {
                      setPrefilledSubName("");
                      setIsSubmitOpen(true);
                    }}
                    className="group flex items-center justify-center rounded-sm border border-[#e0e0d8] bg-white px-6 py-2.5 text-xs font-mono font-bold tracking-wider text-black hover:border-black hover:bg-[#f6f6ef] active:scale-[0.98] transition-all cursor-pointer"
                    id="submit-startup-outline-btn"
                  >
                    <span>+ Suggest Startup</span>
                  </button>
                </div>
              )}

              {/* Admin Tabs: Directory / Approvals — hidden during search and category pages */}
              {isAuthorisedEditor && !isFilterActive && !showCategory && (
                <div className="mt-6 flex items-center justify-center gap-1 border border-[#e0e0d8] rounded-sm bg-white flex-wrap">
                  <button
                    onClick={() => { setShowApprovals(false); setShowFlags(false); setShowNoBanner(false); setShowMicroApprovals(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                      !showApprovals && !showFlags && !showNoBanner && !showMicroApprovals
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    DIRECTORY
                  </button>
                  <div className="w-px h-4 bg-[#e0e0d8]" />
                  <button
                    onClick={() => { setShowApprovals(true); setShowFlags(false); setShowNoBanner(false); setShowMicroApprovals(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                      showApprovals
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    APPROVALS
                    {pendingSubmissions.filter(s => s.status === "pending").length > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center h-4 w-4 rounded-full bg-red-500 text-white text-[8px] font-bold">
                        {pendingSubmissions.filter(s => s.status === "pending").length}
                      </span>
                    )}
                  </button>
                  <div className="w-px h-4 bg-[#e0e0d8]" />
                  <button
                    onClick={() => { setShowFlags(true); setShowApprovals(false); setShowNoBanner(false); setShowMicroApprovals(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer flex items-center gap-1 ${
                      showFlags
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    FLAGS
                    {flags.filter(f => f.status === "open").length > 0 && (
                      <span className="ml-1 inline-flex items-center justify-center h-4 w-4 rounded-full bg-amber-500 text-white text-[8px] font-bold">
                        {flags.filter(f => f.status === "open").length}
                      </span>
                    )}
                  </button>
                  <div className="w-px h-4 bg-[#e0e0d8]" />
                  <button
                    onClick={() => { setShowNoBanner(true); setShowApprovals(false); setShowFlags(false); setShowMicroApprovals(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                      showNoBanner
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    NO BANNER
                    {startups.filter(s => !s.bannerImage).length > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center h-4 w-4 rounded-full bg-amber-500 text-white text-[8px] font-bold">
                        {startups.filter(s => !s.bannerImage).length}
                      </span>
                    )}
                  </button>
                  <div className="w-px h-4 bg-[#e0e0d8]" />
                  <button
                    onClick={() => { setEditingMicro(null); setShowMicroForm(true); setShowMicroApprovals(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                      showMicroForm
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    <Rocket className="h-3 w-3" />
                    MICRO
                    {microCompanies.length > 0 && (
                      <span className="ml-1 inline-flex items-center justify-center h-4 w-4 rounded-full bg-black text-white text-[8px] font-bold">
                        {microCompanies.length}
                      </span>
                    )}
                  </button>
                  <div className="w-px h-4 bg-[#e0e0d8]" />
                  <button
                    onClick={() => { setShowMicroApprovals(true); setShowApprovals(false); setShowFlags(false); setShowNoBanner(false); setShowMicroForm(false); }}
                    className={`px-4 py-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                      showMicroApprovals
                        ? "bg-black text-white"
                        : "text-gray-500 hover:text-black hover:bg-[#f6f6ef]"
                    }`}
                  >
                    MICRO APPS
                    {microSuggestions.filter(s => s.status === "pending").length > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center h-4 w-4 rounded-full bg-red-500 text-white text-[8px] font-bold">
                        {microSuggestions.filter(s => s.status === "pending").length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {/* Error alerts */}
              {error && (
                <div className="mt-8 flex items-center gap-2 rounded-sm border border-red-250 bg-red-50 p-4 text-xs text-red-800 font-mono">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>SERVER ERROR DETAILS: {error}</span>
                </div>
              )}

              {/* Admin Approvals List — hidden on category pages */}
              {!showCategory && (showFlags && isAuthorisedEditor ? (
                <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                  <div className="flex flex-col items-center justify-center gap-2 mb-8">
                    <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                      FLAGGED INACCURACIES ({flags.length} TOTAL, {flags.filter(f => f.status === "open").length} OPEN)
                    </h3>
                  </div>

                  {flags.length === 0 ? (
                    <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                        <AlertTriangle className="h-4 w-4 text-gray-400" />
                      </div>
                      <h4 className="font-sans font-semibold text-sm text-gray-900">
                        No Flags Reported
                      </h4>
                      <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                        No inaccuracies have been reported. All clear.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-w-2xl mx-auto">
                      {flags.map((flag) => (
                        <div key={flag.id} className="rounded-sm border border-[#e0e0d8] bg-white p-4 flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-sans font-bold text-sm text-[#1a1a1a] truncate">{flag.startupName}</h4>
                              <span className={`px-1.5 py-0.5 rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider ${
                                flag.status === "open"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}>
                                {flag.status}
                              </span>
                            </div>
                            <p className="text-[10px] font-mono text-gray-500">
                              Section: {flag.section} · by {flag.submittedBy || "unknown"} · {new Date(flag.createdAt).toLocaleDateString()}
                            </p>
                            <p className="mt-1 text-xs text-gray-700 leading-relaxed">{flag.description}</p>
                            {flag.status === "resolved" && flag.resolvedBy && (
                              <p className="mt-1 text-[10px] font-mono text-emerald-600">Resolved by {flag.resolvedBy}{flag.resolvedAt ? ` on ${new Date(flag.resolvedAt).toLocaleDateString()}` : ""}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {flag.status === "open" && (
                              <>
                                <button
                                  onClick={async () => {
                                    setResolvingFlagId(flag.id);
                                    try {
                                      const res = await fetch(`/api/flags/${flag.id}/fix`, {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ resolvedBy: currentUser?.email || "Admin" }),
                                      });
                                      if (res.ok) {
                                        setFlags(prev => prev.map(f => f.id === flag.id ? { ...f, status: "resolved", resolvedAt: new Date().toISOString(), resolvedBy: "AI Auto-Fix" } : f));
                                        alert(`Fixed inaccuracy in "${flag.section}" for ${flag.startupName}.`);
                                      } else {
                                        const err = await res.json();
                                        alert("Fix failed: " + (err.error || "Unknown error"));
                                      }
                                    } catch (err: any) {
                                      alert("Fix error: " + (err.message || String(err)));
                                    } finally {
                                      setResolvingFlagId(null);
                                    }
                                  }}
                                  disabled={resolvingFlagId === flag.id}
                                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed"
                                >
                                  {resolvingFlagId === flag.id ? "FIXING..." : "FIX WITH AI"}
                                </button>
                                <button
                                  onClick={() => handleResolveFlag(flag.id)}
                                  disabled={resolvingFlagId === flag.id}
                                  className="px-3 py-1.5 bg-black hover:bg-gray-900 text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed"
                                >
                                  {resolvingFlagId === flag.id ? "RESOLVING..." : "RESOLVE"}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : showApprovals && isAuthorisedEditor ? (
                <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                  <div className="flex flex-col items-center justify-center gap-2 mb-8">
                    <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                      PENDING APPROVALS ({pendingSubmissions.filter(s => s.status === "pending").length} AWAITING REVIEW)
                    </h3>
                  </div>

                  {pendingSubmissions.length === 0 ? (
                    <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                        <BookOpen className="h-4 w-4 text-gray-400" />
                      </div>
                      <h4 className="font-sans font-semibold text-sm text-gray-900">
                        No Pending Submissions
                      </h4>
                      <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                        All suggestions have been reviewed. Check back later for new submissions.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-w-2xl mx-auto">
                      {pendingSubmissions.map((pending) => (
                        <div key={pending.id} className="rounded-sm border border-[#e0e0d8] bg-white p-4 flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-sans font-bold text-sm text-[#1a1a1a] truncate">{pending.name}</h4>
                              <span className={`px-1.5 py-0.5 rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider ${
                                pending.status === "pending" ? "bg-yellow-50 text-yellow-700 border border-yellow-200" :
                                pending.status === "generating" ? "bg-blue-50 text-blue-700 border border-blue-200" :
                                pending.status === "completed" ? "bg-green-50 text-green-700 border border-green-200" :
                                pending.status === "failed" ? "bg-red-50 text-red-700 border border-red-200" :
                                "bg-gray-50 text-gray-500 border border-gray-200"
                              }`}>
                                {pending.status}
                              </span>
                            </div>
                            <p className="text-[10px] font-mono text-gray-500">
                              {pending.industry} · by {pending.submitterEmail || "unknown"} · {new Date(pending.createdAt).toLocaleDateString()}
                            </p>
                            {pending.elevatorPitch && (
                              <p className="mt-1 text-xs text-gray-600 line-clamp-2">{pending.elevatorPitch}</p>
                            )}
                            {pending.error && (
                              <p className="mt-1 text-[10px] text-red-600 font-mono">Error: {pending.error}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {pending.status === "pending" && (
                              <>
                                <button
                                  onClick={() => handleApproveSubmission(pending)}
                                  disabled={approvingIds.includes(pending.id)}
                                  className="px-3 py-1.5 bg-black hover:bg-gray-900 text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed"
                                >
                                  {approvingIds.includes(pending.id) ? "APPROVING..." : "APPROVE"}
                                </button>
                                <button
                                  onClick={() => handleRejectSubmission(pending)}
                                  className="px-3 py-1.5 border border-[#e0e0d8] hover:bg-red-50 text-gray-600 hover:text-red-700 rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer"
                                >
                                  REJECT
                                </button>
                              </>
                            )}
                            {pending.status === "failed" && (
                              <button
                                onClick={() => handleApproveSubmission(pending)}
                                className="px-3 py-1.5 bg-black hover:bg-gray-900 text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer"
                              >
                                RETRY
                              </button>
                            )}
                            {pending.status === "generating" && (
                              <span className="text-[10px] font-mono text-blue-600 animate-pulse">GENERATING...</span>
                            )}
                            <button
                              onClick={() => handleDeleteSuggestion(pending)}
                              className="px-3 py-1.5 border border-red-300 hover:bg-red-50 text-red-600 rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer"
                            >
                              CLEAR
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : showMicroApprovals && isAuthorisedEditor ? (
                <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                  <div className="flex flex-col items-center justify-center gap-2 mb-8">
                    <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                      MICRO BUSINESS APPLICATIONS ({microSuggestions.filter(s => s.status === "pending").length} PENDING)
                    </h3>
                  </div>

                  {microSuggestions.length === 0 ? (
                    <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                        <Rocket className="h-4 w-4 text-gray-400" />
                      </div>
                      <h4 className="font-sans font-semibold text-sm text-gray-900">
                        No Applications
                      </h4>
                      <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                        No micro business applications have been submitted yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-w-2xl mx-auto">
                      {microSuggestions.map((sug) => (
                        <div key={sug.id} className="rounded-sm border border-[#e0e0d8] bg-white p-4 flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-lg">{sug.logoEmoji || "🚀"}</span>
                              <h4 className="font-sans font-bold text-sm text-[#1a1a1a] truncate">{sug.name}</h4>
                              <span className={`px-1.5 py-0.5 rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider ${
                                sug.status === "pending" ? "bg-yellow-50 text-yellow-700 border border-yellow-200" :
                                sug.status === "approved" ? "bg-green-50 text-green-700 border border-green-200" :
                                "bg-red-50 text-red-700 border border-red-200"
                              }`}>
                                {sug.status}
                              </span>
                            </div>
                            <p className="text-[10px] font-mono text-gray-500">
                              by {sug.submitterEmail || "anonymous"} · {new Date(sug.createdAt).toLocaleDateString()}
                            </p>
                            {sug.oneSentencePitch && (
                              <p className="mt-1 text-xs text-gray-600 line-clamp-2">{sug.oneSentencePitch}</p>
                            )}
                            {sug.frontendBackend && (
                              <p className="mt-1 text-[10px] font-mono text-gray-500">Stack: {sug.frontendBackend}{sug.databaseHosting ? ` · ${sug.databaseHosting}` : ""}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {sug.status === "pending" && (
                              <>
                                <button
                                  onClick={() => handleApproveMicroSuggestion(sug)}
                                  disabled={approvingMicroIds.includes(sug.id)}
                                  className="px-3 py-1.5 bg-black hover:bg-gray-900 text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed"
                                >
                                  {approvingMicroIds.includes(sug.id) ? "APPROVING..." : "APPROVE"}
                                </button>
                                <button
                                  onClick={() => handleRejectMicroSuggestion(sug)}
                                  className="px-3 py-1.5 border border-[#e0e0d8] hover:bg-red-50 text-gray-600 hover:text-red-700 rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer"
                                >
                                  REJECT
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => handleDeleteMicroSuggestion(sug)}
                              className="px-3 py-1.5 border border-red-300 hover:bg-red-50 text-red-600 rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer"
                            >
                              CLEAR
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : showNoBanner && isAuthorisedEditor ? (
                <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                  <div className="flex flex-col items-center justify-center gap-2 mb-8">
                    <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                      MISSING BANNER ({startups.filter(s => !s.bannerImage).length} PROFILES)
                    </h3>
                  </div>

                  {(() => {
                    const noBannerList = startups.filter(s => !s.bannerImage);
                    if (noBannerList.length === 0) {
                      return (
                        <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                            <ImageIcon className="h-4 w-4 text-gray-400" />
                          </div>
                          <h4 className="font-sans font-semibold text-sm text-gray-900">
                            All Profiles Have Banners
                          </h4>
                          <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                            Every startup in the directory has a banner image uploaded.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2 max-w-2xl mx-auto">
                        {noBannerList.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => { handleProfileNavigation('/startup/' + item.id); setShowNoBanner(false); }}
                            className="rounded-sm border border-[#e0e0d8] bg-white p-3 flex items-center justify-between gap-4 cursor-pointer hover:border-black hover:bg-[#f6f6ef] transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-8 w-8 shrink-0 rounded-sm bg-gradient-to-br from-neutral-100 to-neutral-200 flex items-center justify-center">
                                <Building2 className="h-4 w-4 text-gray-400" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-sans font-bold text-sm text-[#1a1a1a] truncate">{item.name}</h4>
                                <p className="text-[10px] font-mono text-gray-500 truncate">{item.industry || "No industry"} · {item.foundedYear || "N/A"}</p>
                              </div>
                            </div>
                            <span className="shrink-0 text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-sm bg-amber-50 text-amber-700 border border-amber-200">
                              No Banner
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <>
                {/* Popular Companies — scrolling bar (on homepage, quality-ranked) */}
                {!isFilterActive && (() => {
                  const popularStartups = fillByQualityTiers(startups, 10);
                  if (popularStartups.length === 0) return null;
                  return (
                    <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                      <div className="flex items-center justify-center mb-8">
                        <div className="flex items-center gap-2">
                          <Star className="h-4 w-4 text-yellow-500" />
                          <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                            POPULAR
                          </h3>
                        </div>
                      </div>
                      <div className="relative overflow-hidden -mx-4 px-4">
                        <style>{`
                          @keyframes popular-scroll {
                            0% { transform: translateX(-50%); }
                            100% { transform: translateX(0); }
                          }
                          .popular-carousel-track {
                            animation: popular-scroll 40s linear infinite;
                          }
                          .popular-carousel-track:hover {
                            animation-play-state: paused;
                          }
                        `}</style>
                        <div className="popular-carousel-track flex gap-4 w-max">
                          {[...popularStartups, ...popularStartups].map((item, index) => (
                            <div
                              key={item.id + '-' + index}
                              onClick={() => handleProfileNavigation('/startup/' + item.id)}
                              className="shrink-0 w-56 group relative flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                            >
                              <div className="p-3 flex flex-col gap-1.5">
                                <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                                  {item.name}
                                </h3>
                                {item.tagline && (
                                  <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                    {item.tagline}
                                  </p>
                                )}
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {item.industry && (
                                    <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                      {item.industry}
                                    </span>
                                  )}
                                  {item.profile?.header?.stage && (
                                    <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                      {item.profile.header.stage}
                                    </span>
                                  )}
                                  {item.location && (
                                    <span className="text-[9px] font-mono text-gray-400">
                                      {item.location}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Startup grid: boxes with banner + name */}
                <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                  <div className="flex flex-col items-center justify-center gap-2 mb-8">
                    <div className="flex items-center gap-2">
                      {isFilterActive ? <Search className="h-4 w-4 text-gray-500" /> : <Flame className="h-4 w-4 text-orange-500" />}
                      <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                        {isFilterActive
                          ? selectedType === "Micro SaaS"
                            ? `MICRO SAAS RESULTS (${displayItems.length})`
                            : `SEARCH RESULTS (${displayItems.length})`
                          : `RECENTLY ADDED`}
                      </h3>
                    </div>
                    {isAuthorisedEditor && startups.length > 0 && (
                      <button
                        onClick={handlePurgeAll}
                        disabled={isPurging}
                        className="px-3 py-1 bg-red-50 hover:bg-red-100 border border-red-250 text-red-700 rounded-sm font-mono text-[9px] font-bold tracking-wider uppercase transition-colors cursor-pointer disabled:bg-gray-100 disabled:border-gray-200 disabled:text-gray-400"
                        id="admin-purge-all-btn"
                      >
                        {isPurging ? "PURGING DATABASE ENTRIES..." : "⚠ PURGE ALL DATABASE ENTRIES"}
                      </button>
                    )}
                  </div>

                  {/* Filter dropdowns — only visible during search, hidden on category pages */}
                  {isFilterActive && !showCategory && (
                  <div className="mb-8 flex flex-wrap justify-center gap-2 px-4 max-w-4xl mx-auto">
                    <div className="relative">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveDropdown(activeDropdown === 'type' ? null : 'type'); }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[10px] font-mono tracking-wider uppercase font-bold border transition-all cursor-pointer ${
                          selectedType !== "All"
                            ? "bg-black border-black text-white"
                            : "bg-[#f6f6ef]/85 hover:bg-[#f6f6ef] border-[#e0e0d8] text-gray-500 hover:text-black"
                        }`}
                      >
                        {selectedType}
                        <ChevronDown className="h-3 w-3" />
                      </button>
                      {activeDropdown === 'type' && (
                        <div className="absolute top-full left-0 mt-1 z-20 bg-white border border-[#e0e0d8] rounded-sm shadow-lg min-w-[130px]">
                          {RECOGNIZED_TYPES.map(t => (
                            <button
                              key={t}
                              onClick={() => { updateFilter('type', t); setActiveDropdown(null); }}
                              className={`block w-full text-left px-3 py-1.5 text-[10px] font-mono tracking-wider uppercase font-bold transition-all cursor-pointer ${
                                selectedType === t
                                  ? 'bg-black text-white'
                                  : 'text-gray-500 hover:bg-[#f6f6ef] hover:text-black'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="relative">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveDropdown(activeDropdown === 'industry' ? null : 'industry'); }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[10px] font-mono tracking-wider uppercase font-bold border transition-all cursor-pointer ${
                          selectedCategory !== "All"
                            ? "bg-black border-black text-white"
                            : "bg-[#f6f6ef]/85 hover:bg-[#f6f6ef] border-[#e0e0d8] text-gray-500 hover:text-black"
                        }`}
                      >
                        {selectedCategory === "All" ? "Industry" : selectedCategory}
                        <ChevronDown className="h-3 w-3" />
                      </button>
                      {activeDropdown === 'industry' && (
                        <div className="absolute top-full left-0 mt-1 z-20 bg-white border border-[#e0e0d8] rounded-sm shadow-lg min-w-[160px] max-h-[240px] overflow-y-auto">
                          {RECOGNIZED_CATEGORIES.map(cat => (
                            <button
                              key={cat}
                              onClick={() => { updateFilter('industry', cat); setActiveDropdown(null); }}
                              className={`block w-full text-left px-3 py-1.5 text-[10px] font-mono tracking-wider uppercase font-bold transition-all cursor-pointer ${
                                selectedCategory === cat
                                  ? 'bg-black text-white'
                                  : 'text-gray-500 hover:bg-[#f6f6ef] hover:text-black'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="relative">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveDropdown(activeDropdown === 'stage' ? null : 'stage'); }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[10px] font-mono tracking-wider uppercase font-bold border transition-all cursor-pointer ${
                          selectedSize !== "All"
                            ? "bg-black border-black text-white"
                            : "bg-[#f6f6ef]/85 hover:bg-[#f6f6ef] border-[#e0e0d8] text-gray-500 hover:text-black"
                        }`}
                      >
                        {selectedSize === "All" ? "Stage" : selectedSize}
                        <ChevronDown className="h-3 w-3" />
                      </button>
                      {activeDropdown === 'stage' && (
                        <div className="absolute top-full left-0 mt-1 z-20 bg-white border border-[#e0e0d8] rounded-sm shadow-lg min-w-[130px]">
                          {RECOGNIZED_SIZES.map(size => (
                            <button
                              key={size}
                              onClick={() => { updateFilter('stage', size); setActiveDropdown(null); }}
                              className={`block w-full text-left px-3 py-1.5 text-[10px] font-mono tracking-wider uppercase font-bold transition-all cursor-pointer ${
                                selectedSize === size
                                  ? 'bg-black text-white'
                                  : 'text-gray-500 hover:bg-[#f6f6ef] hover:text-black'
                              }`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  )}

                  {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400">
                      <RefreshCw className="h-5 w-5 animate-spin mb-3 text-black" />
                      <p className="text-xs font-mono">RETRIEVING FROM DIRECTORY ARCHIVES...</p>
                    </div>
                  ) : isFilterActive && selectedType === "Micro SaaS" ? (
                    <div className="flex flex-wrap justify-center gap-4 px-4 max-w-5xl mx-auto">
                      {displayItems.map((mc: any) => (
                        <div
                          key={mc.id}
                          onClick={() => handleProfileNavigation('/micro/' + mc.id)}
                          className="shrink-0 w-56 group flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                        >
                          {mc.screenshotImage && (
                            <div className="h-28 overflow-hidden bg-gray-50 border-b border-[#e0e0d8]">
                              <img src={mc.screenshotImage} alt={mc.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                            </div>
                          )}
                          <div className="p-3 flex flex-col gap-1.5">
                            <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                              {mc.logoEmoji} {mc.name}
                            </h3>
                            {mc.oneSentencePitch && (
                              <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                {mc.oneSentencePitch}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                Micro SaaS
                              </span>
                              <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                {mc.status || "Active"}
                              </span>
                              <span className="text-[9px] font-mono text-gray-400">
                                {mc.fundingType || "Bootstrapped"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : isFilterActive ? (
                    <div className="flex flex-wrap justify-center gap-4 px-4 max-w-5xl mx-auto">
                      {displayItems.map((item: any) => (
                        <div
                          key={item.id}
                          onClick={() => handleProfileNavigation('/startup/' + item.id)}
                          className="shrink-0 w-56 group flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                        >
                          {item.screenshotImage && (
                            <div className="h-28 overflow-hidden bg-gray-50 border-b border-[#e0e0d8]">
                              <img src={item.screenshotImage} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                            </div>
                          )}
                          <div className="p-3 flex flex-col gap-1.5">
                            <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                              {item.name}
                            </h3>
                            {item.tagline && (
                              <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                {item.tagline}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.industry && (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                  {item.industry}
                                </span>
                              )}
                              {item.profile?.header?.stage && (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                  {item.profile.header.stage}
                                </span>
                              )}
                              {item.location && (
                                <span className="text-[9px] font-mono text-gray-400">
                                  {item.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (() => {
                    if (recentStartups.length > 0) {
                      return (
                    <div className="relative overflow-hidden -mx-4 px-4">
                      <style>{`
                        @keyframes scroll {
                          0% { transform: translateX(0); }
                          100% { transform: translateX(-50%); }
                        }
                        .carousel-track {
                          animation: scroll 40s linear infinite;
                        }
                        .carousel-track:hover {
                          animation-play-state: paused;
                        }
                      `}</style>
                      <div className="carousel-track flex gap-4 w-max">
                        {[...recentStartups, ...recentStartups].map((item, index) => (
                          <div
                            key={item.id + '-' + index}
                            onClick={() => handleProfileNavigation('/startup/' + item.id)}
                            className="shrink-0 w-56 group relative flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                          >
                            <div className="p-3 flex flex-col gap-1.5">
                              <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                                {item.name}
                              </h3>
                              {item.tagline && (
                                <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                  {item.tagline}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.industry && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                    {item.industry}
                                  </span>
                                )}
                                {item.profile?.header?.stage && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                    {item.profile.header.stage}
                                  </span>
                                )}
                                {item.location && (
                                  <span className="text-[9px] font-mono text-gray-400">
                                    {item.location}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                      );
                    }
                    return null;
                  })()}
                  {isFilterActive && displayItems.length === 0 && (
                    <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center" id="empty-state-card">
                      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                        <BookOpen className="h-4 w-4 text-gray-400" />
                      </div>
                      {selectedType === "Micro SaaS" ? (
                        <div>
                          <h4 className="font-sans font-bold text-sm text-gray-900">
                            {searchQuery ? `No micro SaaS matches for "${searchQuery}"` : "No Micro SaaS Companies"}
                          </h4>
                          <p className="mt-1.5 text-xs text-gray-500 leading-relaxed font-sans">
                            {searchQuery ? "Try a different search term or clear your filters." : "No micro companies match the current filters."}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <h4 className="font-sans font-bold text-sm text-gray-900">
                            {searchQuery ? `No matches found for "${searchQuery}"` : "No Startups Found"}
                          </h4>
                          <p className="mt-1.5 text-xs text-gray-500 leading-relaxed font-sans">
                            {searchQuery
                              ? "Be the wiki contributor who profiles this venture! Submit a short pitch and our editor will draft a comprehensive article."
                              : "No startups match the current filters. Try adjusting your selection."}
                          </p>
                          {searchQuery && (
                            <button
                              onClick={() => {
                                setPrefilledSubName(searchQuery);
                                setIsSubmitOpen(true);
                              }}
                              className="mt-5 rounded-sm bg-black hover:bg-gray-900 px-5 py-2.5 text-xs font-mono font-semibold tracking-wider text-white active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
                            >
                              Suggest Startup "{searchQuery.toUpperCase()}"
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Category Editorial Content (below grid) */}
                  {showCategory && selectedCategoryRoute && CATEGORY_CONTENT[selectedCategoryRoute]?.editorial && (
                    <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                      <div className="max-w-3xl mx-auto">
                        <h2 className="font-sans text-xl font-bold text-black mb-4">About the {selectedCategoryRoute} Startup Ecosystem</h2>
                        <div className="prose prose-sm prose-gray max-w-none">
                          <p className="text-sm text-gray-700 leading-relaxed font-sans">
                            {CATEGORY_CONTENT[selectedCategoryRoute].editorial}
                          </p>
                        </div>
                        {CATEGORY_CONTENT[selectedCategoryRoute].faq && CATEGORY_CONTENT[selectedCategoryRoute].faq!.length > 0 && (
                          <div className="mt-10">
                            <h3 className="font-sans text-lg font-bold text-black mb-4">Frequently Asked Questions</h3>
                            <div className="space-y-3">
                              {CATEGORY_CONTENT[selectedCategoryRoute].faq!.map((item, idx) => (
                                <div key={idx} className="rounded-sm border border-[#e0e0d8] bg-white p-4">
                                  <h4 className="font-sans font-bold text-sm text-black mb-1">{item.q}</h4>
                                  <p className="text-xs text-gray-700 leading-relaxed font-sans">{item.a}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {/* Related Categories */}
                        <div className="mt-10">
                          <h3 className="font-sans text-lg font-bold text-black mb-4">Related Categories</h3>
                          <div className="flex flex-wrap gap-2">
                            {RECOGNIZED_CATEGORIES.filter(c => c !== 'All' && c !== selectedCategoryRoute).slice(0, 8).map(cat => {
                              const slug = CATEGORY_SLUGS[cat];
                              return slug ? (
                                <Link
                                  key={cat}
                                  to={`/category/${slug}`}
                                  className="px-3 py-1.5 text-[10px] font-mono font-bold tracking-wider uppercase bg-white border border-[#e0e0d8] rounded-sm text-gray-600 hover:text-black hover:border-black transition-all"
                                >
                                  {cat}
                                </Link>
                              ) : null;
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              {/* Product Hunt-style launch spotlight — sits below the homepage rails */}
              {!isFilterActive && !showCategory && (
                <LaunchSpotlight launches={launches} />
              )}

              </>))}

              {/* AI & Machine Learning — scrolling bar */}
              {!isFilterActive && (() => {
                const aiKeywords = ["ai", "machine learning", "deep learning", "intelligence", "vector database", "inference"];
                const aiPool = startups.filter(s => {
                  const ind = (s.industry || "").toLowerCase();
                  return aiKeywords.some(kw => ind.includes(kw));
                });
                const aiStartups = fillByQualityTiers(aiPool, 10);
                if (aiStartups.length === 0) return null;
                return (
                  <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                    <div className="flex items-center justify-center mb-8">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-purple-500" />
                        <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                          AI AND MACHINE LEARNING
                        </h3>
                      </div>
                    </div>
                    <div className="relative overflow-hidden -mx-4 px-4">
                      <style>{`
                        @keyframes ai-scroll {
                          0% { transform: translateX(-50%); }
                          100% { transform: translateX(0); }
                        }
                        .ai-carousel-track {
                          animation: ai-scroll 40s linear infinite;
                        }
                        .ai-carousel-track:hover {
                          animation-play-state: paused;
                        }
                      `}</style>
                      <div className="ai-carousel-track flex gap-4 w-max">
                        {[...aiStartups, ...aiStartups].map((item, index) => (
                          <div
                            key={item.id + '-' + index}
                            onClick={() => handleProfileNavigation('/startup/' + item.id)}
                            className="shrink-0 w-56 group relative flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                          >
                            <div className="p-3 flex flex-col gap-1.5">
                              <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                                {item.name}
                              </h3>
                              {item.tagline && (
                                <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                  {item.tagline}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.industry && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                    {item.industry}
                                  </span>
                                )}
                                {item.profile?.header?.stage && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                    {item.profile.header.stage}
                                  </span>
                                )}
                                {item.location && (
                                  <span className="text-[9px] font-mono text-gray-400">
                                    {item.location}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Recently Added Micro Businesses — hidden during search */}
              {!isFilterActive && (
              <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-2">
                    <Rocket className="h-4 w-4 text-gray-500" />
                    <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                      RECENTLY ADDED MICRO BUSINESSES ({displayMicroCompanies.length})
                    </h3>
                  </div>
                  {isAuthorisedEditor && (
                    <button
                      onClick={() => { setEditingMicro(null); setShowMicroForm(true); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-black text-white rounded-sm text-[9px] font-mono font-bold tracking-wider uppercase hover:bg-gray-900 transition-all cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Micro
                    </button>
                  )}
                </div>

                {microCompanies.length === 0 ? (
                  <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center">
                    <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                      <Rocket className="h-4 w-4 text-gray-400" />
                    </div>
                    <h4 className="font-sans font-semibold text-sm text-gray-900">No Micro Companies Yet</h4>
                    <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                      {isAuthorisedEditor ? "Add the first micro company using the button above." : "Check back later for indie projects and small SaaS tools."}
                    </p>
                  </div>
                ) : (
                  <div className="relative overflow-hidden -mx-4 px-4">
                    <style>{`
                      @keyframes micro-scroll {
                        0% { transform: translateX(0); }
                        100% { transform: translateX(-50%); }
                      }
                      .micro-carousel-track {
                        animation: micro-scroll 40s linear infinite;
                      }
                      .micro-carousel-track:hover {
                        animation-play-state: paused;
                      }
                    `}</style>
                    <div className="micro-carousel-track flex gap-4 w-max">
                      {[...displayMicroCompanies, ...displayMicroCompanies].map((mc, index) => (
                        <div
                          key={mc.id + '-' + index}
                          onClick={() => { handleProfileNavigation('/micro/' + mc.id); setSelectedStartupId(null); }}
                          className="shrink-0 w-56 group relative flex flex-col overflow-hidden rounded-sm border border-[#e0e0d8] bg-white cursor-pointer hover:border-black hover:shadow-md transition-all duration-200"
                        >
                          {mc.screenshotImage && (
                            <div className="h-28 overflow-hidden bg-gray-50 border-b border-[#e0e0d8]">
                              <img src={mc.screenshotImage} alt={mc.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                            </div>
                          )}
                          <div className="p-3 flex flex-col gap-1.5">
                            <h3 className="font-sans text-sm font-bold tracking-tight text-gray-900 group-hover:text-black transition-colors leading-tight">
                              {mc.logoEmoji || "🚀"} {mc.name}
                              {mc.boostedUntil && new Date(mc.boostedUntil).getTime() > Date.now() && (
                                <span className="ml-1.5 inline-flex items-center px-1 py-0.5 rounded-sm bg-amber-50 text-amber-700 border border-amber-200 text-[8px] font-mono font-bold uppercase tracking-wider align-middle">
                                  <Flame className="h-2 w-2 mr-0.5" /> Boosted
                                </span>
                              )}
                            </h3>
                            {mc.oneSentencePitch && (
                              <p className="text-[10px] font-sans text-gray-500 leading-snug line-clamp-2">
                                {mc.oneSentencePitch}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {mc.status && (
                                <span className={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-sm border ${
                                  mc.status.toLowerCase().includes("active")
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                                }`}>
                                  {mc.status}
                                </span>
                              )}
                              {mc.pricingModel && (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 bg-[#f6f6ef] px-1.5 py-0.5 rounded-sm border border-[#e0e0d8]">
                                  {mc.pricingModel}
                                </span>
                              )}
                              <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">
                                {mc.fundingType || "Bootstrapped"}
                              </span>
                            </div>
                            {isAuthorisedEditor && mc.submitterEmail && (
                              <div className="mt-1.5 text-[8px] font-mono text-gray-400 truncate" title={mc.submitterEmail}>
                                Submitted by: {mc.submitterEmail}
                              </div>
                            )}
                          </div>
                          {isAuthorisedEditor && (
                            <div className="absolute top-1 right-1 flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={(e) => { e.stopPropagation(); handleBoostMicro(mc); }}
                                className="p-1 bg-white/90 hover:bg-white rounded-sm text-gray-400 hover:text-amber-600 shadow-sm cursor-pointer"
                                title="Boost (1 hour)"
                              >
                                <Flame className="h-3 w-3" />
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); setEditingMicro(mc); setShowMicroForm(true); }}
                                className="p-1 bg-white/90 hover:bg-white rounded-sm text-gray-400 hover:text-black shadow-sm cursor-pointer"
                                title="Edit"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (!confirm(`Delete "${mc.name}"?`)) return;
                                  try {
                                    await deleteDoc(doc(db, "micro_companies", mc.id));
                                    setMicroCompanies(prev => prev.filter(m => m.id !== mc.id));
                                  } catch (err) {
                                    console.error("Failed to delete:", err);
                                  }
                                }}
                                className="p-1 bg-white/90 hover:bg-white rounded-sm text-gray-400 hover:text-red-600 shadow-sm cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Admin Form Overlay */}
                {showMicroForm && isAuthorisedEditor && (
                  <MicroCompanyForm
                    micro={editingMicro}
                    onClose={() => { setShowMicroForm(false); setEditingMicro(null); }}
                    onSave={(saved) => {
                      if (editingMicro) {
                        setMicroCompanies(prev => prev.map(m => m.id === saved.id ? saved : m));
                      } else {
                        setMicroCompanies(prev => [saved, ...prev]);
                      }
                      setShowMicroForm(false);
                      setEditingMicro(null);
                    }}
                  />
                )}
              </div>
            )}
            </div>
          )}
        </div>

      </div>

      {/* Scroll-to-top button */}
      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 z-50 flex h-9 w-9 items-center justify-center rounded-sm border border-[#e0e0d8] bg-white text-gray-400 hover:text-black hover:border-black shadow-sm transition-all duration-200 cursor-pointer"
          aria-label="Scroll to top"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {/* Blog posts teaser — homepage only */}
      {!showAbout && !showApiDocs && !showBlog && !isLaunchRoute && !isLaunchSubmitRoute &&  recentBlogPosts.length > 0 && (
        <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
          <div className="mx-auto max-w-4xl px-4">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-gray-500" />
                <h3 className="font-mono text-[10px] tracking-widest text-gray-500 uppercase">
                  Latest from the Blog
                </h3>
              </div>
              <Link to="/blog" className="text-[10px] font-mono text-gray-400 hover:text-black hover:underline">
                View all →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {recentBlogPosts.map((post: any) => (
                <Link
                  key={post.slug}
                  to={`/blog/${post.slug}`}
                  className="group bg-white border border-[#e0e0d8] rounded-sm p-4 hover:border-black transition-all"
                >
                  <p className="text-[10px] font-mono text-gray-400 mb-2">
                    {new Date(post.publishedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <h4 className="font-sans text-sm font-bold text-black group-hover:underline leading-snug line-clamp-2">
                    {post.title}
                  </h4>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Site Footer */}
      {!showAbout && !showApiDocs && !showBlog && !isLaunchRoute && !isLaunchSubmitRoute &&  (
        <footer className="w-full mt-16 pt-12 pb-8 border-t border-[#e0e0d8]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center gap-6">
              <div className="flex gap-6 text-[10px] font-mono text-gray-400">
                <Link to="/about" className="hover:text-black hover:underline">About</Link>
                <Link to="/blog" className="hover:text-black hover:underline">Blog</Link>
                <Link to="/api-docs" className="hover:text-black hover:underline">API</Link>
              </div>
            </div>
          </div>
        </footer>
      )}

      {/* Slide-over Overlay form drawers */}
      <AnimatePresence>
        {isSubmitOpen && (
          <SubmissionForm
            // Pre-fill startup name if they typed in search query
            prefilledName={prefilledSubName}
            currentUser={currentUser}
            onSignIn={() => navigate('/login')}
            onClose={() => setIsSubmitOpen(false)}
            onSubmitSuccess={handleCreateSuccess}
            onStreamStart={(tempId) => setStreamingTempIds(prev => [...prev, tempId])}
          />
        )}
      </AnimatePresence>

      {/* Micro Business Submission Form */}
      <AnimatePresence>
        {showMicroSubmissionForm && (
          <MicroBusinessSubmissionForm
            currentUser={currentUser}
            onSignIn={() => navigate('/login')}
            onClose={() => setShowMicroSubmissionForm(false)}
            onSubmitSuccess={() => setShowMicroSubmissionForm(false)}
          />
        )}
      </AnimatePresence>

      {/* Giveaway prompt — shown once after an anonymous visitor opens a profile */}
      <AnimatePresence>
        {showGiveawayPrompt && !currentUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
            onClick={() => setShowGiveawayPrompt(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              className="w-full max-w-sm rounded-sm border border-[#e0e0d8] bg-white p-6 text-center shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#fff4c2] border border-[#ead77e]">
                <Sparkles className="h-4 w-4 text-black" />
              </div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500">Limited-time offer</p>
              <h3 className="mt-2 font-sans text-lg font-black tracking-tight text-gray-900">
                We are giving away lifetime Pro subscriptions
              </h3>
              <p className="mt-2 text-xs font-sans leading-relaxed text-gray-500">
                Get the magic sign-up link by subscribing to the StartupWiki Substack, then keep exploring the directory with Pro access.
              </p>
              <Link
                to="/giveaway"
                onClick={() => setShowGiveawayPrompt(false)}
                className="mt-5 block w-full rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white hover:bg-gray-800 transition-colors"
              >
                Find out how <span aria-hidden="true">→</span>
              </Link>
              <button
                onClick={() => setShowGiveawayPrompt(false)}
                className="mt-2 w-full rounded-sm px-4 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 hover:bg-[#f6f6ef] hover:text-black transition-all cursor-pointer"
              >
                Continue browsing
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
    </div>
  );
}
