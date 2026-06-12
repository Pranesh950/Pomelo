import React, { useState } from "react";
import {
  Building, Calendar, Users, Globe, ChevronRight,
  Sparkles, ShieldCheck, TrendingUp, AlertTriangle, AlertCircle,
  Trash2, ArrowUpRight, Linkedin, Award,
  ShieldAlert, Newspaper, Compass, Target, DollarSign, Layers,
  PieChart, Activity, HelpCircle, Briefcase, FileText, BarChart3,
  TrendingDown, Percent, Zap, Cpu, ShoppingBag, Banknote,
  Lightbulb
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup } from "../types";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { doc, deleteDoc } from "firebase/firestore";
import ImageCropper from "./ImageCropper";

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

  const [activeTab, setActiveTab] = useState<"overview" | "financials" | "investors" | "products" | "tech" | "market" | "team" | "gtm" | "timeline" | "news" | "sources" | "jobs">("overview");
  const [confirmDelete, setConfirmDelete] = useState(false);



  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const isAuthorisedEditor = userEmail === "pranesh.shivaraj.k@gmail.com";

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showAdminChat, setShowAdminChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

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
  const [editedCoreIP, setEditedCoreIP] = useState<any>(profile?.coreIP || { patents: [], proprietarySystems: [], keyClaims: [] });
  const [editedRdPosture, setEditedRdPosture] = useState<any>(profile?.rdPosture || { approach: "", openSourceContributions: [], researchPublications: [], universityPartnerships: [] });
  const [editedEngineeringSignal, setEditedEngineeringSignal] = useState<any>(profile?.engineeringSignal || { headcount: "", growthRate: "", notableHires: [], notableDepartures: [] });
  const [editedDifferentiationFlags, setEditedDifferentiationFlags] = useState<any>(profile?.differentiationFlags || { technicallyNovel: [], commerciallyPositioned: [] });

  const [editedMarketSize, setEditedMarketSize] = useState<any>(profile?.marketSize || { tam: "", sam: "", som: "" });
  const [editedMarketDrivers, setEditedMarketDrivers] = useState<string[]>((profile?.marketDrivers || []).filter(Boolean));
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

  const [editedLogoImage, setEditedLogoImage] = useState(startup.logoImage || "");
  const [editedBannerImage, setEditedBannerImage] = useState(startup.bannerImage || "");
  const [cropTarget, setCropTarget] = useState<"logo" | "banner" | null>(null);
  const [cropFileUrl, setCropFileUrl] = useState("");

  const startupIdRef = React.useRef(startup.id);
  React.useEffect(() => {
    if (startupIdRef.current === startup.id && isEditing) return;
    startupIdRef.current = startup.id;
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
    setEditedCoreIP(profile?.coreIP || { patents: [], proprietarySystems: [], keyClaims: [] });
    setEditedRdPosture(profile?.rdPosture || { approach: "", openSourceContributions: [], researchPublications: [], universityPartnerships: [] });
    setEditedEngineeringSignal(profile?.engineeringSignal || { headcount: "", growthRate: "", notableHires: [], notableDepartures: [] });
    setEditedDifferentiationFlags(profile?.differentiationFlags || { technicallyNovel: [], commerciallyPositioned: [] });

    setEditedMarketSize(profile?.marketSize || { tam: "", sam: "", som: "" });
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

    setEditedLogoImage(startup.logoImage || "");
    setEditedBannerImage(startup.bannerImage || "");
    setCropTarget(null);
    setCropFileUrl("");
    setIsEditing(false);
  }, [startup.id]);

  const handleAdminSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editedName.trim() || !editedIndustry.trim()) {
      alert("Name and Industry are required fields.");
      return;
    }

    const updatedStartup: any = {
      ...startup,
      logoImage: editedLogoImage || startup.logoImage || "",
      bannerImage: editedBannerImage || startup.bannerImage || "",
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
        coreIP: editedCoreIP,
        rdPosture: editedRdPosture,
        engineeringSignal: editedEngineeringSignal,
        differentiationFlags: editedDifferentiationFlags,

        marketSize: editedMarketSize,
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
      }
    };

    try {
      setIsSaving(true);
      const res = await fetch(`/api/startups/${startup.id}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedStartup)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: "Save failed" }));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const result = await res.json();
      onUpdate(result.startup);
      setIsEditing(false);
    } catch (err: any) {
      alert("Error saving edits: " + (err.message || String(err)));
    } finally {
      setIsSaving(false);
    }
  };

  const handleChatSubmit = async () => {
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setChatLoading(true);
    try {
      const res = await fetch(`/api/startups/${startup.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg, profile }),
      });
      if (!res.ok) {
        let errMsg = "Request failed";
        try { const errBody = await res.json(); errMsg = errBody.error || errMsg; } catch { errMsg = await res.text().catch(() => errMsg); }
        throw new Error(errMsg);
      }
      const data = await res.json();
      setChatMessages(prev => [...prev, { role: "assistant", content: data.response }]);
      if (data.updatedProfile) {
        window.location.reload();
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, { role: "assistant", content: "Error: " + (err.message || "Request failed") }]);
    } finally {
      setChatLoading(false);
    }
  };

  const firstLetter = startup.name ? startup.name.charAt(0).toUpperCase() : "S";

  const headerData: any = profile?.header || {};
  const statsList = (profile?.quickStats && profile.quickStats.length > 0)
    ? profile.quickStats.slice(0, 6).map(s => ({ ...s, context: "", verified: !!s.verified }))
    : [
        { label: "STAGE", value: headerData.stage || "Unknown", context: "", verified: false },
        { label: "EMPLOYEES", value: headerData.employeeCount || "Unknown", context: "", verified: false },
        { label: "FOUNDED", value: headerData.foundedYear || startup.foundedYear || "Unknown", context: "", verified: false },
        { label: "HQ", value: headerData.hq || startup.location || "Unknown", context: "", verified: false },
        { label: "WEBSITE", value: headerData.website || startup.websiteUrl || "Unknown", context: "", verified: false },
        { label: "BACKERS", value: "Unknown", context: "", verified: false },
      ];

  const signalList = (profile?.latestSignal && profile.latestSignal.length > 0) ? profile.latestSignal : null;

  const newsList = (profile?.news && profile.news.length > 0) ? profile.news : null;

  const fundingList = (profile?.fundingRounds && profile.fundingRounds.length > 0) ? profile.fundingRounds : null;

  const leadershipList = (profile?.leadership && profile.leadership.length > 0) ? profile.leadership : null;

  const timelineList = (profile?.timeline && profile.timeline.length > 0) ? profile.timeline : null;

  const productsList = (profile?.products && profile.products.length > 0) ? profile.products : null;

  const techStackList = (profile?.techStack && profile.techStack.length > 0) ? profile.techStack : null;

  const riskList = (profile?.riskRegister && profile.riskRegister.length > 0) ? profile.riskRegister : null;

  const competitorList = (profile?.competitiveMatrix && profile.competitiveMatrix.length > 0) ? profile.competitiveMatrix : null;

  const sourcesList = (profile?.sources && profile.sources.length > 0) ? profile.sources : null;

  const jobsUrl = typeof profile?.jobs === "string" ? profile.jobs : "";

  const executeDelete = async () => {
    try {
      await fetch(`/api/startups/${startup.id}`, { method: "DELETE" });
      await deleteDoc(doc(db, "startups", startup.id)).catch(() => {});
      onDelete(startup.id);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `startups/${startup.id}`);
      alert("Error processing delete: " + (err.message || String(err)));
    }
  };

  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6 md:py-12 bg-white text-[#1a1a1a] border border-[#e0e0d8] rounded-sm mt-6 mb-12 shadow-none" id="startup-article-view">

      <div className="mb-8 flex items-center justify-between border-b border-gray-200/50 pb-4">
        <button
          onClick={onBack}
          className="flex items-center text-xs font-mono font-semibold tracking-wider text-gray-500 hover:text-black transition-colors focus:outline-none cursor-pointer"
          id="back-dir-btn"
        >
          {"←"} BACK TO WIKI INDEX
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

      {isEditing && (
        <div className="sticky top-0 z-50 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 bg-white border-b border-[#e0e0d8] shadow-sm flex items-center justify-between mb-4">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-amber-700 flex items-center gap-1.5">
            <Zap className="h-3 w-3 text-amber-500" />
            Editing — click fields to edit inline
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setIsEditing(false)} className="px-3 py-1.5 border border-[#e0e0d8] text-gray-600 hover:text-black rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer">Cancel</button>
            <button type="button" onClick={handleAdminSave} disabled={isSaving} className="px-3 py-1.5 bg-black text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer disabled:bg-gray-400">
              {isSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      )}
        <section className="mb-8 text-left" id="section-hero-header">
        {isEditing && (
          <div className="mb-3 flex items-center gap-2">
            <label className="text-[9px] font-mono font-bold text-gray-500 uppercase tracking-wider">Banner</label>
            <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setCropFileUrl(URL.createObjectURL(f)); setCropTarget("banner"); } }} className="text-[9px] font-mono text-gray-400 file:mr-1 file:py-0.5 file:px-1.5 file:rounded-sm file:border file:border-gray-300 file:text-[9px] file:font-mono file:bg-white file:text-gray-600 hover:file:bg-gray-50 cursor-pointer" />
            {(editedBannerImage || startup.bannerImage) && <button type="button" onClick={() => setEditedBannerImage("")} className="text-[9px] font-mono text-red-500 hover:text-red-700 cursor-pointer">Remove</button>}
          </div>
        )}
        {(editedBannerImage || startup.bannerImage) && (
          <div className="-mx-4 sm:-mx-6 md:-mx-8 mb-6">
            <img src={editedBannerImage || startup.bannerImage} alt="" className="w-full h-48 object-cover rounded-sm" />
          </div>
        )}
        <div className="flex items-start gap-4 flex-row">
          <div className="h-12 w-12 shrink-0 rounded-sm bg-[#f6f6ef] border border-[#e0e0d8] flex items-center justify-center text-xl font-mono font-bold text-[#111111] overflow-hidden relative group">
            {(editedLogoImage || startup.logoImage) ? (
              <img src={editedLogoImage || startup.logoImage} alt="" className="w-full h-full object-cover" />
            ) : (
              <span>{firstLetter}</span>
            )}
            {isEditing && (
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <label className="text-[9px] font-mono text-white cursor-pointer underline">Upload</label>
                <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setCropFileUrl(URL.createObjectURL(f)); setCropTarget("logo"); } }} className="hidden" />
              </div>
            )}
          </div>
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
        {cropTarget && cropFileUrl && (
          <ImageCropper imageUrl={cropFileUrl} aspectRatio={cropTarget === "logo" ? 1 : 3} onCrop={(dataUrl) => { if (cropTarget === "logo") setEditedLogoImage(dataUrl); else setEditedBannerImage(dataUrl); setCropTarget(null); setCropFileUrl(""); }} onCancel={() => { setCropTarget(null); setCropFileUrl(""); }} />
        )}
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
          {!isEditing && (
            <span className="text-[8px] uppercase tracking-wider text-gray-400 ml-1 font-mono">{"\u2022"} VERIFIED DIRECTORY ENTRY</span>
          )}
        </div>
      </section>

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
                {(stat as any).context && (
                  <span className="text-[9px] font-sans text-gray-500 block mt-0.5 truncate leading-none">
                    {(stat as any).context}
                  </span>
                )}
                {renderSourceBadge(stat.value + " " + ((stat as any).context || ""))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="border-b border-[#e0e0d8] pb-1 mt-6 mb-8 flex flex-wrap gap-x-6 gap-y-2 text-xs font-mono" id="tabs-navigation">
        {[
          { key: "overview", label: "Overview" },
          { key: "financials", label: "Financials" },
          { key: "investors", label: "Investors" },
          { key: "products", label: "Products" },
          { key: "tech", label: "Tech" },
          { key: "market", label: "Market & Risks" },
          { key: "team", label: "Team" },
          { key: "gtm", label: "GTM" },
          { key: "timeline", label: "Timeline" },
          { key: "news", label: "News" },
          { key: "sources", label: "Sources" },
          { key: "jobs", label: "Jobs" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`pb-1 font-bold uppercase tracking-wider transition-colors focus:outline-none cursor-pointer border-b-2 ${
              activeTab === tab.key
                ? "border-black text-black"
                : "border-transparent text-gray-400 hover:text-[#1a1a1a]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          className="min-h-[400px]"
        >
           {activeTab === "overview" && (
             <div className="space-y-8 text-left" id="tab-overview-content">
               <section id="sub-the-take">
                 <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                   <Award className="h-3.5 w-3.5 text-blue-500" />
                   The Take // 60-Second Verdict
                 </h3>
                 <div className="border-l-[3px] border-[#378ADD] pl-6 my-4">
                   <p className="text-sm font-sans italic font-medium leading-[1.6] text-gray-800">
                     {(profile?.theTake || profile?.about || startup.elevatorPitch || startup.tagline || "").replace(/^(.+?[.!?])\s.*$/s, '$1')}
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
                </section>

               {signalList && signalList.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-latest-signal">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Newspaper className="h-3.5 w-3.5 text-[#1A62A9]" />
                      Latest Signal // News & Intelligence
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
          {activeTab === "financials" && (
            <div className="space-y-8 text-left" id="tab-financials-content">
              <section id="sub-funding-rounds">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                  Funding Rounds // Capital Raised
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
                          <div key={idx} className="grid grid-cols-[1.2fr_1fr_1fr_1.5fr] text-[13px] py-3 items-center">
                            <span className="font-semibold text-gray-900">{round.roundType}</span>
                            <span className="text-gray-600 font-medium">{round.amount}</span>
                            <span className="text-gray-500">{round.date}</span>
                            <span className="text-gray-500 truncate">{round.leadInvestors}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="block sm:hidden space-y-3">
                      {fundingList.map((round, idx) => (
                        <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-xs font-bold text-gray-900">{round.roundType}</span>
                            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">{round.amount}</span>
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

              {profile?.keyFinancialMetrics && (profile.keyFinancialMetrics.grossMargin || profile.keyFinancialMetrics.ltvCac) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-financial-metrics">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                      Key Financial Metrics
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {profile.keyFinancialMetrics.grossMargin && (
                        <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-450 block">GROSS MARGIN</span>
                          <span className="text-[20px] font-semibold text-gray-950 block mt-1">{profile.keyFinancialMetrics.grossMargin}</span>
                        </div>
                      )}
                      {profile.keyFinancialMetrics.ltvCac && (
                        <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-450 block">LTV/CAC</span>
                          <span className="text-[20px] font-semibold text-gray-950 block mt-1">{profile.keyFinancialMetrics.ltvCac}</span>
                        </div>
                      )}
                      {profile.keyFinancialMetrics.paybackPeriod && (
                        <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-450 block">PAYBACK</span>
                          <span className="text-[20px] font-semibold text-gray-950 block mt-1">{profile.keyFinancialMetrics.paybackPeriod}</span>
                        </div>
                      )}
                      {profile.keyFinancialMetrics.arr && (
                        <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-450 block">ARR</span>
                          <span className="text-[20px] font-semibold text-gray-950 block mt-1">{profile.keyFinancialMetrics.arr}</span>
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}

              {profile?.revenueStatus?.text && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-revenue-status">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                      Revenue Status
                    </h3>
                    <div className="bg-[#F3F9ED] border border-emerald-500/15 rounded-lg p-4">
                      <p className="text-sm text-[#27500A]">{profile.revenueStatus.text}</p>
                      {profile.revenueStatus.sourced && profile.revenueStatus.source && (
                        <span className="text-[10px] text-emerald-700 font-mono mt-1 block">Source: {profile.revenueStatus.source}</span>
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
                  </section>
                </>
              )}
            </div>
          )}

          {activeTab === "investors" && (
            <div className="space-y-8 text-left" id="tab-investors-content">
              <section id="sub-investors">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Banknote className="h-3.5 w-3.5 text-blue-500" />
                  Investor Cards // Syndicate Profile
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

              {profile?.roundByRound && profile.roundByRound.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-round-by-round">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-500" />
                      Round by Round // Participants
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
          {activeTab === "products" && (
            <div className="space-y-8 text-left" id="tab-products-content">
              <section id="sub-products">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-cyan-600" />
                  Products // Offerings
                </h3>
                {profile?.products && profile.products.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.products.map((p: any, idx: number) => (
                      <div key={idx} className="bg-white border border-gray-200/40 rounded-xl p-4 hover:border-gray-300 transition-all">
                        <h4 className="text-sm font-bold text-gray-900">{p.name}</h4>
                        {p.category && <span className="text-[9px] font-mono uppercase tracking-wider text-blue-600">{p.category}</span>}
                        {p.deploymentStatus && <span className="text-[9px] font-mono uppercase tracking-wider text-emerald-600 ml-2">{p.deploymentStatus}</span>}
                        <p className="text-xs text-gray-500 mt-2 leading-relaxed">{p.description}</p>
                        {p.differentiators && (
                          <div className="mt-2 bg-amber-50/50 border border-amber-200/30 rounded px-2 py-1.5">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 font-mono">Differentiator:</span>
                            <p className="text-[11px] text-amber-900 mt-0.5">{p.differentiators}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No product data available.</p>
                )}
              </section>

              {profile?.pricingModel && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-pricing">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                      Pricing Model
                    </h3>
                    <div className="bg-white border border-gray-200/40 rounded-lg p-4">
                      <p className="text-sm text-gray-700">{profile.pricingModel}</p>
                    </div>
                  </section>
                </>
              )}

              {profile?.integrationEcosystem && profile.integrationEcosystem.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-integrations">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Integration Ecosystem
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {profile.integrationEcosystem.map((integ: string, idx: number) => (
                        <span key={idx} className="text-[10px] font-mono px-2.5 py-1 bg-gray-50 border border-gray-200 rounded text-gray-700">
                          {integ}
                        </span>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {activeTab === "tech" && (
            <div className="space-y-8 text-left" id="tab-tech-content">
              <section id="sub-tech-stack">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-purple-500" />
                  Tech Stack // Architecture
                </h3>
                {profile?.techStack && profile.techStack.length > 0 ? (
                  <div className="space-y-4">
                    {profile.techStack.map((ts: any, idx: number) => (
                      <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-4">
                        <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2">{ts.category}</h4>
                        <div className="flex flex-wrap gap-1.5">
                          {(ts.technologies || []).map((tech: string, j: number) => (
                            <span key={j} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700">
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No tech stack data available.</p>
                )}
              </section>

              {profile?.coreIP && (profile.coreIP.patents?.length > 0 || profile.coreIP.proprietarySystems?.length > 0) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-core-ip">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />
                      Core IP // Patents & Systems
                    </h3>
                    {profile.coreIP.patents?.length > 0 && (
                      <div className="mb-4">
                        <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-2">Patents</h4>
                        <div className="space-y-2">
                          {profile.coreIP.patents.map((pat: any, idx: number) => (
                            <div key={idx} className="bg-white border border-gray-200/40 rounded-lg p-3 flex items-start justify-between">
                              <div>
                                <span className="text-sm font-semibold text-gray-900">{pat.title}</span>
                                <span className="text-[10px] font-mono text-gray-500 ml-2">{pat.status}</span>
                              </div>
                              {pat.url && <a href={pat.url} target="_blank" rel="noreferrer" className="text-blue-600"><ArrowUpRight className="h-3.5 w-3.5" /></a>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {profile.coreIP.proprietarySystems?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {profile.coreIP.proprietarySystems.map((sys: string, idx: number) => (
                          <span key={idx} className="text-[10px] font-mono px-2.5 py-1 bg-[#f6f6ef] border border-[#e0e0d8] rounded text-gray-700">{sys}</span>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}

              {profile?.rdPosture?.approach && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-rd-posture">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                      R&D Posture
                    </h3>
                    <div className="bg-white border border-gray-200/40 rounded-lg p-4">
                      <p className="text-sm text-gray-700 mb-3">{profile.rdPosture.approach}</p>
                      {profile.rdPosture.openSourceContributions?.length > 0 && (
                        <div className="mb-2">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500 font-mono">Open Source Contributions:</span>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {profile.rdPosture.openSourceContributions.map((osc: string, idx: number) => (
                              <span key={idx} className="text-[10px] font-mono px-2 py-0.5 bg-[#f6f6ef] border border-[#e0e0d8] rounded">{osc}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}

              {profile?.engineeringSignal && (profile.engineeringSignal.headcount || profile.engineeringSignal.notableHires?.length > 0) && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-eng-signal">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-cyan-500" />
                      Engineering Signal
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      {profile.engineeringSignal.headcount && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-400 block">HEADCOUNT</span>
                          <span className="text-lg font-bold text-gray-900">{profile.engineeringSignal.headcount}</span>
                        </div>
                      )}
                      {profile.engineeringSignal.growthRate && (
                        <div className="bg-white border border-gray-200/40 rounded-lg p-3.5">
                          <span className="text-[10px] font-mono font-bold text-gray-400 block">GROWTH RATE</span>
                          <span className="text-lg font-bold text-gray-900">{profile.engineeringSignal.growthRate}</span>
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
          {activeTab === "market" && (
            <div className="space-y-8 text-left" id="tab-market-content">
              <section id="sub-market-size">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-5 flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                  Market Assessment // TAM, SAM, SOM
                </h3>
                {profile?.marketSize && (profile.marketSize.tam || profile.marketSize.sam) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                    <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                      <span className="text-[10px] font-mono font-bold text-blue-600 block">[ T A M ]</span>
                      <span className="text-[18px] font-semibold text-gray-950 block mt-1">{profile.marketSize.tam || "Unknown"}</span>
                      <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Total Addressable</span>
                    </div>
                    <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                      <span className="text-[10px] font-mono font-bold text-cyan-600 block">[ S A M ]</span>
                      <span className="text-[18px] font-semibold text-gray-950 block mt-1">{profile.marketSize.sam || "Unknown"}</span>
                      <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Serviceable</span>
                    </div>
                    <div className="bg-white border border-gray-200/50 rounded-lg p-3.5">
                      <span className="text-[10px] font-mono font-bold text-teal-600 block">[ S O M ]</span>
                      <span className="text-[18px] font-semibold text-gray-950 block mt-1">{profile.marketSize.som || "Unknown"}</span>
                      <span className="text-[9px] text-gray-400 block mt-0.5 uppercase tracking-wide">Obtainable</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No market size data available.</p>
                )}
              </section>

              {profile?.marketDrivers && profile.marketDrivers.length > 0 && (
                <>
                  <hr className="w-full border-t border-gray-200/50" />
                  <section id="sub-market-drivers">
                    <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                      Market Drivers
                    </h3>
                    <ul className="space-y-2.5">
                      {profile.marketDrivers.map((driver: string, idx: number) => (
                        <li key={idx} className="text-xs leading-relaxed text-gray-700 flex items-start gap-2">
                          <span className="text-emerald-500 font-extrabold text-xs select-none">{"\u2192"}</span>
                          <span>{driver}</span>
                        </li>
                      ))}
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
            </div>
          )}

          {activeTab === "team" && (
            <div className="space-y-8 text-left" id="tab-team-content">
              <section id="sub-leadership">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  Leadership // Executive Registry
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
          {activeTab === "gtm" && (
            <div className="space-y-8 text-left" id="tab-gtm-content">
              <section id="sub-gtm">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-rose-500" />
                  Go-To-Market Strategy
                </h3>
                {profile?.gtmMotion && (
                  <div className="bg-white border border-gray-200/40 rounded-lg p-4 mb-4">
                    <p className="text-sm text-gray-700 leading-relaxed">{profile.gtmMotion}</p>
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
            </div>
          )}

          {activeTab === "timeline" && (
            <div className="space-y-8 text-left" id="tab-timeline-content">
              <section id="sub-timeline">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-6 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#1A62A9]" />
                  Chrono Ledger // Key Milestones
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
            </div>
          )}

          {activeTab === "news" && (
            <div className="space-y-8 text-left" id="tab-news-content">
              <section id="sub-news">
                <h3 className="text-[11px] font-bold tracking-[0.08em] uppercase text-gray-400 mb-4 flex items-center gap-1.5">
                  <Newspaper className="h-3.5 w-3.5 text-[#1A62A9]" />
                  News // Media Coverage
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
            </div>
          )}
          {activeTab === "sources" && (
            <div className="space-y-6 text-left" id="tab-sources-content">
              <div className="mb-4 bg-white border border-[#e0e0d8] rounded-sm p-4 text-xs text-[#1a1a1a] leading-relaxed font-sans shadow-none">
                <span className="font-bold uppercase tracking-wider block mb-1 text-black">Fact-Check Sources & Verification References</span>
                Bibliography items representing reference search configurations, registries, records, and journalism indices.
              </div>

              {sourcesList && sourcesList.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 pb-6">
                  {sourcesList.map((source: any, idx: number) => (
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
                      claim: startup.name + " Corporate Index Verification",
                      sourceName: "Crunchbase Search",
                      url: "https://www.google.com/search?q=" + encodeURIComponent(startup.name + " startup company profile crunchbase"),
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
                      claim: "LinkedIn Professional Profiles: " + startup.name + " Leadership",
                      sourceName: "LinkedIn Search",
                      url: "https://www.linkedin.com/search/results/people/?keywords=" + encodeURIComponent(startup.name + " founder co-founder"),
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

          {activeTab === "jobs" && (
            <div className="space-y-6 text-left" id="tab-jobs-careers">
              {jobsUrl ? (
                <a
                  href={jobsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block bg-white border border-[#e0e0d8] hover:border-black rounded-md p-5 transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-gray-100 rounded-sm shrink-0">
                      <Briefcase className="h-5 w-5 text-gray-700" />
                    </div>
                    <div className="flex-1">
                      <span className="text-sm font-bold uppercase tracking-wider block text-black">View Open Roles &rarr;</span>
                      <span className="text-xs text-gray-500 font-mono mt-1 block group-hover:underline">{jobsUrl}</span>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-gray-400 group-hover:text-black transition-colors shrink-0" />
                  </div>
                </a>
              ) : (
                <div className="bg-white border border-[#e0e0d8] rounded-sm p-6 text-left">
                  <div className="flex items-center gap-3 mb-3">
                    <Briefcase className="h-4 w-4 text-gray-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 font-mono">Careers</span>
                  </div>
                  <p className="text-xs text-gray-500 font-mono leading-relaxed">
                    No active careers page link available. Check back later or visit the company website for open positions.
                  </p>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {isAuthorisedEditor && (
        <>
          <button type="button" onClick={() => setShowAdminChat(!showAdminChat)}
            className="fixed bottom-6 right-6 z-40 w-10 h-10 bg-black text-white rounded-full shadow-lg hover:bg-gray-800 flex items-center justify-center cursor-pointer transition-all"
            title="Article Assistant">
            <span className="text-sm font-bold">{showAdminChat ? "✕" : "💬"}</span>
          </button>
          {showAdminChat && (
            <div className="fixed bottom-20 right-6 z-40 w-80 bg-white border border-[#e0e0d8] rounded-sm shadow-xl">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[#e0e0d8] bg-[#f6f6ef]">
                <span className="text-[10px] font-mono font-bold tracking-wider text-gray-500 uppercase">Article Assistant</span>
                <button type="button" onClick={() => setShowAdminChat(false)} className="text-gray-400 hover:text-black text-xs cursor-pointer">{"\u2715"}</button>
              </div>
              <div className="h-80 flex flex-col">
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {chatMessages.length === 0 && (
                    <p className="text-[10px] font-mono text-gray-400 italic">Ask me to update the article — e.g. "update the tagline"</p>
                  )}
                  {chatMessages.map((msg, i) => (
                    <div key={i} className={`text-[11px] ${msg.role === "user" ? "text-right" : ""}`}>
                      <span className={`inline-block px-2 py-1 rounded-sm max-w-[90%] ${msg.role === "user" ? "bg-black text-white" : "bg-[#f6f6ef] text-gray-900"}`}>{msg.content}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[#e0e0d8] p-2 flex gap-1">
                  <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleChatSubmit()}
                    placeholder="Ask me anything..."
                    className="flex-1 bg-[#f6f6ef] border border-[#e0e0d8] px-2 py-1.5 text-[11px] font-mono outline-none focus:border-black rounded-sm"
                  />
                  <button type="button" onClick={handleChatSubmit} disabled={chatLoading}
                    className="px-2.5 py-1.5 bg-black text-white rounded-sm text-[10px] font-mono font-bold cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed">Send</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
