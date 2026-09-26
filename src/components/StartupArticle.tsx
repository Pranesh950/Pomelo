import React, { useState } from "react";
import {
  Building, Calendar, Users, Globe, ChevronRight, ChevronDown,
  Sparkles, ShieldCheck, TrendingUp, AlertTriangle, AlertCircle,
  Trash2, ArrowUpRight, Linkedin, Award,
  ShieldAlert, Newspaper, Target, DollarSign, Layers,
  PieChart, Activity, HelpCircle, BarChart3,
  TrendingDown, Percent, Zap, Cpu, ShoppingBag, Banknote,
  Lightbulb
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup } from "../types";
import { auth, db, handleFirestoreError, OperationType, adminFetch } from "../firebase";
import { doc, deleteDoc, setDoc } from "firebase/firestore";
import { isEmptyOrPlaceholder } from "../pipelines/schema/sanitizer";

interface StartupArticleProps {
  startup: Startup;
  similarStartups?: Startup[];
  onBack: () => void;
  onDelete: (id: string) => void;
  onUpdate: (updatedStartup: Startup) => void;
}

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

function getCategorySlug(industry: string | undefined | null): string | null {
  if (!industry) return null;
  if (CATEGORY_SLUGS[industry]) return CATEGORY_SLUGS[industry];
  const lower = industry.toLowerCase();
  for (const [cat, slug] of Object.entries(CATEGORY_SLUGS)) {
    if (cat.toLowerCase() === lower || lower.includes(cat.toLowerCase()) || cat.toLowerCase().includes(lower)) {
      return slug;
    }
  }
  return null;
}

export default function StartupArticle({ startup, similarStartups, onBack, onDelete, onUpdate }: StartupArticleProps) {
  const { profile } = startup;
  const headerData: any = profile?.header || {};

  const findSource = (keyword: string) => {
    if (!sourcesList) return null;
    const lower = keyword.toLowerCase();
    return sourcesList.find((s: any) =>
      s.claim?.toLowerCase().includes(lower) ||
      s.sourceName?.toLowerCase().includes(lower)
    ) || null;
  };

  const renderSourceIndicator = (keyword: string) => {
    const match = findSource(keyword);
    if (!match) return null;
    return (
      <a
        href={match.url}
        target="_blank"
        rel="noreferrer noopener"
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-blue-500 hover:text-blue-700 bg-blue-50/50 hover:bg-blue-100 border border-blue-200/50 px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
        title={`Source: ${match.sourceName}`}
      >
        source <ArrowUpRight className="h-2.5 w-2.5" />
      </a>
    );
  };

  // Values that literally announce themselves as approximations, rather than relying on the
  // loose "est" substring match that also fires on "latest", "largest", "interest", etc.
  const ESTIMATE_VALUE_RE = /\best\.|\bestimate|\bapprox|\bcalculation|\bprojection/i;

  const renderSourceBadge = (val: string, verified?: boolean) => {
    const lower = (val || "").toLowerCase();
    if (ESTIMATE_VALUE_RE.test(val || "")) {
      return (
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
          Estimate
        </span>
      );
    }
    if (lower.includes("unknown") || lower.includes("n/a") || lower.includes("undisclosed") || lower.includes("not disclosed") || lower.includes("none") || lower.trim() === "") {
      return (
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-gray-100 text-gray-500 border border-gray-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
          Unknown
        </span>
      );
    }
    // The badge reflects the entry's own verified flag: a fact we sourced vs. a figure the
    // company reports. Stage is not a proxy for this — a pre-seed headcount or batch is still a fact.
    if (!verified) {
      return (
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
          Estimate
        </span>
      );
    }
    return (
      <span className="text-[9px] font-mono font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/50 px-1.5 py-0.5 rounded mt-1.5 inline-block">
        Verified
      </span>
    );
  };

  const [activeTab, setActiveTab] = useState<"overview" | "financials" | "investors" | "products-tech" | "market" | "team" | "timeline-news" | "sources">("overview");
  const [confirmDelete, setConfirmDelete] = useState(false);



  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const isAuthorisedEditor = userEmail === "pranesh.shivaraj.k@gmail.com";
  const isLoggedIn = !!auth.currentUser;

  const escapeCsv = (value: unknown): string => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const flattenForExport = (value: unknown, prefix = ""): Array<[string, string]> => {
    if (value === null || value === undefined) return prefix ? [[prefix, ""]] : [];
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => flattenForExport(item, prefix ? `${prefix}.${index + 1}` : String(index + 1)));
    }
    if (typeof value === "object") {
      return Object.entries(value as Record<string, unknown>).flatMap(([key, item]) =>
        flattenForExport(item, prefix ? `${prefix}.${key}` : key)
      );
    }
    return [[prefix, String(value)]];
  };

  const downloadCsv = () => {
    if (!isLoggedIn) return;
    const rows = flattenForExport(startup);
    const csv = [["Field", "Value"], ...rows].map(row => row.map(escapeCsv).join(",")).join("\\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${startup.id}-startupwiki-profile.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = () => {
    if (!isLoggedIn) return;
    const printWindow = window.open("", "_blank", "noopener,noreferrer,width=900,height=700");
    if (!printWindow) {
      alert("Please allow pop-ups to export the PDF.");
      return;
    }
    const rows = flattenForExport(startup).map(([field, value]) =>
      `<tr><td>${field.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td><td>${value.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td></tr>`
    ).join("");
    printWindow.document.write(`<!doctype html><html><head><title>${startup.name.replace(/</g, "&lt;") } — StartupWiki</title><style>body{font-family:Arial,sans-serif;color:#111;padding:32px}h1{font-size:24px;margin:0 0 6px}p{color:#666;margin:0 0 24px}table{border-collapse:collapse;width:100%;font-size:11px}td{border:1px solid #ddd;padding:7px;vertical-align:top}td:first-child{font-weight:bold;width:28%;background:#f6f6ef;word-break:break-word}td:last-child{white-space:pre-wrap;word-break:break-word}@media print{body{padding:0}}</style></head><body><h1>${startup.name.replace(/</g, "&lt;")}</h1><p>StartupWiki profile · Exported ${new Date().toLocaleDateString()}</p><table>${rows}</table><script>window.onload=function(){window.print();}</script></body></html>`);
    printWindow.document.close();
  };

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [rawJson, setRawJson] = useState("");
  const [showRawEditor, setShowRawEditor] = useState(false);
  const [rawJsonError, setRawJsonError] = useState("");
  const [showAdminChat, setShowAdminChat] = useState(false);
  const [enhanceLoading, setEnhanceLoading] = useState(false);
  const [updateLoading, setUpdateLoading] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanNote, setScanNote] = useState("");
  const [showScanNote, setShowScanNote] = useState(false);
  const [sectionScanNotes, setSectionScanNotes] = useState<Record<string, string>>({});
  const [sectionNoteOpen, setSectionNoteOpen] = useState<string | null>(null);
  const [scanningSection, setScanningSection] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [sectionEditData, setSectionEditData] = useState<Record<string, string>>({});
  const [sectionEditOpen, setSectionEditOpen] = useState<Record<string, boolean>>({});
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [pendingRefresh, setPendingRefresh] = useState(false);
  const [editedName, setEditedName] = useState(startup.name || "");
  const [editedTagline, setEditedTagline] = useState(startup.tagline || "");
  const [editedIndustry, setEditedIndustry] = useState(startup.industry || "");
  const [editedLocation, setEditedLocation] = useState(startup.location || "");
  const [editedFoundedYear, setEditedFoundedYear] = useState(startup.foundedYear || "");
  const [editedWebsiteUrl, setEditedWebsiteUrl] = useState(startup.websiteUrl || "");
  const [editedFounders, setEditedFounders] = useState((startup.founders || []).join(", "));

  const [editedHeaderLogo, setEditedHeaderLogo] = useState(profile?.header?.logo || "");
  const [editedHeaderName, setEditedHeaderName] = useState(profile?.header?.name || "");
  const [editedHeaderTagline, setEditedHeaderTagline] = useState(profile?.header?.tagline || "");
  const [editedHeaderFoundedYear, setEditedHeaderFoundedYear] = useState(profile?.header?.foundedYear || "");
  const [editedHeaderHq, setEditedHeaderHq] = useState(profile?.header?.hq || "");
  const [editedHeaderEmployeeCount, setEditedHeaderEmployeeCount] = useState(profile?.header?.employeeCount || "");
  const [editedHeaderWebsite, setEditedHeaderWebsite] = useState(profile?.header?.website || "");
  const [editedHeaderStage, setEditedHeaderStage] = useState(profile?.header?.stage || "");

  const [editedTheTake, setEditedTheTake] = useState(profile?.theTake || "");
  const [editedAbout, setEditedAbout] = useState(profile?.about || "");
  const [editedQuickStats, setEditedQuickStats] = useState<any[]>(profile?.quickStats || []);
  const [editedLatestSignal, setEditedLatestSignal] = useState<any[]>(profile?.latestSignal || []);

  const [editedFundingRounds, setEditedFundingRounds] = useState<any[]>(profile?.fundingRounds || []);
  const [editedValuationHistory, setEditedValuationHistory] = useState<any[]>(profile?.valuationHistory || []);

  const [editedKeyFinancialMetrics, setEditedKeyFinancialMetrics] = useState<any>(profile?.keyFinancialMetrics || { grossMargin: "", ltvCac: "", paybackPeriod: "", arr: "" });
  const [editedRevenueStatus, setEditedRevenueStatus] = useState<any>(profile?.revenueStatus || { text: "", sourced: false, source: "" });
  const [editedCapTableSummary, setEditedCapTableSummary] = useState<any[]>(profile?.capTableSummary || []);

  const [editedInvestorCards, setEditedInvestorCards] = useState<any[]>(profile?.investorCards || []);
  const [editedRoundByRound, setEditedRoundByRound] = useState<any[]>(profile?.roundByRound || []);
  const [editedNotableAngels, setEditedNotableAngels] = useState<any[]>(profile?.notableAngels || []);

  const [editedProducts, setEditedProducts] = useState<any[]>(profile?.products || []);
  const [editedPricingModel, setEditedPricingModel] = useState(profile?.pricingModel || "");
  const [editedIntegrationEcosystem, setEditedIntegrationEcosystem] = useState<string[]>((profile?.integrationEcosystem || []).filter(Boolean));

  const [editedTechStack, setEditedTechStack] = useState<any[]>(profile?.techStack || []);
  const [editedProprietaryTech, setEditedProprietaryTech] = useState<any[]>(profile?.proprietaryTech || []);
  const [editedCoreIP, setEditedCoreIP] = useState<any>(profile?.coreIP || { patents: [], proprietarySystems: [], keyClaims: [] });
  const [editedDifferentiationFlags, setEditedDifferentiationFlags] = useState<any>(profile?.differentiationFlags || { technicallyNovel: [], commerciallyPositioned: [] });


  const [editedMarketDrivers, setEditedMarketDrivers] = useState<Array<{ driver: string; impact: string }>>((profile?.marketDrivers || []).filter(Boolean));
  const [editedCompetitiveMatrix, setEditedCompetitiveMatrix] = useState<any[]>(profile?.competitiveMatrix || []);
  const [editedRiskRegister, setEditedRiskRegister] = useState<any[]>(profile?.riskRegister || []);
  const [editedRegulatoryEnvironment, setEditedRegulatoryEnvironment] = useState<any>(profile?.regulatoryEnvironment || { relevantLaws: [], oversightBodies: [], pendingLegislation: [], notes: "" });

  const [editedLeadership, setEditedLeadership] = useState<any[]>(profile?.leadership || []);
  const [editedBoardOfDirectors, setEditedBoardOfDirectors] = useState<any[]>(profile?.boardOfDirectors || []);
  const [editedKeyHiresDepartures, setEditedKeyHiresDepartures] = useState<any>(profile?.keyHiresDepartures || { notableHires: [], notableDepartures: [] });
  const [editedOrgSizeByFunction, setEditedOrgSizeByFunction] = useState<any[]>(profile?.orgSizeByFunction || []);

  const [editedGtmMotion, setEditedGtmMotion] = useState(profile?.gtmMotion || "");
  const [editedTargetCustomerSegments, setEditedTargetCustomerSegments] = useState<any[]>(profile?.targetCustomerSegments || []);
  const [editedDistributionChannels, setEditedDistributionChannels] = useState<string[]>((profile?.distributionChannels || []).filter(Boolean));
  const [editedSalesCycleSignal, setEditedSalesCycleSignal] = useState<any>(profile?.salesCycleSignal || { estimatedCycleLength: "", dealSizeRange: "" });
  const [editedKnownCustomers, setEditedKnownCustomers] = useState<any[]>(profile?.knownCustomers || []);
  const [editedPartnershipEcosystem, setEditedPartnershipEcosystem] = useState<any[]>(profile?.partnershipEcosystem || []);

  const [editedTimeline, setEditedTimeline] = useState<any[]>(profile?.timeline || []);
  const [editedNews, setEditedNews] = useState<any[]>(profile?.news || []);
  const [editedSources, setEditedSources] = useState<any[]>(profile?.sources || []);
  const [editedJobsUrl, setEditedJobsUrl] = useState<string>(typeof profile?.jobs === "string" ? profile.jobs : "");
  const [editedAdminEdits, setEditedAdminEdits] = useState<any[]>(profile?.adminEdits || []);

  const [cropTarget, setCropTarget] = useState<"logo" | null>(null);
  const [cropFileUrl, setCropFileUrl] = useState("");

  const toggleSectionEditor = (key: string, data: any) => {
    if (sectionEditOpen[key]) {
      setSectionEditOpen(prev => ({ ...prev, [key]: false }));
    } else {
      setSectionEditData(prev => ({ ...prev, [key]: JSON.stringify(data, null, 2) }));
      setSectionEditOpen(prev => ({ ...prev, [key]: true }));
    }
  };
  const applySectionEdit = (key: string, setter: (val: any) => void) => {
    try {
      const parsed = JSON.parse(sectionEditData[key] || "[]");
      setter(parsed);
      setSectionEditOpen(prev => ({ ...prev, [key]: false }));
    } catch {
      alert("Invalid JSON in " + key);
    }
  };

  const renderSectionEditor = (key: string, label: string, data: any, onApply?: (parsed: any) => void) => {
    if (!isEditing) return null;
    const isOpen = sectionEditOpen[key];
    return (
      <div className="mt-2">
        <button type="button" onClick={() => toggleSectionEditor(key, data)}
          className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border cursor-pointer ${isOpen ? "bg-amber-50 border-amber-200 text-amber-700" : "bg-gray-50 border-gray-200 text-gray-500 hover:text-gray-700"}`}>
          {isOpen ? "\u2013" : `Edit ${label}`}
        </button>
        {isOpen && (
          <div className="mt-2 bg-white border border-amber-200/50 rounded-sm overflow-hidden">
            <textarea value={sectionEditData[key] || ""} onChange={(e) => setSectionEditData(prev => ({ ...prev, [key]: e.target.value }))}
              className="w-full h-[150px] font-mono text-[10px] leading-relaxed p-3 border-0 focus:outline-none resize-vertical text-gray-700" spellCheck={false} />
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border-t border-amber-100">
              <span className="text-[9px] font-mono text-gray-400 mr-auto">Raw JSON</span>
              {onApply && (
                <button type="button" onClick={() => applySectionEdit(key, onApply)}
                  className="text-[9px] font-mono font-bold text-amber-700 hover:text-amber-900 cursor-pointer px-1">Apply</button>
              )}
              <button type="button" onClick={() => { try { JSON.parse(sectionEditData[key] || "null"); alert("Valid JSON"); } catch { alert("Invalid JSON"); } }}
                className="text-[9px] font-mono text-gray-500 hover:text-gray-700 cursor-pointer px-1">Validate</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const targetSections: Record<string, { label: string; getData: () => any; setter?: (v: any) => void }> = {
    products: { label: "Products", getData: () => profile.products, setter: setEditedProducts },
    fundingRounds: { label: "Funding Rounds", getData: () => profile.fundingRounds, setter: setEditedFundingRounds },
    investorCards: { label: "Investor Cards", getData: () => profile.investorCards, setter: setEditedInvestorCards },
    capTableSummary: { label: "Cap Table", getData: () => (profile as any).capTableSummary, setter: setEditedCapTableSummary },
    competitiveMatrix: { label: "Competitive Matrix", getData: () => profile.competitiveMatrix, setter: setEditedCompetitiveMatrix },
    riskRegister: { label: "Risk Register", getData: () => profile.riskRegister, setter: setEditedRiskRegister },
    latestSignal: { label: "Latest Signal", getData: () => profile.latestSignal, setter: setEditedLatestSignal },
    sources: { label: "Sources", getData: () => profile.sources, setter: setEditedSources },
    news: { label: "News", getData: () => profile.news, setter: setEditedNews },
    leadership: { label: "Leadership", getData: () => profile.leadership, setter: setEditedLeadership },
    boardOfDirectors: { label: "Board of Directors", getData: () => profile.boardOfDirectors, setter: setEditedBoardOfDirectors },
    integrationEcosystem: { label: "Integrations", getData: () => (profile as any).integrationEcosystem, setter: setEditedIntegrationEcosystem },
    knownCustomers: { label: "Known Customers", getData: () => profile.knownCustomers, setter: setEditedKnownCustomers },
    partnershipEcosystem: { label: "Partnerships", getData: () => profile.partnershipEcosystem, setter: setEditedPartnershipEcosystem },
    timeline: { label: "Timeline", getData: () => profile.timeline, setter: setEditedTimeline },
    proprietaryTech: { label: "Proprietary Tech", getData: () => (profile as any).proprietaryTech, setter: setEditedProprietaryTech },
    techStack: { label: "Tech Stack", getData: () => profile.techStack, setter: setEditedTechStack },
    valuationHistory: { label: "Valuation History", getData: () => profile.valuationHistory, setter: setEditedValuationHistory },
    targetCustomerSegments: { label: "Target Customers", getData: () => profile.targetCustomerSegments, setter: setEditedTargetCustomerSegments },
    distributionChannels: { label: "Distribution Channels", getData: () => profile.distributionChannels, setter: setEditedDistributionChannels },
    keyFinancialMetrics: { label: "Financial Metrics", getData: () => profile.keyFinancialMetrics, setter: setEditedKeyFinancialMetrics },
    revenueStatus: { label: "Revenue Status", getData: () => profile.revenueStatus, setter: setEditedRevenueStatus },
  } as any;
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("");

  const resetEditedState = React.useCallback(() => {
    setEditedName(startup.name || "");
    setEditedTagline(startup.tagline || "");
    setEditedIndustry(startup.industry || "");
    setEditedLocation(startup.location || "");
    setEditedFoundedYear(startup.foundedYear || "");
    setEditedWebsiteUrl(startup.websiteUrl || "");
    setEditedFounders((startup.founders || []).join(", "));

    setEditedHeaderLogo(profile?.header?.logo || "");
    setEditedHeaderName(profile?.header?.name || "");
    setEditedHeaderTagline(profile?.header?.tagline || "");
    setEditedHeaderFoundedYear(profile?.header?.foundedYear || "");
    setEditedHeaderHq(profile?.header?.hq || "");
    setEditedHeaderEmployeeCount(profile?.header?.employeeCount || "");
    setEditedHeaderWebsite(profile?.header?.website || "");
    setEditedHeaderStage(profile?.header?.stage || "");

    setEditedTheTake(profile?.theTake || "");
    setEditedAbout(profile?.about || "");
    setEditedQuickStats(profile?.quickStats || []);
    setEditedLatestSignal(profile?.latestSignal || []);

    setEditedFundingRounds(profile?.fundingRounds || []);
    setEditedValuationHistory(profile?.valuationHistory || []);
    setEditedKeyFinancialMetrics(profile?.keyFinancialMetrics || { grossMargin: "", ltvCac: "", paybackPeriod: "", arr: "" });
    setEditedRevenueStatus(profile?.revenueStatus || { text: "", sourced: false, source: "" });
    setEditedCapTableSummary(profile?.capTableSummary || []);

    setEditedInvestorCards(profile?.investorCards || []);
    setEditedRoundByRound(profile?.roundByRound || []);
    setEditedNotableAngels(profile?.notableAngels || []);

    setEditedProducts(profile?.products || []);
    setEditedPricingModel(profile?.pricingModel || "");
    setEditedIntegrationEcosystem((profile?.integrationEcosystem || []).filter(Boolean));

    setEditedTechStack(profile?.techStack || []);
    setEditedProprietaryTech(profile?.proprietaryTech || []);
    setEditedCoreIP(profile?.coreIP || { patents: [], proprietarySystems: [], keyClaims: [] });
    setEditedDifferentiationFlags(profile?.differentiationFlags || { technicallyNovel: [], commerciallyPositioned: [] });

    setEditedMarketDrivers((profile?.marketDrivers || []).filter(Boolean));
    setEditedCompetitiveMatrix(profile?.competitiveMatrix || []);
    setEditedRiskRegister(profile?.riskRegister || []);
    setEditedRegulatoryEnvironment(profile?.regulatoryEnvironment || { relevantLaws: [], oversightBodies: [], pendingLegislation: [], notes: "" });

    setEditedLeadership(profile?.leadership || []);
    setEditedBoardOfDirectors(profile?.boardOfDirectors || []);
    setEditedKeyHiresDepartures(profile?.keyHiresDepartures || { notableHires: [], notableDepartures: [] });
    setEditedOrgSizeByFunction(profile?.orgSizeByFunction || []);

    setEditedGtmMotion(profile?.gtmMotion || "");
    setEditedTargetCustomerSegments(profile?.targetCustomerSegments || []);
    setEditedDistributionChannels((profile?.distributionChannels || []).filter(Boolean));
    setEditedSalesCycleSignal(profile?.salesCycleSignal || { estimatedCycleLength: "", dealSizeRange: "" });
    setEditedKnownCustomers(profile?.knownCustomers || []);
    setEditedPartnershipEcosystem(profile?.partnershipEcosystem || []);

    setEditedTimeline(profile?.timeline || []);
    setEditedNews(profile?.news || []);
    setEditedSources(profile?.sources || []);
    setEditedJobsUrl(typeof profile?.jobs === "string" ? profile.jobs : "");
    setEditedAdminEdits(profile?.adminEdits || []);
  }, [startup, profile]);

  React.useEffect(() => {
    resetEditedState();
    setIsEditing(false);
  }, [startup.id]);

  const handleAdminSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    let updatedStartup: any;

    if (showRawEditor && rawJson.trim()) {
      try {
        updatedStartup = JSON.parse(rawJson);
      } catch {
        alert("Invalid JSON. Fix the errors before saving.");
        return;
      }
      updatedStartup.lastUpdated = new Date().toISOString();
    } else {
      if (!editedName.trim() || !editedIndustry.trim()) {
        alert("Name and Industry are required fields.");
        return;
      }

      updatedStartup = {
        ...startup,
        name: editedName.trim(),
        tagline: editedTagline.trim(),
        industry: editedIndustry.trim(),
        location: editedLocation.trim(),
        foundedYear: editedFoundedYear.trim(),
        websiteUrl: editedWebsiteUrl.trim(),
        founders: editedFounders.split(",").map((f: string) => f.trim()).filter(Boolean),
        lastUpdated: new Date().toISOString(),
        profile: {
          ...startup.profile,
          header: {
            logo: editedHeaderLogo,
            name: editedHeaderName,
            tagline: editedHeaderTagline,
            foundedYear: editedHeaderFoundedYear,
            hq: editedHeaderHq,
            employeeCount: editedHeaderEmployeeCount,
            website: editedHeaderWebsite,
            stage: editedHeaderStage,
          },
          theTake: editedTheTake.trim(),
          about: editedAbout.trim(),
          quickStats: editedQuickStats,
          latestSignal: editedLatestSignal,
          fundingRounds: editedFundingRounds,
          valuationHistory: editedValuationHistory,
          keyFinancialMetrics: editedKeyFinancialMetrics,
          revenueStatus: editedRevenueStatus,
          capTableSummary: editedCapTableSummary,
          investorCards: editedInvestorCards,
          roundByRound: editedRoundByRound,
          notableAngels: editedNotableAngels,
          products: editedProducts,
          pricingModel: editedPricingModel.trim(),
          integrationEcosystem: editedIntegrationEcosystem,
          techStack: editedTechStack,
          proprietaryTech: editedProprietaryTech,
          coreIP: editedCoreIP,
          differentiationFlags: editedDifferentiationFlags,

          marketDrivers: editedMarketDrivers,
          competitiveMatrix: editedCompetitiveMatrix,
          riskRegister: editedRiskRegister,
          regulatoryEnvironment: editedRegulatoryEnvironment,
          leadership: editedLeadership,
          boardOfDirectors: editedBoardOfDirectors,
          keyHiresDepartures: editedKeyHiresDepartures,
          orgSizeByFunction: editedOrgSizeByFunction,
          gtmMotion: editedGtmMotion.trim(),
          targetCustomerSegments: editedTargetCustomerSegments,
          distributionChannels: editedDistributionChannels,
          salesCycleSignal: editedSalesCycleSignal,
          knownCustomers: editedKnownCustomers,
          partnershipEcosystem: editedPartnershipEcosystem,
          timeline: editedTimeline,
          news: editedNews,
          sources: editedSources,
          jobs: editedJobsUrl,
          adminEdits: editedAdminEdits,
        }
      };
    }

    try {
      setIsSaving(true);
      await setDoc(doc(db, "startups", startup.id), updatedStartup);
      onUpdate(updatedStartup);
      setIsEditing(false);
    } catch (err: any) {
      alert("Error saving edits: " + (err.message || String(err)));
    } finally {
      setIsSaving(false);
    }
  };

  const handleEnhance = async () => {
    if (enhanceLoading || pendingRefresh) return;
    setEnhanceLoading(true);
    try {
      const res = await adminFetch(`/api/startups/${startup.id}/enhance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({ error: "Enhance failed" }))).error);
      const data = await res.json();
      if (data.updated) {
        onUpdate(data.startup);
        setPendingRefresh(true);
        setTimeout(() => window.location.reload(), 1200);
      }
    } catch (err: any) {
      alert("Enhance failed: " + (err.message || String(err)));
    } finally {
      setEnhanceLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (updateLoading || pendingRefresh) return;
    setUpdateLoading(true);
    try {
      const res = await adminFetch(`/api/startups/${startup.id}/update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({ error: "Update failed" }))).error);
      const data = await res.json();
      if (data.updated) {
        onUpdate(data.startup);
        setPendingRefresh(true);
        setTimeout(() => window.location.reload(), 1200);
      }
      alert(data.summary || "Update complete.");
    } catch (err: any) {
      alert("Update failed: " + (err.message || String(err)));
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleScan = async (section?: string, noteKey?: string) => {
    if (scanLoading || pendingRefresh) return;
    setScanLoading(true);
    setScanningSection(noteKey || section || null);
    try {
      const note = noteKey ? (sectionScanNotes[noteKey] || "") : (section ? (sectionScanNotes[section] || "") : scanNote);
      const res = await adminFetch(`/api/startups/${startup.id}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: section || null, note }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({ error: "Scan failed" }))).error);
      const data = await res.json();
      if (data.updated) {
        onUpdate(data.startup);
        setPendingRefresh(true);
        setTimeout(() => window.location.reload(), 1200);
      }
      alert(data.summary || "Scan complete.");
    } catch (err: any) {
      alert("Scan failed: " + (err.message || String(err)));
    } finally {
      setScanLoading(false);
      setScanningSection(null);
    }
  };

  const handleChatSubmit = async () => {
    if (!chatInput.trim() || chatLoading || pendingRefresh) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setChatLoading(true);
    try {
      const res = await fetch(`/api/startups/${startup.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg }),
      });
      if (!res.ok) {
        const bodyText = await res.text();
        let errMsg = "Request failed";
        try { const parsed = JSON.parse(bodyText); errMsg = parsed.error || errMsg; } catch { errMsg = bodyText || errMsg; }
        throw new Error(errMsg);
      }
      const data = await res.json();
      setChatMessages(prev => [...prev, { role: "assistant", content: data.response }]);
      if (data.updated) {
        setPendingRefresh(true);
        setTimeout(() => window.location.reload(), 1200);
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, { role: "assistant", content: "Error: " + (err.message || "Request failed") }]);
    } finally {
      setChatLoading(false);
    }
  };

  const firstLetter = startup.name ? startup.name.charAt(0).toUpperCase() : "S";

  // Treat placeholders as "no valuation" so we never print a card reading "Not disclosed".
  const isPlaceholderValue = (v?: string) =>
    !v || /^(unknown|undisclosed|not disclosed|n\/?a|none|tbd|-+)$/i.test(String(v).trim());

  function deriveValuation(): string {
    const vh = profile?.valuationHistory;
    if (vh && vh.length > 0) {
      const last = vh[vh.length - 1];
      if (!isPlaceholderValue(last.valuation)) return last.valuation;
    }
    const fr = profile?.fundingRounds;
    if (fr && fr.length > 0) {
      const latest = fr[fr.length - 1];
      if (!isPlaceholderValue(latest.valuationAtRound)) return latest.valuationAtRound;
    }
    return "";
  }

  function ensureValuationCard(cards: { label: string; value: string; verified: boolean; context: string }[]) {
    const hasValuation = cards.some(c => c.label.toUpperCase() === "VALUATION");
    // Only ever add a valuation card — never overwrite a real stat to make room for one.
    if (hasValuation || cards.length >= 6) return cards;
    const valuation = deriveValuation();
    if (!valuation) return cards;
    return [...cards, { label: "VALUATION", value: valuation, context: "", verified: false }];
  }

  const statsList = (profile?.quickStats && profile.quickStats.length > 0)
    ? ensureValuationCard(profile.quickStats.slice(0, 6).map(s => ({ ...s, context: "", verified: !!s.verified })))
    : [
        { label: "STAGE", value: headerData.stage || "Unknown", context: "", verified: false },
        { label: "EMPLOYEES", value: headerData.employeeCount || "Unknown", context: "", verified: false },
        { label: "FOUNDED", value: headerData.foundedYear || startup.foundedYear || "Unknown", context: "", verified: false },
        { label: "HQ", value: headerData.hq || startup.location || "Unknown", context: "", verified: false },
        { label: "WEBSITE", value: headerData.website || startup.websiteUrl || "Unknown", context: "", verified: false },
        { label: "VALUATION", value: deriveValuation() || "Unknown", context: "", verified: false },
      ];

  const signalList = (profile?.latestSignal && profile.latestSignal.length > 0) ? profile.latestSignal : null;

  const newsList = (profile?.news && profile.news.length > 0) ? profile.news : null;

  const fundingList = (profile?.fundingRounds && profile.fundingRounds.length > 0) ? profile.fundingRounds : null;

  const leadershipList = (profile?.leadership && profile.leadership.length > 0) ? profile.leadership : null;

  const productsList = (profile?.products && profile.products.length > 0) ? profile.products : null;

  const techStackList = (profile?.techStack && profile.techStack.length > 0) ? profile.techStack : null;

  const riskList = (profile?.riskRegister && profile.riskRegister.length > 0) ? profile.riskRegister : null;

  const competitorList = (profile?.competitiveMatrix && profile.competitiveMatrix.length > 0) ? profile.competitiveMatrix : null;

  const sourcesList = (profile?.sources && profile.sources.length > 0) ? profile.sources : null;

  // A profile part is only worth rendering when it actually carries content —
  // the sanitizer's placeholder defaults ("Unknown", "Not disclosed", "—",
  // "No … available", empty arrays/objects) write nothing meaningful to the
  // page. These flags drive whole-tab and per-section visibility.
  const hasContent = (value: unknown): boolean => !isEmptyOrPlaceholder(value);

  // Drop the tiles that hold no value; the whole grid disappears when nothing
  // survives. Editing keeps a full blank grid so entries can still be added.
  const visibleStats = statsList.filter((stat) => hasContent(stat.value));

  const takeText = [profile?.theTake, profile?.about, startup.elevatorPitch, startup.tagline]
    .find((value) => hasContent(value)) || "";

  const timelineHasContent = hasContent(profile?.timeline);
  const newsHasContent = !!newsList;
  const marketGtmHasContent =
    hasContent(profile?.gtmMotion) ||
    hasContent(profile?.targetCustomerSegments) ||
    hasContent(profile?.distributionChannels) ||
    hasContent(profile?.salesCycleSignal) ||
    hasContent(profile?.knownCustomers);

  const financialMetrics = [
    { label: "GROSS MARGIN", key: "grossMargin", sourceKey: "gross margin" },
    { label: "LTV/CAC", key: "ltvCac", sourceKey: "ltv/cac" },
    { label: "PAYBACK", key: "paybackPeriod", sourceKey: "payback" },
    { label: "ARR", key: "arr", sourceKey: "arr" },
  ].filter((metric) => isEditing || hasContent((profile?.keyFinancialMetrics as any)?.[metric.key]));

  // Each tab lists the profile keys it owns (used by the admin scanner) plus a
  // flag for whether anything it renders will actually show up. A tab whose
  // flag is false is dropped entirely.
  const profileTabs = [
    { key: "overview", label: "Overview", profileKeys: ["theTake", "about", "quickStats", "latestSignal"], hasContent: !!takeText || !!signalList },
    { key: "financials", label: "Financials", profileKeys: ["fundingRounds", "valuationHistory", "keyFinancialMetrics", "revenueStatus", "capTableSummary"], hasContent: hasContent(profile?.fundingRounds) || hasContent(profile?.valuationHistory) || hasContent(profile?.keyFinancialMetrics) || hasContent(profile?.revenueStatus?.text) },
    { key: "investors", label: "Investors", profileKeys: ["investorCards", "roundByRound", "notableAngels"], hasContent: hasContent(profile?.investorCards) || hasContent(profile?.roundByRound) || hasContent(profile?.notableAngels) },
    { key: "products-tech", label: "Products & Tech", profileKeys: ["products", "pricingModel", "integrationEcosystem", "techStack", "proprietaryTech", "coreIP", "differentiationFlags"], hasContent: hasContent(profile?.differentiationFlags) || hasContent(profile?.products) || hasContent(profile?.platforms) || hasContent(profile?.techStack) || hasContent(profile?.coreIP) || hasContent(profile?.pricingModel) || hasContent(profile?.integrationEcosystem) },
    { key: "market", label: "Market & Risks", profileKeys: ["marketDrivers", "competitiveMatrix", "riskRegister", "regulatoryEnvironment", "gtmMotion", "targetCustomerSegments", "distributionChannels", "salesCycleSignal", "knownCustomers", "partnershipEcosystem"], hasContent: hasContent(profile?.marketDrivers) || hasContent(profile?.competitiveMatrix) || hasContent(profile?.riskRegister) || marketGtmHasContent },
    { key: "team", label: "Team", profileKeys: ["leadership", "boardOfDirectors", "keyHiresDepartures", "orgSizeByFunction"], hasContent: hasContent(profile?.leadership) || hasContent(profile?.boardOfDirectors) || hasContent(profile?.orgSizeByFunction) },
    { key: "timeline-news", label: "Timeline & News", profileKeys: ["timeline", "news"], hasContent: timelineHasContent || newsHasContent },
    { key: "sources", label: "Sources", profileKeys: ["sources"], hasContent: hasContent(profile?.sources) },
  ];
  // Empty tabs stay hidden for readers; editors see them all so they can fill a
  // section in without dropping to the raw JSON view.
  const visibleTabs = isEditing ? profileTabs : profileTabs.filter((tab) => tab.hasContent);
  // Keep the reader on a tab that is actually rendered; fall back to the first.
  const shownTab = visibleTabs.some((tab) => tab.key === activeTab) ? activeTab : (visibleTabs[0]?.key ?? activeTab);

  const executeDelete = async () => {
    setConfirmDelete(false);
    onDelete(startup.id);
    adminFetch(`/api/startups/${startup.id}`, { method: "DELETE" }).catch(() => {});
    deleteDoc(doc(db, "startups", startup.id)).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6 md:py-12 bg-white text-[#1a1a1a] border-2 border-[#e0e0d8] rounded-sm mt-6 mb-12 shadow-[4px_4px_0_#000]" id="startup-article-view">

      <div className="mb-8 flex items-center justify-between border-b border-gray-200/50 pb-4">
        <div>
          <button
            onClick={onBack}
            className="flex items-center text-xs font-mono font-semibold tracking-wider text-gray-500 hover:text-black hover:shadow-[1px_1px_0_#000] transition-all focus:outline-none cursor-pointer"
            id="back-dir-btn"
          >
            {"←"} BACK TO WIKI INDEX
          </button>
          {/* Breadcrumb navigation with outgoing links */}
          <div className="mt-1.5 flex items-center gap-1 text-[10px] font-mono text-gray-400">
            <a href="/" className="hover:text-black hover:underline">Home</a>
            <span className="text-gray-300">›</span>
            {(() => {
              const catSlug = getCategorySlug(startup.industry);
              if (catSlug) {
                return (
                  <>
                    <span className="text-gray-300">›</span>
                    <a href={`/category/${catSlug}`} className="hover:text-black hover:underline">{startup.industry}</a>
                  </>
                );
              }
              return null;
            })()}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest">
            LEDGER ENTRY: {new Date(startup.lastUpdated).toLocaleDateString()}
          </span>

          {isLoggedIn && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={downloadCsv}
                className="rounded-sm border-2 border-[#e0e0d8] bg-white px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 transition-all hover:border-black hover:text-black hover:shadow-[2px_2px_0_#000]"
                title="Download this profile as CSV"
              >
                CSV
              </button>
              <button
                onClick={downloadPdf}
                className="rounded-sm border-2 border-[#e0e0d8] bg-white px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 transition-all hover:border-black hover:text-black hover:shadow-[2px_2px_0_#000]"
                title="Print or save this profile as PDF"
              >
                PDF
              </button>
            </div>
          )}

          {isAuthorisedEditor && (
            <button
              onClick={() => {
                if (!isEditing) {
                  setRawJson(JSON.stringify(startup, null, 2));
                  resetEditedState();
                }
                setIsEditing(!isEditing);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm border-2 text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer ${
                isEditing
                  ? "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                  : "bg-black border-black text-white hover:bg-neutral-800 hover:shadow-[2px_2px_0_#000]"
              }`}
              id="admin-toggle-edit-btn"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              {isEditing ? "STOP EDITING" : "EDIT PROFILE"}
            </button>
          )}

          {isAuthorisedEditor && (
            <button
              onClick={handleUpdate}
              disabled={updateLoading || pendingRefresh}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border-2 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:shadow-[2px_2px_0_#000] text-[10px] font-mono font-bold tracking-wider uppercase transition-all cursor-pointer disabled:bg-gray-100 disabled:border-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
              id="admin-update-btn"
              title="Check and update stale profile fields"
            >
              {updateLoading ? "⟳" : "↻"} {updateLoading ? "UPDATING..." : "UPDATE"}
            </button>
          )}

          {isAuthorisedEditor && (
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

      {isEditing && (
        <div className="sticky top-0 z-50 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 bg-white border-b border-[#e0e0d8] shadow-sm flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-amber-700 flex items-center gap-1.5">
              <Zap className="h-3 w-3 text-amber-500" />
              Editing
            </span>
            <button type="button" onClick={() => { setShowRawEditor(!showRawEditor); if (!showRawEditor) setRawJson(JSON.stringify(startup, null, 2)); }}
              className={`px-2 py-1 rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer border ${showRawEditor ? "bg-amber-50 border-amber-200 text-amber-700" : "bg-gray-50 border-gray-200 text-gray-600 hover:text-gray-900"}`}>
              {showRawEditor ? "Form View" : "Raw JSON"}
            </button>
            <select value={selectedSectionKey} onChange={(e) => {
              const k = e.target.value;
              setSelectedSectionKey(k);
              if (k && targetSections[k]) {
                setSectionEditData(prev => ({ ...prev, sectionEditor: JSON.stringify(targetSections[k].getData(), null, 2) }));
                setSectionEditOpen(prev => ({ ...prev, sectionEditor: true }));
              } else {
                setSectionEditOpen(prev => ({ ...prev, sectionEditor: false }));
              }
            }}
              className="px-2 py-1 rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider border bg-gray-50 border-gray-200 text-gray-600 cursor-pointer focus:outline-none">
              <option value="">Edit Section...</option>
              {Object.entries(targetSections).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            {sectionEditOpen.sectionEditor && selectedSectionKey && targetSections[selectedSectionKey] && (
              <div className="fixed inset-0 z-[100] flex items-start justify-center pt-20">
                <div className="absolute inset-0 bg-black/20" onClick={() => setSectionEditOpen(prev => ({ ...prev, sectionEditor: false }))} />
                <div className="relative bg-white border border-gray-200 rounded-sm shadow-xl w-full max-w-2xl mx-4 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50 border-b border-gray-100">
                    <span className="text-[9px] font-mono font-bold text-gray-700 uppercase tracking-wider">{targetSections[selectedSectionKey].label}</span>
                    <button type="button" onClick={() => setSectionEditOpen(prev => ({ ...prev, sectionEditor: false }))}
                      className="text-[9px] font-mono text-gray-400 hover:text-gray-600 cursor-pointer">Close</button>
                  </div>
                  <textarea value={sectionEditData.sectionEditor || ""} onChange={(e) => setSectionEditData(prev => ({ ...prev, sectionEditor: e.target.value }))}
                    className="w-full h-[300px] font-mono text-[11px] leading-relaxed p-4 border-0 focus:outline-none resize-none text-gray-800" spellCheck={false} />
                  <div className="flex justify-end gap-1.5 px-3 py-1.5 bg-gray-50 border-t border-gray-100">
                    <button type="button" onClick={() => { try { JSON.parse(sectionEditData.sectionEditor || "null"); alert("Valid JSON"); } catch { alert("Invalid JSON"); } }}
                      className="text-[9px] font-mono text-gray-500 hover:text-gray-700 cursor-pointer px-1">Validate</button>
                    {targetSections[selectedSectionKey].setter && (
                      <button type="button" onClick={() => {
                        try {
                          const parsed = JSON.parse(sectionEditData.sectionEditor || "null");
                          targetSections[selectedSectionKey].setter!(parsed);
                          setSectionEditOpen(prev => ({ ...prev, sectionEditor: false }));
                          alert("Applied to " + targetSections[selectedSectionKey].label);
                        } catch { alert("Invalid JSON"); }
                      }}
                        className="px-3 py-1 bg-black text-white rounded-sm text-[9px] font-mono font-bold uppercase tracking-wider cursor-pointer">Apply</button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setIsEditing(false); setShowRawEditor(false); }} className="px-3 py-1.5 border border-[#e0e0d8] text-gray-600 hover:text-black rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer">Cancel</button>
            <button type="button" onClick={handleAdminSave} disabled={isSaving} className="px-3 py-1.5 bg-black text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer disabled:bg-gray-400">
              {isSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      )}
      {isEditing && showRawEditor && (
        <div className="mb-6">
          <div className="bg-white border border-amber-200/50 rounded-sm overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 bg-amber-50 border-b border-amber-100">
              <span className="text-[9px] font-mono font-bold text-amber-700 uppercase tracking-wider">Raw Profile JSON — edit any field directly</span>
              {rawJsonError && <span className="text-[9px] font-mono text-red-500">Invalid JSON</span>}
            </div>
            <textarea value={rawJson} onChange={(e) => { setRawJson(e.target.value); try { JSON.parse(e.target.value); setRawJsonError(""); } catch { setRawJsonError("invalid"); } }}
              className="w-full h-[500px] font-mono text-[11px] leading-relaxed p-4 border-0 focus:outline-none resize-none text-gray-800" spellCheck={false} />
          </div>
        </div>
      )}
        <section className="mb-8 text-left" id="section-hero-header">
        <div className="flex items-start gap-4 flex-row">
          <div className="flex-1">
            {isEditing ? (
              <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="text-[28px] font-semibold tracking-[-0.02em] leading-[1.15] text-gray-900 bg-transparent border-b border-dashed border-gray-300 focus:border-black focus:outline-none font-sans w-full" />
            ) : (
              <h1 className="text-[28px] font-semibold tracking-[-0.02em] leading-[1.15] text-gray-900">{startup.name}</h1>
            )}
            {isEditing ? (
              <input type="text" value={editedTagline} onChange={(e) => setEditedTagline(e.target.value)} placeholder="Tagline" className="text-sm leading-[1.4] text-gray-500 mt-1 bg-transparent border-b border-dashed border-gray-300 focus:border-black focus:outline-none w-full font-sans" />
            ) : (
              <p className="text-sm leading-[1.4] text-gray-500 mt-1">{startup.tagline || headerData.tagline || ("Revolutionizing operations within " + startup.industry + ".")}</p>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 items-center">
          {isEditing ? (
            <input type="text" value={editedIndustry} onChange={(e) => setEditedIndustry(e.target.value)} className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-32" />
          ) : (
            <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">{startup.industry}</span>
          )}
          {isEditing ? (
            <input type="text" value={editedHeaderStage} onChange={(e) => setEditedHeaderStage(e.target.value)} placeholder="Stage" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-24" />
          ) : (
            <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">{headerData.stage || "Series A"}</span>
          )}
          {isEditing ? (
            <input type="text" value={editedLocation} onChange={(e) => setEditedLocation(e.target.value)} placeholder="HQ" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-[#111111] w-28" />
          ) : (
            <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-[#111111]">{headerData.hq || startup.location || "Remote"}</span>
          )}
          {isEditing ? (
            <input type="text" value={editedFoundedYear} onChange={(e) => setEditedFoundedYear(e.target.value)} placeholder="Year" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-20" />
          ) : (
            <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650">Est. {headerData.foundedYear || startup.foundedYear || "2024"}</span>
          )}
          {isEditing && (
            <input type="text" value={editedHeaderEmployeeCount} onChange={(e) => setEditedHeaderEmployeeCount(e.target.value)} placeholder="# Employees" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-24" />
          )}
          {isEditing && (
            <input type="text" value={editedWebsiteUrl} onChange={(e) => setEditedWebsiteUrl(e.target.value)} placeholder="Website URL" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-40" />
          )}
          {isEditing && (
            <input type="text" value={editedFounders} onChange={(e) => setEditedFounders(e.target.value)} placeholder="Founders (comma-separated)" className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] text-gray-650 w-48" />
          )}
          {!isEditing && (
            <span className="text-[8px] uppercase tracking-wider text-gray-400 ml-1 font-mono">{"\u2022"} VERIFIED DIRECTORY ENTRY</span>
          )}
        </div>
        {!isEditing && (
          <div className="mt-4 flex items-center gap-2">
            <span className="text-[9px] font-mono text-gray-400 uppercase tracking-wider">Share</span>
            <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(startup.name + " — " + (startup.tagline || "") + " on StartupWiki")}&url=${encodeURIComponent(window.location.href)}`}
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#e0e0d8] text-[10px] font-mono font-bold text-gray-500 hover:text-black hover:border-black transition-all cursor-pointer">
              <span className="text-[11px]">𝕏</span> Post
            </a>
            <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`}
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#e0e0d8] text-[10px] font-mono font-bold text-gray-500 hover:text-black hover:border-black transition-all cursor-pointer">
              <span className="text-[11px]">in</span> Share
            </a>
          </div>
        )}
      </section>

      {(isEditing || visibleStats.length > 0) && <section className="mb-6" id="section-quick-stats">
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-6 gap-2">
          {(isEditing ? (editedQuickStats.length >= 6 ? editedQuickStats.slice(0, 6) : [...editedQuickStats, ...Array(6 - editedQuickStats.length).fill({ label: "", value: "", verified: false })] ) : visibleStats).map((stat, idx) => (
            <div
              key={idx}
              className="bg-white border-2 border-gray-200/40 rounded-sm p-2 flex flex-col justify-between hover:shadow-[2px_2px_0_#000] transition-shadow group"
            >
              {isEditing ? (
                <>
                  <input type="text" value={stat.label} onChange={(e) => {
                    const next = [...editedQuickStats];
                    if (!next[idx]) next[idx] = { label: "", value: "", verified: false };
                    next[idx] = { ...next[idx], label: e.target.value };
                    setEditedQuickStats(next);
                  }}
                    className="text-[9px] font-mono font-bold uppercase tracking-[0.05em] w-full px-1 py-0.5 rounded-sm border border-gray-200 bg-white"
                    placeholder="Label" />
                  <div className="mt-1">
                    <input type="text" value={stat.value} onChange={(e) => {
                      const next = [...editedQuickStats];
                      if (!next[idx]) next[idx] = { label: "", value: "", verified: false };
                      next[idx] = { ...next[idx], value: e.target.value };
                      setEditedQuickStats(next);
                    }}
                      className="text-[12px] font-bold w-full px-1 py-0.5 rounded-sm border border-gray-200 bg-white"
                      placeholder="Value" />
                    <div className="flex items-center gap-1 mt-1">                        <label className="flex items-center gap-1 text-[9px] font-mono text-gray-400 cursor-pointer">
                        <input type="checkbox" checked={(stat as any).verified} onChange={(e) => {
                          const next = [...editedQuickStats];
                          if (!next[idx]) next[idx] = { label: "", value: "", verified: false };
                          next[idx] = { ...next[idx], verified: e.target.checked };
                          setEditedQuickStats(next);
                        }} className="w-3 h-3" />
                        Verified
                      </label>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-[9px] font-mono font-bold uppercase tracking-[0.05em] text-gray-400 block truncate">
                    {stat.label}
                  </span>
                  <div>
                    <span className="text-[13px] font-bold tracking-tight text-[#1a1a1a] block mt-0.5">
                      {stat.value}
                    </span>
                    {(stat as any).context && (
                      <span className="text-[9px] font-sans text-gray-500 block mt-0.5 truncate leading-none">
                        {(stat as any).context}
                      </span>
                    )}
                    <div className="flex items-center gap-1 mt-1">
                      {renderSourceBadge(stat.value + " " + ((stat as any).context || ""), (stat as any).verified)}
                      {renderSourceIndicator(stat.label + " " + stat.value)}
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>}

      <div className="border-b border-[#e0e0d8] pb-1 mt-6 mb-8 flex flex-wrap gap-x-6 gap-y-2 text-xs font-mono" id="tabs-navigation">
        {visibleTabs.map((tab) => (
          <div key={tab.key} className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab(tab.key as any)}
              className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
                shownTab === tab.key
                  ? "border-black text-black shadow-[0_2px_0_#000]"
                  : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
              }`}
            >
              {tab.label}
            </button>
            {isAuthorisedEditor && (
              <div className="relative flex items-center gap-0.5">
                <button type="button" onClick={() => handleScan((tab as any).profileKeys?.join(",") || tab.key, tab.key)} disabled={scanLoading || pendingRefresh}
                  className={`pb-1 text-[8px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    scanLoading && scanningSection === tab.key
                      ? "text-indigo-500 animate-pulse"
                      : "text-indigo-300 hover:text-indigo-600"
                  } disabled:opacity-30`}
                  title={`Scan ${tab.label} section for issues`}>
                  {scanLoading && scanningSection === tab.key ? "⟳" : "🔍"}
                </button>
                <button type="button" onClick={() => setSectionNoteOpen(sectionNoteOpen === tab.key ? null : tab.key)}
                  className={`pb-1 text-[8px] font-mono transition-colors cursor-pointer ${
                    sectionNoteOpen === tab.key || (sectionScanNotes[tab.key] && sectionScanNotes[tab.key].length > 0)
                      ? "text-amber-500" : "text-gray-300 hover:text-amber-400"
                  }`}
                  title="Add note for scanner">
                  ✎
                </button>
                {sectionNoteOpen === tab.key && (
                  <div className="absolute top-full left-0 mt-1 z-50 w-48 bg-white border border-gray-200 rounded-sm shadow-lg p-1.5">
                    <input type="text" value={sectionScanNotes[tab.key] || ""}
                      onChange={(e) => setSectionScanNotes(prev => ({ ...prev, [tab.key]: e.target.value }))}
                      placeholder="Note for scanner..."
                      className="w-full text-[9px] font-mono px-1.5 py-1 border border-gray-200 rounded-sm focus:border-black focus:outline-none"
                      onKeyDown={(e) => { if (e.key === "Enter") { setSectionNoteOpen(null); } }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={shownTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          className="min-h-[400px]"
        >
           {shownTab === "overview" && (
             <div className="space-y-8 text-left" id="tab-overview-content">
                {(isEditing || !!takeText) && (
                <section id="sub-the-take">
                  <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-blue-500" />
                    The Take
                  </h3>
                  {isEditing ? (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[9px] font-mono font-bold text-gray-500 uppercase tracking-wider block mb-1">The Take (summary verdict)</label>
                        <textarea value={editedTheTake} onChange={(e) => setEditedTheTake(e.target.value)} rows={3} className="w-full text-sm font-sans italic font-medium leading-[1.6] text-gray-800 bg-white border border-[#e0e0d8] rounded-sm px-3 py-2 focus:border-black focus:outline-none" />
                      </div>
                      <div>
                        <label className="text-[9px] font-mono font-bold text-gray-500 uppercase tracking-wider block mb-1">About (full description)</label>
                        <textarea value={editedAbout} onChange={(e) => setEditedAbout(e.target.value)} rows={6} className="w-full text-sm leading-[1.65] text-gray-700 bg-white border border-[#e0e0d8] rounded-sm px-3 py-2 focus:border-black focus:outline-none font-sans" />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="border-l-[3px] border-[#378ADD] pl-6 my-4">
                        <p className="text-sm font-sans italic font-medium leading-[1.6] text-gray-800">
                          {takeText.replace(/^(.+?[.!?])\s.*$/s, '$1')}
                        </p>
                      </div>
                      {profile?.about && (
                        <div className="space-y-4">
                          {profile.about.split("\n\n").filter(Boolean).map((para: string, i: number) => (
                            <p key={i} className="text-sm leading-[1.65] text-gray-700">
                              {para}
                            </p>
                          ))}
                         </div>
                       )}
                    </>
                  )}
                 </section>
                )}

               {signalList && signalList.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-latest-signal">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Newspaper className="h-3.5 w-3.5 text-[#1A62A9]" />
                      Latest Signal
                    </h3>
                    <div className="flex flex-col gap-2.5">
                      {signalList.map((article, i) => {
                        const targetUrl = article.url || "https://www.google.com/search?q=" + encodeURIComponent(article.headline + " " + startup.name);
                        return (
                          <div key={i} className="bg-white border border-gray-200/30 hover:border-gray-300 rounded-[10px] p-3.5 transition-all duration-150 shadow-2xs hover:shadow-xs group">
                            <a href={targetUrl} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-gray-950 leading-[1.4] hover:text-[#1A62A9] flex items-center justify-between gap-2">
                              <span className="group-hover:underline">{article.headline}</span>
                              <ArrowUpRight className="h-4 w-4 text-gray-450 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </a>
                            <p className="text-[12px] leading-relaxed text-gray-500 mt-1.5">{article.abstract}</p>
                            <div className="flex items-center gap-1.5 mt-2.5">
                              <span className="text-[11px] font-semibold text-gray-950">{article.publisher}</span>
                              <span className="text-gray-300 select-none text-[11px]">{"\u2022"}</span>
                              <span className="text-[11px] text-gray-400">{article.date}</span>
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
          {shownTab === "financials" && (
            <div className="space-y-8 text-left" id="tab-financials-content">
              {(isEditing || hasContent(profile?.fundingRounds)) && (
              <section id="sub-funding-rounds">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                  Funding Rounds
                </h3>
                {fundingList && fundingList.length > 0 ? (
                  <>
                    <div className="hidden sm:block">
                      <div className="grid grid-cols-[1.2fr_1fr_1fr_1.5fr] text-[11px] font-semibold uppercase tracking-[0.05em] text-gray-400 pb-2 border-b border-gray-200/60">
                        <span>Round</span>
                        <span>Amount</span>
                        <span>Date</span>
                        <span>Lead Investors</span>
                      </div>
                      <div className="divide-y divide-gray-150">
                        {fundingList.map((round, idx) => (
                          <div key={idx} className="grid grid-cols-[1.2fr_1fr_1fr_1.5fr] text-[13px] py-3 items-center group">
                            <span className="font-semibold text-gray-900">{round.roundType}</span>
                            <span className="text-gray-600 font-medium flex items-center gap-1.5">
                              {round.amount}
                              {round.sourceUrl ? (
                                <a href={round.sourceUrl} target="_blank" rel="noreferrer noopener" className="opacity-0 group-hover:opacity-100 transition-opacity" title="View source">
                                  <ArrowUpRight className="h-3 w-3 text-blue-500" />
                                </a>
                              ) : renderSourceIndicator(round.roundType + " " + round.amount)}
                            </span>
                            <span className="text-gray-500">{round.date}</span>
                            <span className="text-gray-500 truncate">{round.leadInvestors}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="block sm:hidden space-y-3">
                      {fundingList.map((round, idx) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 space-y-1.5 group">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-gray-900">{round.roundType}</span>
                            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                              {round.amount}
                              {round.sourceUrl ? (
                                <a href={round.sourceUrl} target="_blank" rel="noreferrer noopener" className="opacity-0 group-hover:opacity-100 transition-opacity" title="View source">
                                  <ArrowUpRight className="h-2.5 w-2.5 text-emerald-600" />
                                </a>
                              ) : null}
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px] text-gray-400">
                            <span>Date: {round.date}</span>
                            <span className="truncate max-w-[150px]">{round.leadInvestors}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-gray-400 italic">No funding round data available.</p>
                )}
              </section>
              )}

              {(isEditing || hasContent(profile?.keyFinancialMetrics)) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-financial-metrics">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                      Key Financial Metrics
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {financialMetrics.map((metric) => (
                        <div key={metric.key} className="bg-white border border-gray-200/50 rounded-lg p-3.5 group">
                          <span className="text-[10px] font-mono font-bold text-gray-450 block">{metric.label}</span>
                          {isEditing ? (
                            <input type="text" value={(editedKeyFinancialMetrics as any)?.[metric.key] || ""} onChange={(e) => setEditedKeyFinancialMetrics((prev: any) => ({ ...prev, [metric.key]: e.target.value }))} className="text-[20px] font-semibold text-gray-950 block mt-1 w-full bg-transparent border-b border-dashed border-gray-300 focus:border-black focus:outline-none font-sans" />
                          ) : (
                            <span className="text-[20px] font-semibold text-gray-950 block mt-1">{(profile.keyFinancialMetrics as any)?.[metric.key]}</span>
                          )}
                          {!isEditing && renderSourceIndicator(metric.sourceKey)}
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}



              {(isEditing || hasContent(profile?.revenueStatus?.text)) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-revenue-status">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                      Revenue Status
                    </h3>
                    <div className="bg-[#F3F9ED] border border-emerald-500/15 rounded-lg p-4 group">
                      {isEditing ? (
                        <div>
                          <textarea value={editedRevenueStatus?.text || ""} onChange={(e) => setEditedRevenueStatus({ ...editedRevenueStatus, text: e.target.value })} rows={3} className="w-full text-sm text-[#27500A] bg-white border border-[#e0e0d8] rounded-sm px-3 py-2 focus:border-black focus:outline-none font-sans mb-2" />
                          <input type="text" value={editedRevenueStatus?.source || ""} onChange={(e) => setEditedRevenueStatus({ ...editedRevenueStatus, source: e.target.value })} placeholder="Source URL" className="w-full text-[10px] text-emerald-700 font-mono bg-white border border-[#e0e0d8] rounded-sm px-2 py-1.5 focus:border-black focus:outline-none" />
                        </div>
                      ) : (
                        <>
                          <p className="text-sm text-[#27500A]">{profile.revenueStatus.text}</p>
                          <div className="flex items-center gap-2 mt-1">
                            {profile.revenueStatus.sourced && profile.revenueStatus.source && (
                              <span className="text-[10px] text-emerald-700 font-mono">Source: {profile.revenueStatus.source}</span>
                            )}
                            {renderSourceIndicator("revenue")}
                          </div>
                        </>
                      )}
                    </div>
                  </section>
                </>
              )}

              {profile?.valuationHistory && profile.valuationHistory.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-valuation-history">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <PieChart className="h-3.5 w-3.5 text-blue-500" />
                      Valuation History
                    </h3>
                    <div className="hidden sm:block">
                      <div className="grid grid-cols-[1fr_1.5fr_1fr] text-[11px] font-semibold uppercase tracking-[0.05em] text-gray-400 pb-2 border-b border-gray-200/60">
                        <span>Round</span>
                        <span>Valuation</span>
                        <span>Date</span>
                      </div>
                      <div className="divide-y divide-gray-150">
                        {profile.valuationHistory.map((v: any, idx: number) => (
                          <div key={idx} className="grid grid-cols-[1fr_1.5fr_1fr] text-[13px] py-3 items-center">
                            <span className="font-semibold text-gray-900">{v.round}</span>
                            <span className="text-gray-600 font-medium">{v.valuation}</span>
                            <span className="text-gray-500">{v.date}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="block sm:hidden space-y-3">
                      {profile.valuationHistory.map((v: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 space-y-1.5">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-gray-900">{v.round}</span>
                            <span className="text-xs font-semibold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded">{v.valuation}</span>
                          </div>
                          <div className="text-[11px] text-gray-400">Date: {v.date}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

            </div>
          )}

          {shownTab === "investors" && (
            <div className="space-y-8 text-left" id="tab-investors-content">
              {(isEditing || hasContent(profile?.investorCards)) && (
              <section id="sub-investors">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Banknote className="h-3.5 w-3.5 text-blue-500" />
                  Investor Cards
                </h3>
                {profile?.investorCards && profile.investorCards.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.investorCards.map((ic: any, idx: number) => (
                      <div key={idx} className="bg-white border border-gray-200/40 rounded-xl p-4 hover:border-gray-300 transition-all">
                        <div className="flex items-center gap-2 mb-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <h4 className="text-sm font-bold text-gray-900">{ic.firmName}</h4>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">{ic.tier || "Investor"}</span>
                          {ic.fundStageFocus && (
                            <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">{ic.fundStageFocus}</span>
                          )}
                        </div>
                        {ic.totalEstimatedCheck && (
                          <p className="text-xs text-gray-500"><span className="font-semibold text-gray-700">Check:</span> {ic.totalEstimatedCheck}</p>
                        )}
                        {ic.profileUrl && (
                          <a href={ic.profileUrl} target="_blank" rel="noreferrer" className="text-[10px] text-blue-600 hover:underline inline-flex items-center gap-1 mt-2 font-mono">
                            View Profile <ArrowUpRight className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No investor card data available.</p>
                )}
              </section>
              )}

              {profile?.roundByRound && profile.roundByRound.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-round-by-round">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-500" />
                      Round by Round
                    </h3>
                    <div className="space-y-4">
                      {profile.roundByRound.map((rbr: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-4">
                          <h4 className="text-xs font-bold text-gray-900 mb-2 uppercase tracking-wider">{rbr.round}</h4>
                          <div className="flex flex-wrap gap-2">
                            {(rbr.investors || []).map((inv: any, j: number) => (
                              <span key={j} className="text-[10px] font-mono px-2.5 py-1 bg-gray-50 border border-gray-200 rounded text-gray-700">
                                {inv.name}{inv.role ? " (" + inv.role + ")" : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {profile?.notableAngels && profile.notableAngels.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-notable-angels">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-amber-500" />
                      Notable Angels
                    </h3>
                    <div className="space-y-3">
                      {profile.notableAngels.map((a: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3.5 flex items-start gap-3">
                          <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold font-mono text-gray-500 shrink-0">
                            {(a.name || "AN").split(" ").map((n: string) => n.charAt(0)).join("").slice(0, 2).toUpperCase()}
                          </div>
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-gray-900">{a.name}</h4>
                            <p className="text-xs text-gray-500 mt-0.5">{a.background}</p>
                            {a.linkedInUrl && (
                              <a href={a.linkedInUrl} target="_blank" rel="noreferrer" className="text-[10px] text-blue-600 hover:underline inline-flex items-center gap-1 mt-1">
                                <Linkedin className="h-3 w-3" /> View Profile
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
          {shownTab === "products-tech" && (
            <div className="space-y-8 text-left" id="tab-products-tech-content">

              {profile?.differentiationFlags?.summarySentence && (
                <section id="sub-differentiation">
                  <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 rounded-xl p-5">
                    <p className="text-sm text-indigo-900 leading-relaxed font-medium">{profile.differentiationFlags.summarySentence}</p>
                    {(profile.differentiationFlags.technicallyNovel?.length > 0 || profile.differentiationFlags.commerciallyPositioned?.length > 0) && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {profile.differentiationFlags.technicallyNovel?.map((item: string, idx: number) => (
                          <span key={idx} className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200">{item}</span>
                        ))}
                        {profile.differentiationFlags.commerciallyPositioned?.map((item: string, idx: number) => (
                          <span key={idx} className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">{item}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {profile?.products && profile.products.length > 0 && (
                <section id="sub-products">
                  <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                    <ShoppingBag className="h-3.5 w-3.5 text-cyan-600" />
                    Products
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.products.map((p: any, idx: number) => (
                      <div key={idx} className="bg-white border border-gray-200/40 rounded-xl p-4 hover:border-gray-300 hover:shadow-sm transition-all">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h4 className="text-sm font-bold text-gray-900">{p.name}</h4>
                          <div className="flex gap-1.5 shrink-0">
                            {p.category && <span className="text-[9px] font-mono uppercase tracking-wider text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{p.category}</span>}
                            {p.deploymentStatus && <span className="text-[9px] font-mono uppercase tracking-wider text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">{p.deploymentStatus}</span>}
                          </div>
                        </div>
                        <p className="text-xs text-gray-500 leading-relaxed">{p.description}</p>
                        {p.plainEnglishExplanation && (
                          <div className="mt-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 font-mono block mb-0.5">Plain English</span>
                            <p className="text-[11px] text-gray-700 leading-relaxed">{p.plainEnglishExplanation}</p>
                          </div>
                        )}
                        {p.differentiators && (
                          <div className="mt-2 bg-amber-50/50 border border-amber-200/30 rounded px-2.5 py-1.5">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 font-mono">Edge:</span>
                            <p className="text-[11px] text-amber-900 mt-0.5">{p.differentiators}</p>
                          </div>
                        )}
                        {p.keySpecs && (
                          <p className="text-[10px] font-mono text-gray-400 mt-2 leading-snug">{p.keySpecs}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {profile?.platforms && profile.platforms.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-platforms">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-violet-500" />
                      Platforms
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {profile.platforms.map((pl: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-xl p-4">
                          <h4 className="text-sm font-bold text-gray-900 mb-1">{pl.name}</h4>
                          <p className="text-xs text-gray-500 mb-2">{pl.description}</p>
                          {pl.howItWorks && (
                            <div className="bg-indigo-50/50 border border-indigo-100/30 rounded-lg px-3 py-2">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-500 font-mono block mb-0.5">How It Works</span>
                              <p className="text-[11px] text-indigo-800 leading-relaxed">{pl.howItWorks}</p>
                            </div>
                          )}
                          {pl.productsItPowers?.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {pl.productsItPowers.map((pp: string, j: number) => (
                                <span key={j} className="text-[9px] font-mono px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">{pp}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {profile?.techStack && profile.techStack.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-tech-stack">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Cpu className="h-3.5 w-3.5 text-purple-500" />
                      Tech Stack
                    </h3>
                    {profile.techStack.some((ts: any) => ts.technologies?.length > 0) && (
                      <div className="space-y-3 mb-4">
                        {profile.techStack.filter((ts: any) => ts.technologies?.length > 0).map((ts: any, idx: number) => (
                          <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-4">
                            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2">{ts.category}</h4>
                            <div className="flex flex-wrap gap-1.5">
                              {(ts.technologies || []).map((tech: string, j: number) => (
                                <span key={j} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700 hover:bg-gray-100 transition-colors">
                                  {tech}
                                </span>
                              ))}
                            </div>
                            {ts.plainEnglishExplanation && (
                              <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">{ts.plainEnglishExplanation}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {profile?.proprietaryTech && profile.proprietaryTech.length > 0 && (
                      <div>
                        <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-3">Proprietary Technology</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {profile.proprietaryTech.map((pt: any, idx: number) => (
                            <div key={idx} className="bg-white border border-gray-200/40 rounded-xl p-4 hover:border-gray-300 hover:shadow-sm transition-all">
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <h4 className="text-sm font-bold text-gray-900">{pt.name}</h4>
                                {pt.category && (
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded shrink-0">{pt.category}</span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 leading-relaxed">{pt.description}</p>
                              {pt.plainEnglishExplanation && (
                                <div className="mt-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 font-mono block mb-0.5">Plain English</span>
                                  <p className="text-[11px] text-gray-700 leading-relaxed">{pt.plainEnglishExplanation}</p>
                                </div>
                              )}
                              {pt.differentiators && (
                                <div className="mt-2 bg-amber-50/50 border border-amber-200/30 rounded px-2.5 py-1.5">
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 font-mono">Edge:</span>
                                  <p className="text-[11px] text-amber-900 mt-0.5">{pt.differentiators}</p>
                                </div>
                              )}
                              {pt.keySpecs && (
                                <p className="text-[10px] font-mono text-gray-400 mt-2 leading-snug">{pt.keySpecs}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {profile?.coreIP && (profile.coreIP.patents?.length > 0 || profile.coreIP.proprietarySystems?.length > 0 || profile.coreIP.keyClaims?.length > 0) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-core-ip">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />
                      Core IP
                    </h3>
                    {profile.coreIP.plainLanguageSummary && (
                      <div className="bg-indigo-50/50 border border-indigo-100/30 rounded-lg p-3 mb-4">
                        <p className="text-xs text-indigo-800 leading-relaxed">{profile.coreIP.plainLanguageSummary}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {profile.coreIP.patents?.length > 0 && (
                        <div>
                          <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Patents</h4>
                          <div className="space-y-2">
                            {profile.coreIP.patents.map((pat: any, idx: number) => (
                              <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold text-gray-900 block truncate">{pat.title}</span>
                                  <span className="text-[9px] font-mono uppercase tracking-wider text-gray-500 mt-0.5 inline-block">{pat.status}</span>
                                </div>
                                {pat.url && <a href={pat.url} target="_blank" rel="noreferrer" className="text-blue-600 shrink-0 mt-0.5"><ArrowUpRight className="h-3.5 w-3.5" /></a>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        {profile.coreIP.proprietarySystems?.length > 0 && (
                          <div className="mb-4">
                            <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Proprietary Systems</h4>
                            <div className="flex flex-wrap gap-2">
                              {profile.coreIP.proprietarySystems.map((sys: string, idx: number) => (
                                <span key={idx} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700">{sys}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        {profile.coreIP.keyClaims?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Key Claims</h4>
                            <ul className="space-y-1">
                              {profile.coreIP.keyClaims.map((claim: string, idx: number) => (
                                <li key={idx} className="text-[11px] text-gray-600 flex items-start gap-1.5">
                                  <span className="text-indigo-400 mt-0.5 select-none">{"\u2022"}</span>
                                  {claim}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                </>
              )}

              {(isEditing || hasContent(profile?.pricingModel) || hasContent(profile?.integrationEcosystem)) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-pricing-integrations">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Pricing & Integrations
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {(isEditing || hasContent(profile?.pricingModel)) && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-4">
                          <span className="text-[10px] font-mono font-bold text-emerald-600 block mb-1">
                            <DollarSign className="h-3 w-3 inline mr-0.5" />
                            PRICING
                          </span>
                          {isEditing ? (
                            <textarea value={editedPricingModel} onChange={(e) => setEditedPricingModel(e.target.value)} rows={3} className="w-full text-sm text-gray-700 bg-white border border-[#e0e0d8] rounded-sm px-2 py-1.5 focus:border-black focus:outline-none font-sans" />
                          ) : (
                            <p className="text-sm text-gray-700">{profile.pricingModel}</p>
                          )}
                        </div>
                      )}
                      {profile?.integrationEcosystem && profile.integrationEcosystem.length > 0 && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-4">
                          <span className="text-[10px] font-mono font-bold text-amber-600 block mb-2">
                            <Zap className="h-3 w-3 inline mr-0.5" />
                            INTEGRATIONS
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {profile.integrationEcosystem.map((integ: any, idx: number) => {
                              const label = typeof integ === "string" ? integ : integ.name || integ.description || "";
                              return (
                                <span key={idx} className="text-[10px] font-mono px-2 py-1 bg-gray-50 border border-gray-200 rounded text-gray-700">
                                  {label}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
          {shownTab === "market" && (
            <div className="space-y-8 text-left" id="tab-market-content">


              {profile?.marketDrivers && profile.marketDrivers.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-market-drivers">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                      Market Drivers
                    </h3>
                    <ul className="space-y-2.5">
                      {profile.marketDrivers.map((d: any, idx: number) => {
                        const driverText = typeof d === "string" ? d : d?.driver ?? "";
                        const impactText = typeof d === "string" ? "" : d?.impact ?? "";
                        return (
                          <li key={idx} className="text-xs leading-relaxed text-gray-700 flex items-start gap-2">
                            <span className="text-emerald-500 font-extrabold text-xs select-none">{"\u2192"}</span>
                            <span>
                              {driverText}
                              {impactText && (
                                <span className="block mt-1 text-[11px] text-gray-500">{impactText}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </>
              )}

              {profile?.competitiveMatrix && profile.competitiveMatrix.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-competitive-matrix">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-indigo-500" />
                      Competitive Matrix
                    </h3>
                    <div className="divide-y divide-gray-150 border-t border-b border-gray-150">
                      {profile.competitiveMatrix.map((comp: any, idx: number) => (
                        <div key={idx} className="py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-4 items-start">
                          <div>
                            <span className="text-[13px] font-bold text-gray-900 block truncate">{comp.name}</span>
                            <span className="text-[9px] uppercase font-mono tracking-wider text-gray-400 block mt-0.5">{comp.type || "Competitor"}</span>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 leading-relaxed">{comp.keyDifferentiator}</p>
                            {comp.moatSummary && (
                              <div className="mt-2 text-xs font-semibold text-[#185FA5] bg-blue-50/50 rounded px-2.5 py-1.5 border border-[#378ADD]/5">
                                <span className="font-bold uppercase tracking-wider text-[10px] text-gray-400 block pb-0.5">Moat:</span>
                                <span className="block mt-0.5 font-medium">{comp.moatSummary}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {profile?.riskRegister && profile.riskRegister.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-risk-register">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                      Risk Register
                    </h3>
                    <div className="grid grid-cols-1 gap-3.5">
                      {profile.riskRegister.map((risk: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/60 rounded-xl p-4 hover:border-gray-300 transition-colors">
                          <div className="flex flex-wrap items-center justify-between pb-2.5 mb-2.5 border-b border-gray-150 gap-2">
                            <span className="text-[12px] font-mono font-bold uppercase text-red-700 bg-red-50 px-2.5 py-0.5 rounded">{risk.category}</span>
                            <span className="text-[10px] text-gray-400 font-mono">{risk.severity || "Medium"}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide block mb-1">Risk:</span>
                              <p className="text-xs text-gray-650 leading-relaxed">{risk.description}</p>
                            </div>
                            {risk.mitigation && (
                              <div className="bg-[#F8FAF9] border border-emerald-600/10 rounded-lg p-3">
                                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide block mb-1 flex items-center gap-1">
                                  <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                  Mitigation
                                </span>
                                <p className="text-xs text-[#1D4E3A] leading-relaxed font-medium">{risk.mitigation}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

                {(isEditing || marketGtmHasContent) && (
                  <>
                <hr className="w-full border-t border-gray-200/50" />
                <section id="sub-gtm">
                  <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-rose-500" />
                    Go-To-Market Strategy
                  </h3>
                  {(isEditing || hasContent(profile?.gtmMotion)) && (
                    <div className="bg-white border border-gray-200/40 rounded-lg p-4 mb-4">
                      {isEditing ? (
                        <textarea value={editedGtmMotion} onChange={(e) => setEditedGtmMotion(e.target.value)} rows={4} className="w-full text-sm text-gray-700 leading-relaxed bg-white border border-[#e0e0d8] rounded-sm px-3 py-2 focus:border-black focus:outline-none font-sans" />
                      ) : (
                        <p className="text-sm text-gray-700 leading-relaxed">{profile.gtmMotion}</p>
                      )}
                    </div>
                  )}

                  {profile?.targetCustomerSegments && profile.targetCustomerSegments.length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Target Customer Segments</h4>
                      <div className="flex flex-wrap gap-2">
                        {profile.targetCustomerSegments.map((seg: any, idx: number) => (
                          <span key={idx} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700">{seg.segment}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {profile?.distributionChannels && profile.distributionChannels.length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Distribution Channels</h4>
                      <ul className="space-y-1.5">
                        {profile.distributionChannels.map((ch: string, idx: number) => (
                          <li key={idx} className="text-xs text-gray-600 flex items-start gap-2">
                            <span className="text-emerald-500 font-extrabold select-none">{"\u2192"}</span>
                            {ch}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {profile?.salesCycleSignal && (profile.salesCycleSignal.estimatedCycleLength || profile.salesCycleSignal.dealSizeRange) && (
                    <div className="grid grid-cols-2 gap-3">
                      {profile.salesCycleSignal.estimatedCycleLength && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-400 block">SALES CYCLE</span>
                          <span className="text-lg font-bold text-gray-900">{profile.salesCycleSignal.estimatedCycleLength}</span>
                        </div>
                      )}
                      {profile.salesCycleSignal.dealSizeRange && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-400 block">DEAL SIZE</span>
                          <span className="text-lg font-bold text-gray-900">{profile.salesCycleSignal.dealSizeRange}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {profile?.knownCustomers && profile.knownCustomers.length > 0 && (
                    <>
                      <hr className="w-full border-t border-gray-200/50" />
                      <section id="sub-known-customers">
                        <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                          <Building className="h-3.5 w-3.5 text-blue-500" />
                          Known Customers
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {profile.knownCustomers.map((kc: any, idx: number) => (
                            <span key={idx} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700">
                              {kc.name}{kc.isPublic ? "" : " (Confidential)"}
                            </span>
                          ))}
                        </div>
                      </section>
                    </>
                  )}
                </section>
                  </>
                )}
              </div>
            )}

            {shownTab === "team" && (
            <div className="space-y-8 text-left" id="tab-team-content">
              {(isEditing || hasContent(profile?.leadership)) && (
              <section id="sub-leadership">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  Leadership
                </h3>
                {profile?.leadership && profile.leadership.length > 0 ? (
                  <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-3">
                    {profile.leadership.map((member: any, idx: number) => {
                      const initials = member.initials || (member.name ? member.name.split(" ").map((n: string) => n.charAt(0)).join("").slice(0, 2).toUpperCase() : "EX");
                      return (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-[10px] p-4 text-center flex flex-col justify-between items-center">
                          <div className="flex flex-col items-center">
                            <div className="h-12 w-12 rounded-full bg-[#EBF4FC] flex items-center justify-center font-semibold text-xs text-[#1A62A9]">{initials}</div>
                            <h4 className="text-sm font-semibold text-gray-950 mt-3">{member.name}</h4>
                            <span className="text-[11px] font-normal text-gray-500 mt-0.5">{member.title}</span>
                            <p className="text-[11px] leading-[1.45] text-gray-400 mt-3 px-1">{member.background}</p>
                          </div>
                          {member.linkedInUrl && (
                            <a href={member.linkedInUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center text-[#9ca3af] hover:text-[#0077B5] transition-colors">
                              <Linkedin className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No leadership data available.</p>
                )}
              </section>
              )}

              {profile?.boardOfDirectors && profile.boardOfDirectors.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-board">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-amber-500" />
                      Board of Directors
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {profile.boardOfDirectors.map((b: any, idx: number) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3.5 flex items-start gap-3">
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-gray-900">{b.name}</h4>
                            <span className="text-[11px] text-gray-500 block">{b.title}</span>
                            <span className="text-[10px] font-mono text-gray-400">{b.affiliation}</span>
                            {b.isInvestorSeat && <span className="text-[9px] font-mono uppercase tracking-wider text-blue-600 ml-2">Investor Seat</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {profile?.orgSizeByFunction && profile.orgSizeByFunction.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-org-size">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <PieChart className="h-3.5 w-3.5 text-cyan-500" />
                      Org Size by Function
                    </h3>
                    <div className="space-y-2">
                      {profile.orgSizeByFunction.map((o: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-gray-700 w-40">{o.function}</span>
                          <div className="flex-1 bg-gray-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-[#1A62A9] h-full rounded-full" style={{ width: o.percentage || "0%" }} />
                          </div>
                          <span className="text-[10px] font-mono font-bold text-gray-500 w-12 text-right">{o.percentage}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}




          {shownTab === "timeline-news" && (
            <div className="space-y-8 text-left" id="tab-timeline-news-content">
              {(isEditing || timelineHasContent) && (
              <section id="sub-timeline">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-6 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#1A62A9]" />
                  Chrono Ledger
                </h3>
                {profile?.timeline && profile.timeline.length > 0 ? (
                  <div className="pl-2 space-y-0">
                    {profile.timeline.map((mile: any, idx: number) => {
                      const isLast = idx === profile.timeline.length - 1;
                      return (
                        <div key={idx} className="flex gap-5 relative pb-6 group">
                          {!isLast && <span className="absolute left-[3.5px] top-[14px] bottom-0 w-[1.5px] bg-gray-100" />}
                          <span className="h-2 w-2 rounded-full bg-[#378ADD] mt-1.5 z-10 shrink-0 select-none" />
                          <div className="flex-1">
                            <div className="text-sm font-semibold text-gray-900">
                              <span className="font-bold pr-1.5 text-[#1A62A9]">{mile.date}</span>
                              <span>{"\u2014"} {mile.event}</span>
                            </div>
                            <p className="text-xs leading-relaxed text-gray-500 mt-1">{mile.description || ""}</p>
                            {mile.category && <span className="text-[9px] font-mono uppercase tracking-wider text-blue-600 mt-1 inline-block">{mile.category}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No timeline data available.</p>
                )}
              </section>
              )}

              {(isEditing || (timelineHasContent && newsHasContent)) && <hr className="w-full border-t border-gray-200/50" />}

              {(isEditing || newsHasContent) && (
              <section id="sub-news">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Newspaper className="h-3.5 w-3.5 text-[#1A62A9]" />
                  News
                </h3>
                {newsList && newsList.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {newsList.map((article: any, idx: number) => {
                      const targetUrl = article.url || "https://www.google.com/search?q=" + encodeURIComponent(article.headline + " " + startup.name);
                      return (
                        <div key={idx} className="bg-white border border-gray-200/30 hover:border-gray-300 rounded-[10px] p-3.5 transition-all duration-150 shadow-2xs hover:shadow-xs group">
                          <a href={targetUrl} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-gray-950 leading-[1.4] hover:text-[#1A62A9] flex items-center justify-between gap-2">
                            <span className="group-hover:underline">{article.headline}</span>
                            <ArrowUpRight className="h-4 w-4 text-gray-450 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </a>
                          <p className="text-[12px] leading-relaxed text-gray-500 mt-1.5">{article.summary}</p>
                          <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-gray-950">{article.source}</span>
                            <span className="text-gray-300 select-none text-[11px]">{"\u2022"}</span>
                            <span className="text-[11px] text-gray-400">{article.date}</span>
                            {article.isUnverified && <span className="text-[8px] font-mono uppercase tracking-wider text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">Unverified</span>}
                            {article.categories?.map((cat: string, ci: number) => (
                              <span key={ci} className="text-[8px] font-mono uppercase tracking-wider text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{cat}</span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No news data available.</p>
                )}
              </section>
              )}
            </div>
          )}
          {shownTab === "sources" && (
            <div className="space-y-6 text-left" id="tab-sources-content">
              <div className="mb-4 bg-white border border-[#e0e0d8] rounded-sm p-4 text-xs text-[#1a1a1a] leading-relaxed font-sans shadow-none space-y-2">
                <span className="font-bold uppercase tracking-wider block mb-1 text-black">Fact-Check Sources & Verification References</span>
                <p>Bibliography items representing reference search configurations, public registries, records, and journalism indices.</p>
                <div className="border-t border-[#e0e0d8] pt-2 text-[10px] text-gray-500 font-mono leading-relaxed">
                  <span className="font-bold text-gray-700 uppercase tracking-wider">Data Sourcing & Compliance</span>
                  <p className="mt-1">All data is sourced from publicly available registries (SEC EDGAR, OpenCorporates), indexed news media, and official company disclosures. No proprietary databases (Crunchbase, LinkedIn, PitchBook) are scraped or accessed via automated means. AI-generated estimates are clearly labeled as such. All sources link to verifiable originals — no fabricated or simulated search results are used. This platform is for research and informational purposes only.</p>
                </div>
              </div>

                  {sourcesList && sourcesList.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 pb-6">
                  {sourcesList.map((source: any, idx: number) => {
                    const sourceUrl = source.url && source.url.trim() !== ""
                      ? source.url
                      : `https://www.google.com/search?q=${encodeURIComponent((source.claim || source.sourceName || startup.name) + " " + startup.name)}`;
                    return (
                    <div key={idx} className="bg-white border border-gray-200/80 rounded-xl p-4 flex flex-col justify-between hover:border-gray-300 hover:shadow-sm transition-all shadow-2xs">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          {source.verified ? (
                            <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-100">Verified</span>
                          ) : (
                            <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold border border-amber-100">Unverified</span>
                          )}
                          <span className="text-[10px] text-gray-400 font-mono">Source</span>
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 leading-snug">{source.claim}</h4>
                        <span className="text-[10px] text-gray-500 font-mono block mt-1">{source.sourceName}</span>
                      </div>
                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 truncate max-w-[180px] font-mono">{sourceUrl}</span>
                        <a href={sourceUrl} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A62A9] hover:underline shrink-0">
                          View Link <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 pb-6">
                  {[
                    ...(startup.websiteUrl ? [{
                      claim: startup.name + " Official Website",
                      sourceName: "Official Website",
                      url: startup.websiteUrl,
                      verified: true,
                      dateAccessed: new Date().toISOString().split("T")[0]
                    }] : []),
                    {
                      claim: startup.name + " SEC EDGAR / OpenCorporates Filing Lookup",
                      sourceName: "Public Registry Search",
                      url: "https://www.google.com/search?q=" + encodeURIComponent(startup.name + " company registration sec.gov OR opencorporates.com"),
                      verified: false,
                      dateAccessed: ""
                    },
                    {
                      claim: startup.name + " General Launch & Funding Announcements",
                      sourceName: "Google News",
                      url: "https://www.google.com/search?q=" + encodeURIComponent(startup.name + " startup news launch funding") + "&tbm=nws",
                      verified: false,
                      dateAccessed: ""
                    },
                    {
                      claim: startup.name + " Official Corporate Website",
                      sourceName: "Web Search",
                      url: "https://www.google.com/search?q=" + encodeURIComponent(startup.name + " official website company homepage"),
                      verified: false,
                      dateAccessed: ""
                    }
                  ].map((source: any, idx: number) => (
                    <div key={idx} className="bg-white border border-gray-200/80 rounded-xl p-4 flex flex-col justify-between hover:border-gray-300 hover:shadow-sm transition-all shadow-2xs">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          {source.verified ? (
                            <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-100">Verified</span>
                          ) : (
                            <span className="text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold border border-amber-100">Unverified</span>
                          )}
                          <span className="text-[10px] text-gray-400 font-mono">Source</span>
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 leading-snug">{source.claim}</h4>
                        <span className="text-[10px] text-gray-500 font-mono block mt-1">{source.sourceName}</span>
                      </div>
                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 truncate max-w-[180px] font-mono">{source.url}</span>
                        <a href={source.url} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A62A9] hover:underline shrink-0">
                          View Link <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}


        </motion.div>
      </AnimatePresence>

      {/* Similar companies bar — small always-visible bar at the bottom of every company page */}
      {similarStartups && similarStartups.length > 0 && (
        <div className="mt-12 pt-4 border-t border-[#e0e0d8]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 shrink-0">Similar companies:</span>
            {similarStartups.slice(0, 5).map((s) => (
              <a
                key={s.id}
                href={`/startup/${s.id}`}
                title={s.tagline || s.elevatorPitch || s.name}
                className="inline-flex items-center gap-1.5 px-2 py-1 bg-[#f6f6ef] border-2 border-[#e0e0d8] rounded-sm text-[11px] font-mono font-semibold text-gray-700 hover:text-black hover:border-black hover:shadow-[2px_2px_0_#000] transition-all duration-150"
              >
                <span className="text-[13px] leading-none">{s.logoEmoji || "🚀"}</span>
                <span>{s.name}</span>
              </a>
            ))}
            {(() => {
              const catSlug = getCategorySlug(startup.industry);
              if (!catSlug) return null;
              return (
                <a href={`/category/${catSlug}`} className="text-[11px] font-mono text-gray-400 hover:text-black hover:underline">
                  All {startup.industry} startups {"\u2192"}
                </a>
              );
            })()}
          </div>
        </div>
      )}

      {isAuthorisedEditor && (
        <>
          <button type="button" onClick={() => { if (!pendingRefresh) setShowAdminChat(!showAdminChat); }}
            className={`fixed top-4 right-4 z-40 px-3 py-1.5 text-[10px] font-mono font-bold tracking-wider uppercase rounded-sm shadow-lg flex items-center gap-1.5 transition-all border cursor-pointer ${pendingRefresh ? "bg-amber-50 border-amber-200 text-amber-700 animate-pulse" : "bg-black border-gray-700 text-white hover:bg-gray-800"}`}
            title="Toggle Agent Panel">
            <span>{pendingRefresh ? "⟳ Refreshing..." : showAdminChat ? "✕ Close" : "Agent ▸"}</span>
          </button>
          {showAdminChat && (
            <div className="fixed top-0 right-0 z-30 w-full sm:w-[400px] h-full bg-white border-l border-[#e0e0d8] shadow-xl flex flex-col">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#e0e0d8] bg-[#f6f6ef] shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm">⚡</span>
                  <span className="text-xs font-mono font-bold tracking-wider text-gray-600 uppercase">Agent Console</span>
                </div>
                <button type="button" onClick={() => setShowAdminChat(false)} className="text-gray-400 hover:text-black text-sm cursor-pointer">{"\u2715"}</button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-[13px]">
                {chatMessages.length === 0 && (
                  <div className="text-center py-12">
                    <p className="text-[11px] font-mono text-gray-400">Ask the agent to edit the profile.</p>
                    <p className="text-[10px] font-mono text-gray-300 mt-1">e.g. "update the tagline to focus on AI"</p>
                  </div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] ${msg.role === "user" ? "" : ""}`}>
                      {msg.role === "assistant" && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-mono font-bold text-purple-600 uppercase tracking-wider">Agent</span>
                          <span className="text-[9px] text-gray-300">•</span>
                          <span className="text-[9px] font-mono text-gray-400">assistant</span>
                        </div>
                      )}
                      {msg.role === "user" && (
                        <div className="flex items-center gap-1.5 mb-1 justify-end">
                          <span className="text-[9px] font-mono text-gray-400">you</span>
                        </div>
                      )}
                      <div className={`rounded-lg px-3.5 py-2.5 leading-relaxed ${
                        msg.role === "user"
                          ? "bg-gray-900 text-white"
                          : "bg-gray-50 border border-gray-200 text-gray-800"
                      }`}>
                        {msg.content}
                      </div>
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%]">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-mono font-bold text-purple-600 uppercase tracking-wider">Agent</span>
                        <span className="text-[9px] text-gray-300">•</span>
                        <span className="text-[9px] font-mono text-gray-400">thinking</span>
                      </div>
                      <div className="rounded-lg px-3.5 py-2.5 bg-gray-50 border border-gray-200">
                        <span className="inline-flex gap-1">
                          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:"0ms"}}></span>
                          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:"150ms"}}></span>
                          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:"300ms"}}></span>
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="border-t border-[#e0e0d8] px-4 py-3 bg-white shrink-0">
                <div className="flex gap-2">
                  <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !chatLoading && !pendingRefresh && handleChatSubmit()}
                    placeholder={pendingRefresh ? "Refreshing..." : "Tell the agent what to change..."}
                    disabled={pendingRefresh}
                    className="flex-1 bg-white border border-[#e0e0d8] px-3 py-2 text-[12px] font-mono outline-none focus:border-gray-500 rounded-sm disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <button type="button" onClick={handleChatSubmit} disabled={chatLoading || pendingRefresh}
                    className="px-3 py-2 bg-gray-900 text-white rounded-sm text-[11px] font-mono font-bold cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-gray-800 transition-colors">{pendingRefresh ? "⏳" : "Send"}</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Navigation links to category and directory — always visible for SEO */}
      <div className="mt-12 pt-6 border-t border-[#e0e0d8]">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-gray-500 mb-4">
          <span className="text-gray-400">Explore more:</span>
          {(() => {
            const catSlug = getCategorySlug(startup.industry);
            if (catSlug) {
              return (
                <a href={`/category/${catSlug}`} className="hover:text-black hover:underline font-semibold text-gray-600">{startup.industry} Startups</a>
              );
            }
            return null;
          })()}
          <span className="text-gray-300">|</span>
          <a href="/" className="hover:text-black hover:underline">Home</a>
          <span className="text-gray-300">|</span>
          <a href="/blog" className="hover:text-black hover:underline">Blog</a>
        </div>
      </div>

      <div className="pt-4 border-t border-[#e0e0d8] text-[10px] text-gray-400 font-mono leading-relaxed space-y-1">
        <p className="font-bold uppercase tracking-wider text-gray-500">Disclaimer</p>
        <p>The content on this page is generated for informational and research purposes only. It does not constitute financial advice, investment recommendation, or solicitation. Data is sourced from public registries and indexed media; AI-generated estimates are labeled as such. Always verify critical information independently before making any decisions.</p>
      </div>
    </div>
  );
}
