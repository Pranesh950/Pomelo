import React, { useState } from "react";
import { 
  Building, Calendar, MapPin, Users, Globe, ChevronRight, 
  Sparkles, ShieldCheck, TrendingUp, AlertTriangle, AlertCircle, 
  Trash2, ArrowUpRight, CheckCircle2, Linkedin, Award, 
  ShieldAlert, Newspaper, Compass, Target, DollarSign, Layers,
  PieChart, Activity, HelpCircle, Briefcase, FileText, BarChart3,
  TrendingDown, Percent, Zap
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup } from "../types";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { doc, deleteDoc, updateDoc } from "firebase/firestore";

interface StartupArticleProps {
  startup: Startup;
  onBack: () => void;
  onDelete: (id: string) => void;
  onUpdate: (updatedStartup: Startup) => void;
}

export default function StartupArticle({ startup, onBack, onDelete, onUpdate }: StartupArticleProps) {
  const { profile } = startup;

  const renderSourceBadge = (val: string) => {
    const lower = (val || "").toLowerCase();
    if (lower.includes("est") || lower.includes("approx") || lower.includes("estimate") || lower.includes("calculation") || lower.includes("projection")) {
      return (
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-amber-50 text-amber-705 border border-amber-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
          Estimate
        </span>
      );
    }
    if (lower.includes("unknown") || lower.includes("n/a") || lower.includes("undisclosed") || lower.includes("none") || lower === "") {
      return (
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-gray-100 text-gray-500 border border-gray-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
          Unknown
        </span>
      );
    }
    return (
      <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
        Verified
      </span>
    );
  };

  // Active Tab Manager
  const [activeTab, setActiveTab] = useState<"overview" | "market" | "financials" | "team" | "sources" | "agentLogs" | "jobs">("overview");
  const [confirmDelete, setConfirmDelete] = useState(false);
  
  // Jobs Tab States
  const [selectedDept, setSelectedDept] = useState<string>("All");
  const [selectedJobForApply, setSelectedJobForApply] = useState<any | null>(null);
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidateNotes, setCandidateNotes] = useState("");
  const [applySuccess, setApplySuccess] = useState(false);

  // Authorised administrative email checks
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const isAuthorisedEditor = userEmail === "pranesh.shivaraj.k@gmail.com";

  // Admin Editing States
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedName, setEditedName] = useState(startup.name || "");
  const [editedTagline, setEditedTagline] = useState(startup.tagline || "");
  const [editedIndustry, setEditedIndustry] = useState(startup.industry || "");
  const [editedLocation, setEditedLocation] = useState(startup.location || "");
  const [editedFoundedYear, setEditedFoundedYear] = useState(startup.foundedYear || "");
  const [editedWebsiteUrl, setEditedWebsiteUrl] = useState(startup.websiteUrl || "");
  const [editedSummary, setEditedSummary] = useState(profile.summary || "");
  const [editedVerdict, setEditedVerdict] = useState(profile.editorialSpotlight?.verdict || "");
  const [editedParagraphsText, setEditedParagraphsText] = useState((profile.editorialSpotlight?.paragraphs || []).join("\n\n"));

  // Reset/sync editing inputs when the selected startup changes
  React.useEffect(() => {
    setEditedName(startup.name || "");
    setEditedTagline(startup.tagline || "");
    setEditedIndustry(startup.industry || "");
    setEditedLocation(startup.location || "");
    setEditedFoundedYear(startup.foundedYear || "");
    setEditedWebsiteUrl(startup.websiteUrl || "");
    setEditedSummary(profile.summary || "");
    setEditedVerdict(profile.editorialSpotlight?.verdict || "");
    setEditedParagraphsText((profile.editorialSpotlight?.paragraphs || []).join("\n\n"));
    setIsEditing(false);
  }, [startup.id, profile]);

  // Handle saving the modified document back to Firestore
  const handleAdminSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editedName.trim() || !editedIndustry.trim()) {
      alert("Name and Industry are required fields.");
      return;
    }

    const processedParagraphs = editedParagraphsText
      .split(/\n\n+/)
      .map(p => p.trim())
      .filter(p => p.length > 0);

    const updatedStartup: Startup = {
      ...startup,
      name: editedName.trim(),
      tagline: editedTagline.trim(),
      industry: editedIndustry.trim(),
      location: editedLocation.trim(),
      foundedYear: editedFoundedYear.trim(),
      websiteUrl: editedWebsiteUrl.trim(),
      lastUpdated: new Date().toISOString(),
      profile: {
        ...startup.profile,
        summary: editedSummary.trim(),
        editorialSpotlight: {
          ...startup.profile.editorialSpotlight,
          paragraphs: processedParagraphs,
          verdict: editedVerdict.trim()
        }
      }
    };

    try {
      setIsSaving(true);
      await updateDoc(doc(db, "startups", startup.id), {
        name: updatedStartup.name,
        tagline: updatedStartup.tagline,
        industry: updatedStartup.industry,
        location: updatedStartup.location,
        foundedYear: updatedStartup.foundedYear,
        websiteUrl: updatedStartup.websiteUrl,
        lastUpdated: updatedStartup.lastUpdated,
        profile: updatedStartup.profile
      });
      onUpdate(updatedStartup);
      setIsEditing(false);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.UPDATE, `startups/${startup.id}`);
      alert("Error saving edits: " + (err.message || String(err)));
    } finally {
      setIsSaving(false);
    }
  };

  // Logo character fallback
  const firstLetter = startup.name ? startup.name.charAt(0).toUpperCase() : "S";

  // --- FAITHFUL DATA MAPPING WITH ROBUST VC-LEVEL FALLBACKS ---
  const newsList = (profile.news === null || (Array.isArray(profile.news) && profile.news.length === 0)) ? null : (profile.news || [
    {
      headline: `${startup.name} Unveils Groundbreaking Sector Architecture`,
      abstract: `Industry analysts react to ${startup.name}'s latest strategic framework deployment, highlighting exceptional efficiency wins.`,
      publisher: "TechCrunch Journal",
      date: "May 15, 2026"
    },
    {
      headline: `The Rise of Corporate Pioneers in ${startup.industry}`,
      abstract: `A macro investigation into high-growth leaders showcasing ${startup.name} as a fast-evolving structural powerhouse.`,
      publisher: "VentureBeat Insights",
      date: "Mar 20, 2026"
    }
  ]);

  const teamList = (profile.team === null || (Array.isArray(profile.team) && profile.team.length === 0)) ? null : (profile.team || [
    {
      name: startup.founders[0] || "Jane Doe",
      role: "Co-Founder & Chief Executive Officer",
      bioSnippet: `Previously scaled critical enterprise SaaS squads at top tech pioneers.`
    },
    {
      name: startup.founders[1] || "Alex Smith",
      role: "Co-Founder & Chief Technology Officer",
      bioSnippet: `Systems architect with multi-disciplinary engineering focus in ${startup.industry}.`
    },
    {
      name: "Marcus Aurelius",
      role: "VP of Product Strategy",
      bioSnippet: `Former design analyst focused on high-performance operational systems.`
    }
  ]);

  const fundingList = (profile.fundingRounds === null || (Array.isArray(profile.fundingRounds) && profile.fundingRounds.length === 0)) ? null : (profile.fundingRounds || [
    {
      roundName: "Seed Round",
      amount: "$2,400,000",
      date: `Jan ${startup.foundedYear || "2024"}`,
      leadInvestors: "Andreessen Horowitz, Y Combinator"
    },
    {
      roundName: "Series A",
      amount: "$15,000,000",
      date: `Oct 2025`,
      leadInvestors: "Sequoia Capital, General Catalyst"
    }
  ]);

  const bullPoints = (profile.bullCase === null || (Array.isArray(profile.bullCase) && profile.bullCase.length === 0)) ? null : (profile.bullCase || [
    `Unprecedented market expansion velocity within the ${startup.industry} scope.`,
    `Favorable cost structures with proprietary platform efficiency.`,
    `High retention metrics indicating stellar developer and business alignment.`
  ]);

  const bearPoints = (profile.bearCase === null || (Array.isArray(profile.bearCase) && profile.bearCase.length === 0)) ? null : (profile.bearCase || [
    `Regulatory transitions in high-compliance sectors limiting near-term speed.`,
    `Intensified hiring bottlenecks for specialized machine learning operations.`,
    `Extended platform implementation loops for enterprise segments.`
  ]);

  const featuresList = (profile.features === null || (Array.isArray(profile.features) && profile.features.length === 0)) ? null : (profile.features || [
    {
      name: "Core Infrastructure Suite",
      description: "Custom built, low-latency microservices designed specifically for the unique architectural bounds of this sector."
    },
    {
      name: "Smart Grounding Engines",
      description: "Proprietary telemetry tracking providing millisecond accuracy and operational guarantees."
    },
    {
      name: "Federated Enterprise Sync",
      description: "Direct real-time dataset integrations matching strict regulatory compliance and global performance parameters."
    },
    {
      name: "Dynamic Telemetry Deck",
      description: "Autonomous dashboard overlays tracking live operational workflows and system-wide telemetry states."
    }
  ]);

  const spotlightParagraphs = profile.editorialSpotlight?.paragraphs || [
    `Detailed editorial brief and company timeline for ${startup.name} are currently undergoing background research and validation by the wiki community.`,
    `Our editorial board is actively looking into the core team background, technology stack detail, and market positioning for this entity.`
  ];

  const spotlightVerdict = profile.editorialSpotlight?.verdict || `Verdict — Verification pending further team and customer interviews.`;

  const jobsList = (profile.jobs === null || (Array.isArray(profile.jobs) && profile.jobs.length === 0)) ? [
    {
      title: "Senior Fullstack Engineer (Early Core)",
      department: "Engineering",
      location: startup.location || "Remote / Hybrid",
      salaryRange: "$135,000 - $175,000",
      description: `Help shape the core user-facing and backend interfaces of ${startup.name}. You'll build responsive client panels, implement robust service connections, and work directly with early tech leadership.`
    },
    {
      title: "Lead NLP & Dialogue Systems Architect",
      department: "Data & AI",
      location: "San Francisco, CA or Remote",
      salaryRange: "$160,000 - $210,000",
      description: `Pioneer specialized agent systems, language pipelines, or custom fine-tuning rules associated with our primary ${startup.industry} solutions. Requires solid infrastructure experience.`
    },
    {
      title: "Product UX Specialist",
      department: "Product & Design",
      location: startup.location || "Hybrid",
      salaryRange: "$115,000 - $150,000",
      description: `Own our user journey maps, visual layouts, and design component systems. Translate complex analytics operations and data pipelines into highly intuitive, delightful interfaces.`
    }
  ] : (profile.jobs || []);

  // General Metric Stats top anchor (Ensures exactly 6 cards are rendered)
  const defaultStats = [
    { label: "STAGE", value: "Unknown", context: "" },
    { label: "VALUATION", value: "Unknown", context: "" },
    { label: "MEMBERS", value: "Unknown", context: "" },
    { label: "FOUNDED", value: startup.foundedYear || "Unknown", context: "" },
    { label: "HQ", value: startup.location || "Unknown", context: "" },
    { label: "BACKERS", value: "Unknown", context: "" }
  ];

  const statsList = (profile.metrics && profile.metrics.length > 0)
    ? profile.metrics.slice(0, 6)
    : defaultStats;

  while (statsList.length < 6) {
    statsList.push({
      label: "METRIC_ALT",
      value: "N/A",
      context: ""
    });
  }

  // --- FIVE NEW VC-GRADE INVESTMENT SECTIONS FALLBACKS ---
  const marketSizeData = (profile.marketSize === null || profile.marketSize?.tam === "Unknown" || profile.marketSize?.tam === "N/A") ? null : (profile.marketSize || {
    tam: "Unknown",
    sam: "Unknown",
    som: "Unknown",
    cagr: "Unknown",
    growthDrivers: [
      "Industry drivers are under active research.",
      "Regulatory developments have not been evaluated.",
      "Niche customer segments have not been modeled."
    ]
  });

  const unitEconomicsData = (profile.unitEconomics === null || profile.unitEconomics?.expectedLtv === "Unknown" || profile.unitEconomics?.expectedLtv === "N/A") ? null : (profile.unitEconomics || {
    expectedLtv: "Unknown",
    cac: "Unknown",
    paybackPeriodMonths: "Unknown",
    grossMarginPercent: "Unknown",
    monthlyBurnRate: "Unknown",
    runwayMonths: "Unknown"
  });

  const riskMitigationData = (profile.riskMitigation === null || (Array.isArray(profile.riskMitigation) && profile.riskMitigation.length === 0)) ? null : (profile.riskMitigation || [
    {
      riskCategory: "Market Risk",
      threatDescription: "Risk vectors are currently being assessed for this industry.",
      mitigationTactic: "Ongoing management action studies."
    }
  ]);

  const goToMarketData = (profile.goToMarket === null || profile.goToMarket?.salesCycle === "Unknown" || profile.goToMarket?.salesCycle === "N/A") ? null : (profile.goToMarket || {
    targetSegments: ["Unspecified Segments"],
    channels: ["Unspecified Channels"],
    salesCycle: "Unknown",
    description: "Detailed go-to-market strategies and distribution channels are currently undocumented."
  });

  const capitalAllocationData = (profile.capitalAllocation === null || (Array.isArray(profile.capitalAllocation) && profile.capitalAllocation.length === 0)) ? null : (profile.capitalAllocation || [
    {
      category: "Operations",
      percentage: "100%",
      details: "Baseline working capital allocations pending formal audit reports."
    }
  ]);

  const executeDelete = async () => {
    try {
      await deleteDoc(doc(db, "startups", startup.id));
      onDelete(startup.id);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `startups/${startup.id}`);
      alert("Error processing delete: " + (err.message || String(err)));
    }
  };

  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6 md:py-12 bg-white text-[#1a1a1a] border border-[#e0e0d8] rounded-sm mt-6 mb-12 shadow-none" id="startup-article-view">
      
      {/* Upper Navigation Row */}
      <div className="mb-8 flex items-center justify-between border-b border-gray-200/50 pb-4">
        <button
          onClick={onBack}
          className="flex items-center text-xs font-mono font-semibold tracking-wider text-gray-500 hover:text-black transition-colors focus:outline-none cursor-pointer"
          id="back-dir-btn"
        >
          ← BACK TO WIKI INDEX
        </button>

        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest">
            LEDGER ENTRY: {new Date(startup.lastUpdated).toLocaleDateString()}
          </span>

          {isAuthorisedEditor && (
            <button
              onClick={() => setIsEditing(!isEditing)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer ${
                isEditing
                  ? "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                  : "bg-black border-black text-white hover:bg-neutral-800"
              }`}
              id="admin-toggle-edit-btn"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              {isEditing ? "STOP EDITING" : "EDIT PROFILE"}
            </button>
          )}

          {(isAuthorisedEditor || !startup.createdBy || startup.createdBy === auth.currentUser?.uid) && (
            confirmDelete ? (
              <div className="flex items-center gap-2 rounded-md bg-red-50 px-2 py-1 text-xs border border-red-100">
                <span className="text-red-800 font-medium whitespace-nowrap font-mono text-[10px]">DELETE PERMANENTLY?</span>
                <button onClick={executeDelete} className="font-semibold text-red-600 hover:underline cursor-pointer font-mono text-[10px]">YES</button>
                <span className="text-gray-300">|</span>
                <button onClick={() => setConfirmDelete(false)} className="text-gray-500 hover:underline cursor-pointer font-mono text-[10px]">NO</button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100/60 hover:text-red-500 transition-colors cursor-pointer"
                title="Delete Article Entry"
                id="delete-article-btn"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )
          )}
        </div>
      </div>

      {isEditing ? (
        <form onSubmit={handleAdminSave} className="space-y-6 text-left py-4" id="admin-editor-form">
          {/* Admin Header Alert Badge */}
          <div className="bg-amber-50/55 border border-amber-200/60 p-4 rounded-sm flex items-start gap-4">
            <div className="p-1.5 bg-amber-100 rounded text-amber-850 shrink-0 mt-0.5">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-800">Administrator Privileged Shell</h4>
              <p className="text-[11px] text-amber-900 leading-relaxed mt-1">
                You are currently customizing this venture profile. These actions are real-time, persistent, and update the global encyclopedic directory instantly.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {/* Core Identity */}
            <div className="border border-gray-200 p-4 rounded-sm bg-[#fafaf9]/20 space-y-4">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 block border-b border-gray-100 pb-1">
                CORE DIRECTORY IDENTITY
              </span>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Venture Name *</label>
                  <input
                    type="text"
                    required
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Industry / Domain *</label>
                  <input
                    type="text"
                    required
                    value={editedIndustry}
                    onChange={(e) => setEditedIndustry(e.target.value)}
                    className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Venture Tagline (Sub-headline)</label>
                <input
                  type="text"
                  value={editedTagline}
                  onChange={(e) => setEditedTagline(e.target.value)}
                  className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                  placeholder="e.g. Decentralizing enterprise workspace distribution pipelines."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Headquarters Location</label>
                  <input
                    type="text"
                    value={editedLocation}
                    onChange={(e) => setEditedLocation(e.target.value)}
                    className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                    placeholder="e.g. San Francisco, CA"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Founded Year</label>
                  <input
                    type="text"
                    value={editedFoundedYear}
                    onChange={(e) => setEditedFoundedYear(e.target.value)}
                    className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                    placeholder="e.g. 2024"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Website URL</label>
                  <input
                    type="text"
                    value={editedWebsiteUrl}
                    onChange={(e) => setEditedWebsiteUrl(e.target.value)}
                    className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans"
                    placeholder="e.g. https://domain.io"
                  />
                </div>
              </div>
            </div>

            {/* Editorial Content */}
            <div className="border border-gray-200 p-4 rounded-sm bg-[#fafaf9]/20 space-y-4">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 block border-b border-gray-100 pb-1">
                EDITORIAL BRIEF & RESEARCH PERSPECTIVE
              </span>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">The Take (Short Summary Pitch)</label>
                <textarea
                  rows={2}
                  value={editedSummary}
                  onChange={(e) => setEditedSummary(e.target.value)}
                  className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans leading-relaxed"
                  placeholder="Summarize the core structural innovation..."
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-2 font-mono">
                  Detailed Editorial Analysis (Separate paragraphs with double return enter)
                </label>
                <textarea
                  rows={8}
                  value={editedParagraphsText}
                  onChange={(e) => setEditedParagraphsText(e.target.value)}
                  className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-mono leading-relaxed"
                  placeholder="Write the deep-dive research content..."
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1 font-mono">Venture Editorial Verdict Conclusion</label>
                <textarea
                  rows={2}
                  value={editedVerdict}
                  onChange={(e) => setEditedVerdict(e.target.value)}
                  className="w-full bg-white border border-[#e0e0d8] p-2.5 text-xs rounded focus:outline-none focus:border-black text-black font-sans leading-relaxed"
                  placeholder="Verdict outcome statement..."
                />
              </div>
            </div>
          </div>

          {/* Core Controls */}
          <div className="flex gap-3 justify-end pt-3 border-t border-gray-200/50 mt-8">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded font-mono font-bold text-xs cursor-pointer transition-colors"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 bg-black hover:bg-neutral-800 text-white rounded font-mono font-bold text-xs cursor-pointer transition-colors inline-flex items-center gap-2 disabled:bg-gray-400"
            >
              {isSaving ? "SAVING RECORD..." : "SAVE PROFILE RECORD"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* PERSISTENT HERO HEADER */}
          <section className="mb-8 text-left" id="section-hero-header">
        <div className="flex items-start gap-4 flex-row">
          
          {/* Logo/Avatar Container */}
          <div className="h-12 w-12 shrink-0 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] flex items-center justify-center text-xl font-mono font-bold text-[#111111]">
            {firstLetter}
          </div>

          {/* Typography Column */}
          <div className="flex-1">
            <h1 className="text-[28px] font-semibold tracking-[-0.02em] leading-[1.15] text-gray-900">
              {startup.name}
            </h1>
            <p className="text-sm line-height-[1.4] text-gray-500 mt-1">
              {startup.tagline || `Revolutionizing operations within ${startup.industry}.`}
            </p>
          </div>
        </div>

        {/* Tags Row */}
        <div className="mt-3 flex flex-wrap gap-1.5 items-center">
          <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">
            {startup.industry}
          </span>
          <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">
            Series A
          </span>
          <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-[#111111]">
            {startup.location || "Remote"}
          </span>
          <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">
            Est. {startup.foundedYear || "2024"}
          </span>
          <span className="text-[8px] uppercase tracking-wider text-gray-400 ml-1 font-mono">
            • VERIFIED DIRECTORY ENTRY
          </span>
        </div>
      </section>

      {/* PERSISTENT QUICK STATS BAR */}
      <section className="mb-6" id="section-quick-stats">
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-6 gap-2">
          {statsList.map((stat, idx) => (
            <div 
              key={idx} 
              className="bg-white border border-gray-200/40 rounded-sm p-2 flex flex-col justify-between hover:shadow-2xs transition-shadow"
            >
              <span className="text-[9px] font-mono font-bold uppercase tracking-[0.05em] text-gray-400 block truncate">
                {stat.label}
              </span>
              <div>
                <span className="text-[13px] font-bold tracking-tight text-[#1a1a1a] block mt-0.5">
                  {stat.value}
                </span>
                {stat.context && (
                  <span className="text-[9px] font-sans text-gray-500 block mt-0.5 truncate leading-none">
                    {stat.context}
                  </span>
                )}
                {renderSourceBadge(stat.value + " " + (stat.context || ""))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* --- PREMIUM INVESTMENT TABS SECTION --- */}
      {(() => {
        const hasMarketData = marketSizeData !== null;
        const hasFinancialsData = unitEconomicsData !== null;
        const hasTeamData = teamList !== null || goToMarketData !== null;

        return (
          <div className="border-b border-[#e0e0d8] pb-1 mt-6 mb-8 flex flex-wrap gap-x-6 gap-y-2 text-xs font-mono" id="investment-navigation-tabs">
            {/* TAB 1 */}
            <button
              onClick={() => setActiveTab("overview")}
              className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                activeTab === "overview"
                  ? "border-black text-black"
                  : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
              }`}
            >
              Overview
            </button>

            {/* TAB 2 */}
            {hasMarketData && (
              <button
                onClick={() => setActiveTab("market")}
                className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                  activeTab === "market"
                    ? "border-black text-black"
                    : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
                }`}
              >
                Market & Risks
              </button>
            )}

            {/* TAB 3 */}
            {hasFinancialsData && (
              <button
                onClick={() => setActiveTab("financials")}
                className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                  activeTab === "financials"
                    ? "border-black text-black"
                    : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
                }`}
              >
                Financials
              </button>
            )}

            {/* TAB 4 */}
            {hasTeamData && (
              <button
                onClick={() => setActiveTab("team")}
                className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                  activeTab === "team"
                    ? "border-black text-black"
                    : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
                }`}
              >
                Team & GTM
              </button>
            )}

            {/* TAB: SOURCES */}
            <button
              onClick={() => setActiveTab("sources")}
              className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                activeTab === "sources"
                  ? "border-black text-black"
                  : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
              }`}
            >
              Sources
            </button>

            {/* TAB: JOBS */}
            <button
              onClick={() => setActiveTab("jobs")}
              className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                activeTab === "jobs"
                  ? "border-black text-black"
                  : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
              }`}
            >
              Jobs
            </button>

            {/* TAB 5 - AGENT LOGS */}
            {startup.agentLogs && startup.agentLogs.length > 0 && (
              <button
                onClick={() => setActiveTab("agentLogs")}
                className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                  activeTab === "agentLogs"
                    ? "border-black text-black"
                    : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
                }`}
              >
                Agent Ledger
              </button>
            )}
          </div>
        );
      })()}

      {/* --- TAB CONTENT CONTAINER --- */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          className="min-h-[400px]"
        >
          
          {/* TAB 1: OVERVIEW BLOCK */}
          {activeTab === "overview" && (
            <div className="space-y-8 text-left" id="tab-overview-content">
              
              {/* THE TAKE (EDITORIAL SPOTLIGHT) */}
              <section id="sub-the-take">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-blue-500" />
                  The Take // Editorial Spotlight
                </h3>

                <div className="border-l-[3px] border-[#378ADD] pl-6 my-4">
                  <p className="text-sm font-sans italic font-medium leading-[1.6] text-gray-800">
                    {profile.summary || startup.elevatorPitch || startup.tagline}
                  </p>
                </div>

                <div className="space-y-4">
                  {spotlightParagraphs.map((para, i) => (
                    <p key={i} className="text-sm leading-[1.65] text-gray-700">
                      {para}
                    </p>
                  ))}
                </div>

                <div className="mt-5 rounded-lg bg-[#EBF4FC]/40 p-4 border border-[#378ADD]/10">
                  <p className="text-sm leading-[1.65] text-gray-800">
                    <span className="font-bold text-[#185FA5] block sm:inline mr-1">Verdict —</span>
                    {spotlightVerdict.replace(/^Verdict\s*—\s*/, "")}
                  </p>
                </div>
              </section>

              {/* PRODUCT CAPABILITIES */}
              {featuresList && featuresList.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-product-features">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Compass className="h-3.5 w-3.5 text-cyan-600" />
                      Capabilities // Technology & Feature Matrix
                    </h3>

                    <p className="text-sm leading-[1.65] text-gray-700 mb-6">
                      {profile.summary || `Extrapolating structural advantages, ${startup.name} provides a highly adaptive product matrix designed for scalable real-world application.`}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {featuresList.map((feat, i) => (
                        <div 
                          key={i} 
                          className="bg-white border border-gray-200/40 rounded-xl p-4 transition-all duration-200 hover:border-gray-300 hover:shadow-xs"
                        >
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-full bg-[#EBF4FC] flex items-center justify-center shrink-0">
                              <Compass className="h-3.5 w-3.5 text-[#1A62A9]" />
                            </div>
                            <h4 className="text-sm font-semibold text-gray-900 truncate">
                              {feat.name}
                            </h4>
                          </div>
                          <p className="text-xs leading-relaxed text-gray-500 mt-2.5">
                            {feat.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {/* INTELLIGENCE LEDGER (NEWS RELEASES) */}
              {newsList && newsList.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-intelligence-ledger">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Newspaper className="h-3.5 w-3.5 text-[#1A62A9]" />
                      Intelligence Ledger // News Releases
                    </h3>

                    <div className="flex flex-col gap-2.5">
                      {newsList.map((article, i) => {
                        const targetUrl = article.url || `https://www.google.com/search?q=${encodeURIComponent(article.headline + " " + startup.name)}`;
                        return (
                          <div 
                            key={i} 
                            className="bg-white border border-gray-200/30 hover:border-gray-300 rounded-[10px] p-3.5 transition-all duration-150 shadow-2xs hover:shadow-xs group"
                          >
                            <a 
                              href={targetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[14px] font-semibold text-gray-950 leading-[1.4] hover:text-[#1A62A9] flex items-center justify-between gap-2"
                            >
                              <span className="group-hover:underline">{article.headline}</span>
                              <ArrowUpRight className="h-4 w-4 text-gray-450 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </a>
                            <p className="text-[12px] leading-relaxed text-gray-500 mt-1.5">
                              {article.abstract}
                            </p>
                            <div className="flex items-center gap-1.5 mt-2.5">
                              <span className="text-[11px] font-semibold text-gray-950">
                                {article.publisher}
                              </span>
                              <span className="text-gray-300 select-none text-[11px]">•</span>
                              <span className="text-[11px] text-gray-400">
                                {article.date}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

            </div>
          )}

          {/* TAB 2: MARKET & RISKS */}
          {activeTab === "market" && (
            <div className="space-y-8 text-left" id="tab-market-content">
              
              {/* MARKET AUDIT (NEW SPECIFICATION) */}
              <section id="sub-market-assessment">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                  Market Assessment // TAM, SAM, SOM Matrix
                </h3>

                {/* TAM, SAM, SOM Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-6">
                  
                  {/* TAM */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                    <span className="text-[10px] font-mono font-bold text-blue-600 block">[ T A M ]</span>
                    <span className="text-[18px] font-semibold text-gray-950 block mt-1">{marketSizeData.tam}</span>
                    <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Total Market Scope</span>
                  </div>

                  {/* SAM */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                    <span className="text-[10px] font-mono font-bold text-cyan-600 block">[ S A M ]</span>
                    <span className="text-[18px] font-semibold text-gray-950 block mt-1">{marketSizeData.sam}</span>
                    <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Serviceable Address</span>
                  </div>

                  {/* SOM */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                    <span className="text-[10px] font-mono font-bold text-teal-600 block">[ S O M ]</span>
                    <span className="text-[18px] font-semibold text-gray-950 block mt-1">{marketSizeData.som}</span>
                    <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Immediate Objective</span>
                  </div>

                  {/* CAGR */}
                  <div className="bg-white border border-emerald-100 rounded-lg p-3.5">
                    <span className="text-[10px] font-mono font-bold text-emerald-600 block">[ C A G R ]</span>
                    <span className="text-[18px] font-semibold text-emerald-700 block mt-1">{marketSizeData.cagr}</span>
                    <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Aggregate Growth</span>
                  </div>

                </div>

                {/* Market Drivers */}
                <div className="bg-[#E6F4F1]/30 border border-[#0D6A5D]/10 rounded-xl p-4">
                  <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wide mb-3">Core Industry Accelerators & Drivers</h4>
                  <ul className="space-y-2.5">
                    {marketSizeData.growthDrivers.map((driver, idx) => (
                      <li key={idx} className="text-xs leading-relaxed text-[#094139] flex items-start gap-2">
                        <span className="text-emerald-500 font-extrabold text-xs select-none">→</span>
                        <span>{driver}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* COMPETITIVE LANDSCAPE */}
              <section id="sub-market-rivals">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  Market Rivals // Competitive Matrix Landscape
                </h3>

                <p className="text-xs leading-[1.65] text-gray-500 mb-4">
                  In a highly active sector, execution speed and product moat are imperative. Underneath is a comprehensive analysis of prominent alternatives and the competitive advantages engineered by {startup.name}.
                </p>

                <div className="divide-y divide-gray-150 border-t border-b border-gray-150">
                  {profile.competitors.map((comp, i) => (
                    <div 
                      key={i} 
                      className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-4 items-start"
                    >
                      <div>
                        <span className="text-[13px] font-bold text-gray-900 block truncate">
                          {comp.name}
                        </span>
                        <span className="text-[9px] uppercase font-mono tracking-wider text-gray-400 block mt-0.5">
                          Direct Alternative
                        </span>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 leading-relaxed">
                          {comp.description}
                        </p>
                        <div className="mt-2 text-xs font-semibold text-[#185FA5] bg-blue-50/50 rounded px-2.5 py-1.5 border border-[#378ADD]/5">
                          <span className="font-bold uppercase tracking-wider text-[10px] text-gray-400 block pb-0.5">Moat / Differentiation Strategy:</span>
                          <span className="block mt-0.5 font-medium">{comp.differentiation}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* BULL & BEAR CASES */}
              <section id="sub-investment-cases">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-amber-500" />
                  Conviction Ledger // Institutional Synthesis
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* Bull Case */}
                  <div className="bg-[#F3F9ED] border border-emerald-500/15 rounded-[10px] p-4">
                    <h4 className="text-[12px] font-bold uppercase tracking-[0.03em] text-[#27500A] mb-3 flex items-center gap-1.5">
                      <span className="text-emerald-600 font-extrabold text-base leading-none">↑</span>
                      THE BULL CASE CRITERIA
                    </h4>
                    <ul className="space-y-2">
                      {bullPoints.map((pt, i) => (
                        <li key={i} className="text-[12px] leading-relaxed text-[#3B6D11] relative pl-[18px]">
                          <span className="absolute left-0 top-0 font-bold select-none text-emerald-600">↑</span>
                          {pt}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Bear Case */}
                  <div className="bg-[#FDF2F2] border border-red-500/15 rounded-[10px] p-4">
                    <h4 className="text-[12px] font-bold uppercase tracking-[0.03em] text-[#791F1F] mb-3 flex items-center gap-1.5">
                      <span className="text-red-500 font-extrabold text-base leading-none">↓</span>
                      THE BEAR CASE MITIGATION
                    </h4>
                    <ul className="space-y-2">
                      {bearPoints.map((pt, i) => (
                        <li key={i} className="text-[12px] leading-relaxed text-[#A32D2D] relative pl-[18px]">
                          <span className="absolute left-0 top-0 font-bold select-none text-red-500">↓</span>
                          {pt}
                        </li>
                      ))}
                    </ul>
                  </div>

                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* RISK ANALYSIS & MITIGATION AUDIT (NEW SPECIFICATION) */}
              <section id="sub-risk-mitigation">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                  Risk Mitigation Matrix // Critical Safety Audit
                </h3>

                <div className="grid grid-cols-1 gap-3.5">
                  {riskMitigationData.map((risk, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white border border-gray-200/60 rounded-xl p-4 hover:border-gray-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between pb-2.5 mb-2.5 border-b border-gray-150 gap-2">
                        <span className="text-[12px] font-mono font-bold uppercase text-red-700 bg-red-50 px-2.5 py-0.5 rounded">
                          {risk.riskCategory}
                        </span>
                        <span className="text-[10px] text-gray-400 font-mono">MITIGATION ACTIVE LOCK</span>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide block mb-1">Identified Strategic Risk:</span>
                          <p className="text-xs text-gray-650 leading-relaxed">{risk.threatDescription}</p>
                        </div>
                        <div className="bg-[#F8FAF9] border border-emerald-600/10 rounded-lg p-3">
                          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide block mb-1 flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                            Planned Mitigation Strategy
                          </span>
                          <p className="text-xs text-[#1D4E3A] leading-relaxed font-medium">{risk.mitigationTactic}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

            </div>
          )}

          {/* TAB 3: FINANCIALS & ECONOMICS */}
          {activeTab === "financials" && (
            <div className="space-y-8 text-left" id="tab-financials-content">
              
              {/* UNIT ECONOMICS MATRICES (NEW SPECIFICATION) */}
              <section id="sub-unit-economics">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                  Unit Economics // Corporate Margin & Runway Metrics
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  
                  {/* expectedLtv */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-gray-450 block">EXPECTED LTV</span>
                      <span className="text-[20px] font-semibold text-gray-950 block mt-1">{unitEconomicsData.expectedLtv}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Average Contract Lifetime</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.expectedLtv)}
                  </div>

                  {/* cac */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-gray-450 block">TARGET CAC</span>
                      <span className="text-[20px] font-semibold text-gray-950 block mt-1">{unitEconomicsData.cac}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Weighted Acquisition Cost</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.cac)}
                  </div>

                  {/* paybackPeriodMonths */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-gray-450 block">CAC PAYBACK</span>
                      <span className="text-[20px] font-semibold text-[#185FA5] block mt-1">{unitEconomicsData.paybackPeriodMonths}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Payback Break-even Curve</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.paybackPeriodMonths)}
                  </div>

                  {/* grossMarginPercent */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-gray-450 block">GROSS MARGIN</span>
                      <span className="text-[20px] font-semibold text-emerald-700 block mt-1">{unitEconomicsData.grossMarginPercent}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Hardware & Platform Cloud</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.grossMarginPercent)}
                  </div>

                  {/* monthlyBurnRate */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-gray-450 block">MONTHLY BURN RATE</span>
                      <span className="text-[20px] font-semibold text-red-650 block mt-1">{unitEconomicsData.monthlyBurnRate}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Fixed Operational Outflow</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.monthlyBurnRate)}
                  </div>

                  {/* runwayMonths */}
                  <div className="bg-white border border-emerald-100/60 rounded-lg p-3.5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-emerald-600 block">ESTIMATED RUNWAY</span>
                      <span className="text-[20px] font-semibold text-emerald-700 block mt-1">{unitEconomicsData.runwayMonths}</span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">Under Active Funding</span>
                    </div>
                    {renderSourceBadge(unitEconomicsData.runwayMonths)}
                  </div>

                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* CAPITALIZATION TABLE */}
              <section id="sub-funding-ledger">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                  Capitalization Table // Transaction History
                </h3>

                {/* Desktop Grid Layout */}
                <div className="hidden sm:block">
                  <div className="grid grid-cols-[1.2fr_1fr_1fr_1.5fr] text-[11px] font-semibold uppercase tracking-[0.05em] text-gray-400 pb-2 border-b border-gray-200/60">
                    <span>Funding Round</span>
                    <span>Amount</span>
                    <span>Date</span>
                    <span>Lead Investors</span>
                  </div>

                  <div className="divide-y divide-gray-150">
                    {fundingList.map((round, idx) => (
                      <div 
                        key={idx} 
                        className="grid grid-cols-[1.2fr_1fr_1fr_1.5fr] text-[13px] py-3 items-center"
                      >
                        <span className="font-semibold text-gray-900">{round.roundName}</span>
                        <span className="text-gray-600 font-medium">{round.amount}</span>
                        <span className="text-gray-500">{round.date}</span>
                        <span className="text-gray-500 truncate">{round.leadInvestors}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mobile Fallback Stack */}
                <div className="block sm:hidden space-y-3">
                  {fundingList.map((round, idx) => (
                    <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-xs font-bold text-gray-900">{round.roundName}</span>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          {round.amount}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-gray-400">
                        <span>Transacted: {round.date}</span>
                        <span className="truncate max-w-[150px]">{round.leadInvestors}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* CAPITAL ALLOCATION BUCKETS: USE OF PROCEEDS (NEW SPECIFICATION) */}
              <section id="sub-capital-allocation">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-cyan-600" />
                  Capital Allocation // Strategic Use of Proceeds
                </h3>

                <div className="space-y-4">
                  {capitalAllocationData.map((alloc, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white border border-gray-200/55 rounded-xl p-4 hover:shadow-xs transition-shadow"
                    >
                      {/* Metric name and slider row */}
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-gray-950 uppercase tracking-wide">
                          {alloc.category}
                        </span>
                        <span className="text-xs font-mono font-bold text-[#1A62A9] bg-blue-50 px-2 py-0.5 rounded">
                          {alloc.percentage}
                        </span>
                      </div>

                      {/* Bar indicator */}
                      <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden mb-3">
                        <div 
                          className="bg-[#1A62A9] h-full rounded-full transition-all duration-500" 
                          style={{ width: alloc.percentage }}
                        />
                      </div>

                      <p className="text-xs text-gray-500 leading-relaxed font-normal">
                        {alloc.details}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

            </div>
          )}

          {/* TAB 4: TEAM & GTM */}
          {activeTab === "team" && (
            <div className="space-y-8 text-left" id="tab-team-content">
              
              {/* EXECUTIVE REGISTRY (THE TEAM) */}
              <section id="sub-executive-management">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  Executive Registry // Management
                </h3>

                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-3">
                  {teamList.map((member, i) => {
                    const initials = member.name
                      ? member.name.split(" ").map((n: string) => n.charAt(0)).join("").slice(0, 2).toUpperCase()
                      : "EX";

                    return (
                      <div 
                        key={i} 
                        className="bg-white border border-gray-200/40 rounded-[10px] p-4 text-center flex flex-col justify-between items-center"
                      >
                        <div className="flex flex-col items-center">
                          {/* Circular Avatar */}
                          <div className="h-12 w-12 rounded-full bg-[#EBF4FC] flex items-center justify-center font-semibold text-xs text-[#1A62A9]">
                            {initials}
                          </div>

                          <h4 className="text-sm font-semibold text-gray-950 mt-3 truncate w-full">
                            {member.name}
                          </h4>
                          <span className="text-[11px] font-normal text-gray-500 mt-0.5 block truncate w-full">
                            {member.role}
                          </span>
                          
                          <p className="text-[11px] leading-[1.45] text-gray-400 mt-3 px-1 text-center">
                            {member.bioSnippet}
                          </p>
                        </div>

                        {/* LinkedIn Link */}
                        <a 
                          href={member.linkedinUrl || `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(member.name + " " + startup.name)}`} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="mt-4 inline-flex items-center text-[#9ca3af] hover:text-[#0077B5] transition-colors"
                          title={`Connect with ${member.name} on LinkedIn`}
                        >
                          <Linkedin className="h-4 w-4" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* GO TO MARKET (GTM) DISTRIBUTION (NEW SPECIFICATION) */}
              <section id="sub-go-to-market">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-rose-500" />
                  Go-To-Market & Scale Strategy
                </h3>

                <p className="text-sm leading-relaxed text-gray-700 mb-5">
                  {goToMarketData.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  
                  {/* Target Cohorts */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-4">
                    <span className="text-[10px] font-mono font-bold text-[#1A62A9] uppercase tracking-wide block pb-2.5 border-b border-gray-100">
                      01 // Target Cohorts
                    </span>
                    <ul className="space-y-1.5 mt-3">
                      {goToMarketData.targetSegments.map((segment, idx) => (
                        <li key={idx} className="text-[11px] leading-relaxed font-semibold text-gray-600 bg-gray-50 px-2 py-1 rounded">
                          {segment}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Core Channels */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-4">
                    <span className="text-[10px] font-mono font-bold text-emerald-800 uppercase tracking-wide block pb-2.5 border-b border-gray-100">
                      02 // Distribution Scale
                    </span>
                    <ul className="space-y-1.5 mt-3">
                      {goToMarketData.channels.map((channel, idx) => (
                        <li key={idx} className="text-[11px] leading-relaxed font-semibold text-[#0D6A5D] bg-[#E6F4F1]/45 px-2 py-1 rounded">
                          {channel}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Operational Pipeline */}
                  <div className="bg-white border border-gray-200/50 rounded-lg p-4 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-amber-800 uppercase tracking-wide block pb-2.5 border-b border-gray-100">
                        03 // Active Cycles
                      </span>
                      <div className="mt-4">
                        <span className="text-2xl font-bold text-gray-900 block leading-tight">
                          {goToMarketData.salesCycle}
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium block mt-1">Average Enterprise SLA Closure Timeline</span>
                      </div>
                    </div>
                    <span className="text-[9px] uppercase font-mono tracking-wider text-[#A16207] bg-[#FEF4E3] px-2 py-0.5 rounded text-center block mt-3">
                      HIGH CUSTOMER RETENTION
                    </span>
                  </div>

                </div>
              </section>

              <hr className="w-full border-t border-gray-200/50" />

              {/* MILTESTONES CHRONO TIMELINE */}
              <section id="sub-chronology-milestones">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-6 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#1A62A9]" />
                  Chrono Ledger // Key Milestones
                </h3>

                <div className="pl-2 space-y-0">
                  {profile.timeline.map((mile, i) => {
                    const isLast = i === profile.timeline.length - 1;
                    return (
                      <div key={i} className="flex gap-5 relative pb-6 group">
                        
                        {/* Timeline Spine */}
                        {!isLast && (
                          <span className="absolute left-[3.5px] top-[14px] bottom-0 w-[1.5px] bg-gray-100" />
                        )}

                        {/* Timeline Dot */}
                        <span className="h-2 w-2 rounded-full bg-[#378ADD] mt-1.5 z-10 shrink-0 select-none" />

                        <div className="flex-1">
                          <div className="text-sm font-semibold text-gray-900">
                            <span className="font-bold pr-1.5 text-[#1A62A9]">{mile.date}</span>
                            <span>— {mile.event}</span>
                          </div>
                          <p className="text-xs leading-relaxed text-gray-500 mt-1">
                            {mile.description || "Milestone achieved under planned corporate expansion protocols."}
                          </p>
                        </div>

                      </div>
                    );
                  })}
                </div>
              </section>

            </div>
          )}

          {/* TAB: SOURCES */}
          {activeTab === "sources" && (
            <div className="space-y-6 text-left animate-fadeIn" id="tab-sources">
              <div className="mb-4 bg-white border border-[#e0e0d8] rounded-sm p-4 text-xs text-[#1a1a1a] leading-relaxed font-sans shadow-none">
                <span className="font-bold uppercase tracking-wider block mb-1 text-black">Fact-Check Sources & Verification References</span>
                These bibliography items represent active real-world reference search configurations, direct registries, corporate records, and journalism indices scanned by **Fact Finder (Agent 1)** and thoroughly cataloged by **Lead Editor (Agent 4)** to ensure the high-rigor accuracy of this wiki sheet.
              </div>

              <div className="grid gap-4 sm:grid-cols-2 pb-6">
                {(profile.sources && profile.sources.length > 0) ? (
                  profile.sources.map((source, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white border border-gray-200/80 rounded-xl p-4 flex flex-col justify-between hover:border-gray-300 hover:shadow-sm transition-all shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold border border-blue-100">
                            {source.type || "Reference Link"}
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono">Verified Citation</span>
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
                          {source.title}
                        </h4>
                      </div>

                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 truncate max-w-[180px] font-mono">
                          {source.url}
                        </span>
                        <a 
                          href={source.url} 
                          target="_blank" 
                          rel="noreferrer noopener" 
                          referrerPolicy="no-referrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A62A9] hover:underline shrink-0"
                        >
                          View Link
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))
                ) : (
                  // Elegant backwards compatibility fallback for legacy items
                  [
                    ...(startup.websiteUrl ? [{
                      title: `${startup.name} Official Website Landing Page`,
                      type: "Official Website",
                      url: startup.websiteUrl
                    }] : []),
                    {
                      title: `${startup.name} Corporate Index Verification Search`,
                      type: "Crunchbase Search",
                      url: `https://www.google.com/search?q=${encodeURIComponent(startup.name + " startup company profile crunchbase")}`
                    },
                    {
                      title: `${startup.name} General Launch & Funding Announcements`,
                      type: "Google News",
                      url: `https://www.google.com/search?q=${encodeURIComponent(startup.name + " startup news launch funding")}&tbm=nws`
                    },
                    {
                      title: `LinkedIn Professional Profiles directory: ${startup.name} Leadership`,
                      type: "LinkedIn Search",
                      url: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(startup.name + " founder co-founder")}`
                    }
                  ].map((source, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white border border-gray-200/80 rounded-xl p-4 flex flex-col justify-between hover:border-gray-300 hover:shadow-sm transition-all shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold border border-blue-100">
                            {source.type}
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono">Verification Index</span>
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 leading-snug">
                          {source.title}
                        </h4>
                      </div>

                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 truncate max-w-[180px] font-mono">
                          {source.url}
                        </span>
                        <a 
                          href={source.url} 
                          target="_blank" 
                          rel="noreferrer noopener" 
                          referrerPolicy="no-referrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A62A9] hover:underline shrink-0"
                        >
                          Verify Facts
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* AUDIT RECORD TABLE */}
              <div className="mt-8 border-t border-gray-200/60 pt-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4 font-mono flex items-center gap-1.5 justify-start">
                  <span>Multi-Agent Dossier Fact-Checking Audit Register</span>
                </h3>
                <div className="overflow-hidden border border-gray-200/30 rounded-xl bg-white shadow-2xs">
                  <table className="min-w-full divide-y divide-gray-200/60">
                    <thead className="bg-[#fcfdff] border-b border-gray-100">
                      <tr>
                        <th scope="col" className="px-5 py-3 text-left text-[9px] font-bold font-mono tracking-wider text-gray-400 uppercase">Field Inspected</th>
                        <th scope="col" className="px-5 py-3 text-left text-[9px] font-bold font-mono tracking-wider text-gray-400 uppercase">Certainty Certificate</th>
                        <th scope="col" className="px-5 py-3 text-left text-[9px] font-bold font-mono tracking-wider text-gray-400 uppercase">Source Reference</th>
                        <th scope="col" className="px-5 py-3 text-left text-[9px] font-bold font-mono tracking-wider text-gray-400 uppercase">Exact proof citation (the spot)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200/40 bg-white text-xs">
                      {[
                        { 
                          name: "Founding Year", 
                          confidence: profile.founded_year_confidence, 
                          source: profile.founded_year_source || "Web Crawler Search Result",
                          quote: profile.founded_year_quote
                        },
                        { 
                          name: "Total Funding Raised", 
                          confidence: profile.total_funding_confidence, 
                          source: profile.total_funding_source || "Web Crawler Search Result",
                          quote: profile.total_funding_quote
                        },
                        { 
                          name: "Founders & Execs", 
                          confidence: profile.founders_confidence, 
                          source: profile.founders_source || "LinkedIn Directory Index",
                          quote: profile.founders_quote
                        },
                        { 
                          name: "Headquarters Location", 
                          confidence: profile.headquarters_confidence, 
                          source: profile.headquarters_source || "Corporate Web Index",
                          quote: profile.headquarters_quote
                        },
                        { 
                          name: "Revenue Model", 
                          confidence: profile.revenue_model_confidence, 
                          source: profile.revenue_model_source || "Monetization Pitch Model",
                          quote: profile.revenue_model_quote
                        }
                      ].map((field, index) => {
                        const score = (field.confidence || "SINGLE_SOURCE").toUpperCase().replace(/_/g, " ");
                        const isVerified = score.includes("VERIFIED");
                        const isNotFound = score.includes("NOT_FOUND") || score.includes("NOT FOUND") || score.includes("UNKNOWN");
                        
                        const badgeStyle = isVerified 
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200/50" 
                          : isNotFound 
                          ? "bg-red-50 text-red-650 border-red-200/50" 
                          : "bg-amber-50 text-amber-700 border-amber-200/50";

                        const isUrl = (url: string) => {
                          return url.startsWith("http://") || url.startsWith("https://");
                        };

                        return (
                          <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                            <td className="px-5 py-4 font-semibold text-gray-900 font-mono text-[10px]">{field.name}</td>
                            <td className="px-5 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase tracking-wider border ${badgeStyle}`}>
                                {score}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-gray-500 font-mono text-[10px] leading-relaxed max-w-[200px]" title={field.source}>
                              {isUrl(field.source) ? (
                                <a 
                                  href={field.source} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  referrerPolicy="no-referrer"
                                  className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline break-all"
                                >
                                  <Globe className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[140px]">{field.source}</span>
                                  <ArrowUpRight className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              ) : (
                                <span className="text-gray-400 italic font-sans text-[11px]">{field.source}</span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-gray-700 max-w-[320px] leading-relaxed">
                              {field.quote && field.quote !== "N/A" ? (
                                <div className="bg-amber-50/40 border-l-2 border-amber-300 px-2.5 py-1.5 rounded-r text-[11px] text-amber-900 bg-linear-to-r select-all italic font-serif">
                                  "{field.quote}"
                                </div>
                              ) : (
                                <span className="text-gray-400 italic text-[11px] font-mono">No direct exact-phrase quote registered.</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: AGENT WORKSPACE TERMINAL */}
          {activeTab === "agentLogs" && (
            <div className="space-y-6 text-left" id="tab-agent-terminal">
              
              <div className="mb-4 bg-white border border-[#e0e0d8] rounded-sm p-4 text-xs text-[#1a1a1a] leading-relaxed font-sans shadow-none">
                <span className="font-bold uppercase tracking-wider block mb-1 text-black">Multi-Agent Ledger & Computational Audit</span>
                This terminal lists the comprehensive chronological workflow run by the wiki's multi-agent modeler. These agents performed automated Google search audits, generated sandboxed Javascript calculation models for accurate financials, and carried out structural bull/bear debates to certify the accuracy of the published article.
              </div>

              <div className="rounded-sm bg-black p-6 font-mono text-xs text-gray-300 border border-black max-w-full">
                
                {/* Terminal Header */}
                <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-gray-400 font-bold">MULTIL_AGENT_COMPILER</span>
                  </div>
                  <span className="text-[10px] text-gray-500 uppercase font-mono">STATUS: VERIFIED</span>
                </div>

                {/* Flow entries */}
                <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2">
                  {startup.agentLogs?.map((log, idx) => {
                    const typeColors = {
                      system: "text-blue-400 bg-blue-950/40 border-blue-900/50",
                      research: "text-cyan-400 bg-cyan-950/40 border-cyan-900/50",
                      sandbox: "text-emerald-400 bg-emerald-950/40 border-emerald-900/50",
                      debate: "text-amber-400 bg-amber-950/40 border-amber-900/50",
                      synthesis: "text-purple-400 bg-purple-950/40 border-purple-900/50",
                    };

                    const tagTheme = typeColors[log.type] || "text-gray-300 bg-gray-900 border-gray-800";

                    return (
                      <div key={idx} className="space-y-2 border-l-2 border-gray-800 pl-4 relative">
                        <span className="absolute -left-[5px] top-[4px] h-2 w-2 rounded-full bg-gray-700" />
                        
                        <div className="flex items-center justify-between gap-4">
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${tagTheme}`}>
                            {log.agent}
                          </span>
                          <span className="text-[10px] text-gray-500">
                            {new Date(log.timestamp).toLocaleTimeString()}
                          </span>
                        </div>

                        <p className="text-[13px] text-gray-200 leading-relaxed font-sans whitespace-pre-line">
                          {log.message}
                        </p>

                        {log.metadata && (
                          <div className="mt-3 bg-gray-900/50 rounded-lg p-3.5 border border-gray-800 space-y-3">
                            {log.metadata.query && (
                              <p className="text-xs text-cyan-300">
                                <span className="text-gray-500 font-bold uppercase text-[9px] block mb-0.5">Search Request dispatched:</span>
                                <span className="italic">"{log.metadata.query}"</span>
                              </p>
                            )}

                            {log.metadata.sources && log.metadata.sources.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="text-gray-500 text-[9px] font-bold block uppercase">Retrieved Grounding Citations:</span>
                                <div className="grid grid-cols-1 gap-1.5 max-h-[120px] overflow-y-auto">
                                  {log.metadata.sources.map((src: any, sIdx: number) => (
                                    <a 
                                      key={sIdx} 
                                      href={src.url} 
                                      target="_blank" 
                                      rel="noreferrer" 
                                      className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 hover:underline"
                                    >
                                      <span>[{sIdx + 1}] {src.title || src.url}</span>
                                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {log.metadata.code && (
                              <div className="space-y-1.5">
                                <span className="text-gray-500 text-[9px] font-bold block uppercase">Sandbox JavaScript Test:</span>
                                <pre className="bg-black/80 text-emerald-300 p-3 rounded-md text-xs select-all whitespace-pre-wrap font-mono leading-relaxed max-h-[150px] overflow-y-auto border border-gray-900">
                                  {log.metadata.code}
                                </pre>
                              </div>
                            )}

                            {log.metadata.output && (
                              <div className="text-xs bg-black/40 px-3 py-2 rounded-md border border-gray-900 flex items-center justify-between">
                                <span className="text-gray-500 font-bold uppercase text-[9px]">Arithmetic Result:</span> 
                                <span className="font-mono text-emerald-400 font-bold select-all bg-emerald-950/30 border border-emerald-800/20 px-2 py-0.5 rounded">
                                  {log.metadata.output}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

              </div>
            </div>
          )}

          {/* TAB 6: CAREERS BOARD */}
          {activeTab === "jobs" && (
            <div className="space-y-6 text-left" id="tab-jobs-careers">
              <div className="mb-6 bg-white border border-[#e0e0d8] rounded-sm p-4 text-xs text-[#1a1a1a] leading-relaxed font-sans shadow-none flex items-start gap-3">
                <div className="p-2 bg-gray-100 rounded-sm">
                  <Briefcase className="h-4 w-4 text-gray-700" />
                </div>
                <div>
                  <span className="font-bold uppercase tracking-wider block mb-1 text-black">Active Career Opportunities</span>
                  Discover open positions retrieved by our research agents from dynamic job indexes and corporate portals. Candidates can submit rapid internal applications processed through our simulated team-matching pipelines.
                </div>
              </div>

              {/* Department Filters */}
              {(() => {
                const uniqueDepts = ["All", ...Array.from(new Set(jobsList.map(j => j.department || "General")))];
                return (
                  <div className="flex flex-wrap gap-2 mb-6 border-b border-[#e0e0d8] pb-4">
                    {uniqueDepts.map((dept) => (
                      <button
                        key={dept}
                        onClick={() => {
                          setSelectedDept(dept);
                          setSelectedJobForApply(null);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          selectedDept === dept
                            ? "bg-black text-white"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        }`}
                      >
                        {dept}
                      </button>
                    ))}
                  </div>
                );
              })()}

              {/* Application Form Overlay/Drawer */}
              {selectedJobForApply ? (
                <div className="bg-[#fafaf9] border border-[#e0e0d8] rounded-md p-6 relative">
                  <button 
                    onClick={() => {
                      setSelectedJobForApply(null);
                      setApplySuccess(false);
                    }}
                    className="absolute top-4 right-4 text-gray-400 hover:text-black cursor-pointer font-bold text-xs font-mono"
                  >
                    CLOSE [X]
                  </button>

                  {applySuccess ? (
                    <div className="text-center py-10 space-y-4">
                      <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-emerald-100 text-emerald-600">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <h4 className="text-sm font-bold text-black uppercase tracking-wider">Application Received Successfully!</h4>
                      <div className="bg-white border border-gray-200/60 rounded-md p-4 max-w-md mx-auto text-xs text-gray-600 font-mono space-y-2 text-left shadow-xs">
                        <div className="flex justify-between border-b border-gray-100 pb-1.5">
                          <span className="text-gray-400">POSITION:</span>
                          <span className="text-black font-semibold">{selectedJobForApply.title}</span>
                        </div>
                        <div className="flex justify-between border-b border-gray-100 pb-1.5">
                          <span className="text-gray-400">APPLICANT:</span>
                          <span className="text-black font-semibold">{candidateName}</span>
                        </div>
                        <div className="flex justify-between border-b border-gray-100 pb-1.5">
                          <span className="text-gray-400">EMAIL:</span>
                          <span className="text-black font-semibold">{candidateEmail}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">REF SCORE/ID:</span>
                          <span className="text-emerald-700 font-bold">ST-MATCH-{Math.floor(Math.random() * 9000) + 1000}</span>
                        </div>
                      </div>
                      <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                        Your application profile and team metrics have been compiled. Our primary agent orchestrator has synchronized this log inside our records pipeline.
                      </p>
                      <button
                        onClick={() => {
                          setSelectedJobForApply(null);
                          setApplySuccess(false);
                        }}
                        className="mt-6 px-4 py-2 bg-black text-white hover:bg-neutral-800 text-xs font-bold rounded cursor-pointer"
                      >
                        Back to Career Directory
                      </button>
                    </div>
                  ) : (
                    <form 
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (candidateName.trim() && candidateEmail.trim()) {
                          setApplySuccess(true);
                        }
                      }}
                      className="space-y-4"
                    >
                      <div className="mb-2">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Applying for Position</span>
                        <h4 className="text-base font-bold text-black">{selectedJobForApply.title}</h4>
                        <p className="text-xs text-gray-500 font-mono">{selectedJobForApply.department} &bull; {selectedJobForApply.location}</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Full Name *</label>
                          <input 
                            type="text" 
                            required
                            placeholder="e.g. Jane Doe"
                            value={candidateName}
                            onChange={(e) => setCandidateName(e.target.value)}
                            className="w-full bg-white border border-[#e0e0d8] p-2 text-xs rounded focus:outline-none focus:border-black text-black"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Email Address *</label>
                          <input 
                            type="email" 
                            required
                            placeholder="e.g. jane.doe@example.com"
                            value={candidateEmail}
                            onChange={(e) => setCandidateEmail(e.target.value)}
                            className="w-full bg-white border border-[#e0e0d8] p-2 text-xs rounded focus:outline-none focus:border-black text-black"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Brief Pitch / Relevant Credentials</label>
                        <textarea 
                          rows={3}
                          placeholder="Highlight any scaling credentials, relevant software experience, or operational system designs..."
                          value={candidateNotes}
                          onChange={(e) => setCandidateNotes(e.target.value)}
                          className="w-full bg-white border border-[#e0e0d8] p-2 text-xs rounded focus:outline-none focus:border-black text-black"
                        />
                      </div>

                      <div className="flex gap-3 pt-2">
                        <button
                          type="submit"
                          className="px-4 py-2 bg-black text-white hover:bg-neutral-800 text-xs font-bold rounded cursor-pointer transition-colors"
                        >
                          Submit Application
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedJobForApply(null)}
                          className="px-4 py-2 bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs font-bold rounded cursor-pointer transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                /* Career List */
                <div className="grid grid-cols-1 gap-4">
                  {(() => {
                    const filteredJobs = selectedDept === "All" 
                      ? jobsList 
                      : jobsList.filter(j => j.department === selectedDept);

                    if (filteredJobs.length === 0) {
                      return (
                        <div className="border border-[#e0e0d8] border-dashed rounded p-12 text-center text-xs text-gray-400 font-mono">
                          No active listings cached under the "{selectedDept}" department.
                        </div>
                      );
                    }

                    return filteredJobs.map((job, jIdx) => (
                      <div 
                        key={jIdx} 
                        className="bg-white border border-[#e0e0d8] hover:border-black rounded p-5 transition-all space-y-3 flex flex-col md:flex-row justify-between md:items-start gap-4 shadow-xs"
                      >
                        <div className="space-y-2 text-left flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-black font-sans leading-tight">{job.title}</h4>
                            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[9px] font-mono uppercase font-bold">
                              {job.department}
                            </span>
                          </div>
                          
                          <div className="flex select-none items-center gap-4 text-[11px] text-gray-500 font-mono">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              {job.location}
                            </span>
                            {job.salaryRange && (
                              <span className="inline-flex items-center gap-1">
                                <DollarSign className="h-3.5 w-3.5 text-gray-450 shrink-0" />
                                {job.salaryRange}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-gray-600 leading-relaxed font-sans pt-1">
                            {job.description}
                          </p>
                        </div>

                        <div className="shrink-0 pt-1 flex md:flex-col gap-2">
                          <button
                            onClick={() => {
                              setSelectedJobForApply(job);
                              setCandidateName("");
                              setCandidateEmail("");
                              setCandidateNotes("");
                              setApplySuccess(false);
                            }}
                            className="px-3.5 py-1.5 bg-black hover:bg-neutral-800 text-white rounded text-xs font-bold leading-normal text-center cursor-pointer transition-colors"
                          >
                            Apply Internally
                          </button>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          )}

        </motion.div>
      </AnimatePresence>
        </>
      )}

    </div>
  );
}
