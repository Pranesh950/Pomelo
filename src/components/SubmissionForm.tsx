import React, { useState, FormEvent, useEffect, useRef } from "react";
import { X, Sparkles, AlertCircle, RefreshCw, Globe, MapPin, Calendar, Users, Briefcase, Key, ShieldCheck, CheckSquare } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup, StartupSubmission } from "../types";
import { User } from "firebase/auth";
import { setDoc, doc } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";

interface SubmissionFormProps {
  onClose: () => void;
  onSubmitSuccess: (newStartup: Startup) => void;
  prefilledName?: string;
  currentUser: User | null;
  onSignIn: () => void;
}

const POPULAR_INDUSTRIES = [
  "AI & Machine Learning",
  "Robotics & Automation",
  "Biotech & Life Sciences",
  "Quantum Computing",
  "CleanTech & Climate",
  "DevTools & SaaS",
  "FinTech",
  "Cybersecurity",
  "Aerospace & Defense",
  "HealthTech & Medicine",
  "Logistics & Supply Chain",
  "Direct-to-Consumer",
  "E-Commerce",
  "EdTech"
];

const STAGED_LOADING_MESSAGES = [
  "Structuring Overview & capabilities matrix...",
  "Auditing TAM, SAM, SOM, and market growth drivers...",
  "Calculating unit economics & capital allocation percentages...",
  "Assembling the Executive Registry and Go-To-Market channels...",
  "Assembling risk mitigation plans and chronological milestones...",
  "Finishing verified high-fidelity investor profile..."
];

export default function SubmissionForm({ onClose, onSubmitSuccess, prefilledName, currentUser, onSignIn }: SubmissionFormProps) {
  const [name, setName] = useState(prefilledName || "");
  const [industry, setIndustry] = useState("");
  const [elevatorPitch, setElevatorPitch] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [progressStage, setProgressStage] = useState("Initializing research workspace...");
  const [progressPercent, setProgressPercent] = useState(5);
  const [progressLogs, setProgressLogs] = useState<any[]>([]);

  const [needsClarification, setNeedsClarification] = useState(false);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const logsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [progressLogs]);

  const handleSubmit = async (e: FormEvent, isSubmittingAnswers = false, skip = false) => {
    e.preventDefault();
    if (!currentUser) {
      setError("You must be signed in to submit a startup profile.");
      return;
    }
    if (!name.trim()) {
      setError("Startup Name is required.");
      return;
    }
    if (!industry.trim()) {
      setError("Please select or enter a Sector/Industry.");
      return;
    }

    setError(null);
    setIsLoading(true);
    setNeedsClarification(false);
    setProgressStage("Initializing research workspace...");
    setProgressPercent(5);
    setProgressLogs([]);

    const currentTempId = "job_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();

    let pollInterval: any = null;

    // Start background progress poller
    pollInterval = setInterval(async () => {
      try {
        const pRes = await fetch(`/api/startups/progress/${currentTempId}`);
        if (pRes.ok) {
          const progressData = await pRes.json();
          if (progressData) {
            if (progressData.stage) setProgressStage(progressData.stage);
            if (progressData.percent !== undefined) setProgressPercent(progressData.percent);
            if (progressData.logs) setProgressLogs(progressData.logs);
          }
        }
      } catch (pollErr) {
        console.warn("Error polling generation progress:", pollErr);
      }
    }, 700);

    try {
      const response = await fetch("/api/startups", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          industry,
          elevatorPitch,
          tagline: "",
          foundedYear: "",
          location: "",
          founders: "",
          websiteUrl: "",
          answers: isSubmittingAnswers && !skip ? answers : {},
          skipClarification: skip,
          tempId: currentTempId
        }),
      });

      const data = await response.json();

      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }

      if (!response.ok) {
        throw new Error(data.error || "Generation timed out or failed. Please try again.");
      }

      // Check if server indicated low confidence and needs answers
      if (data.needsClarification) {
        setIsLoading(false);
        setQuestions(data.questions || []);
        setNeedsClarification(true);
        return;
      }

      // Add user metadata required by security rules and DB schema
      const finalStartup: Startup = {
        ...data,
        createdBy: currentUser.uid,
        creatorEmail: currentUser.email || ""
      };

      try {
        await setDoc(doc(db, "startups", data.id), finalStartup);
      } catch (firestoreErr: any) {
        handleFirestoreError(firestoreErr, OperationType.CREATE, `startups/${data.id}`);
      }

      onSubmitSuccess(finalStartup);
    } catch (err: any) {
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
      setError(err.message || "Something went wrong during wiki generation.");
      setIsLoading(false);
      // Keep clarification screen active if we were using it and hit an error
      if (isSubmittingAnswers && !skip) {
        setNeedsClarification(true);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/30 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, x: 100 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 100 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="relative flex h-full w-full max-w-xl flex-col bg-[#f6f6ef] p-6 shadow-2xl border-l border-[#e0e0d8] md:p-8"
        id="submit-form-container"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e0e0d8] pb-4">
          <div>
            <h2 className="font-sans text-xl font-bold tracking-tight text-[#1a1a1a]">
              Submit Startup Entry
            </h2>
            <p className="mt-1 text-[9px] text-gray-500 tracking-widest font-mono font-bold uppercase">
              COMPILING TO THE ENCYCLOPEDIA
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="rounded-sm p-1 text-gray-500 hover:bg-[#e0e0d8] hover:text-black transition-colors cursor-pointer"
            id="close-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Form */}
        <div className="flex-1 overflow-y-auto py-6 pr-1">
          {!currentUser ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="rounded-sm bg-white p-4 border border-[#e0e0d8] flex items-center justify-center mb-6">
                <ShieldCheck className="h-8 w-8 text-[#111111]" />
              </div>
              <h3 className="font-sans text-base font-bold text-[#1a1a1a] tracking-tight">Account Required</h3>
              <p className="mt-2 text-xs text-gray-500 max-w-sm leading-relaxed font-sans">
                To maintain global directory standards and prevent spam, contributors must authenticate with a Google account to submit and auto-compile startup profiles.
              </p>
              <div className="mt-8 space-y-4 w-full max-w-xs mx-auto">
                <div className="flex flex-col gap-2 text-left border border-[#e0e0d8] rounded-sm p-3.5 bg-white">
                  <div className="flex items-center gap-2 text-xs text-gray-600 font-medium">
                    <CheckSquare className="h-3.5 w-3.5 text-[#111111] shrink-0" />
                    <span>Compile & publish directory profiles</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-600 font-medium">
                    <CheckSquare className="h-3.5 w-3.5 text-[#111111] shrink-0" />
                    <span>Track contributor updates and citations</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-600 font-medium">
                    <CheckSquare className="h-3.5 w-3.5 text-[#111111] shrink-0" />
                    <span>Permit owner deletion controls</span>
                  </div>
                </div>
                <button
                  onClick={onSignIn}
                  className="w-full flex items-center justify-center gap-2 rounded-sm bg-black py-3 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all cursor-pointer"
                >
                  <Key className="h-4 w-4 text-white" />
                  AUTHENTICATE WITH GOOGLE
                </button>
              </div>
            </div>
          ) : isLoading ? (
            <div className="flex h-full flex-col p-2 space-y-5">
              {/* Spinning/progress indicator */}
              <div className="flex items-center justify-between border border-[#e0e0d8] bg-white p-4 rounded-sm shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="relative flex items-center justify-center">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-100 border-t-[#111111]"></div>
                    <Sparkles className="h-4 w-4 text-[#111111] absolute" />
                  </div>
                  <div className="text-left">
                    <h4 className="font-sans text-sm font-bold text-[#1a1a1a] tracking-tight">{progressStage}</h4>
                    <p className="text-[10px] text-gray-500 font-mono tracking-wide">MULTIPLE AGENTS GENERATING PROFILE</p>
                  </div>
                </div>
                <div className="font-mono text-base font-bold text-[#111111]">
                  {progressPercent}%
                </div>
              </div>

              {/* Progress Bar Container */}
              <div className="w-full h-1.5 bg-[#e0e0d8] rounded-full overflow-hidden">
                <div 
                  className="h-full bg-black transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Live Workspace Terminal Stream */}
              <div className="flex-1 flex flex-col min-h-[300px] max-h-[480px] bg-[#1a1a1c] border border-black rounded-sm shadow-inner text-left font-mono text-[11px] leading-relaxed p-4 text-gray-300">
                <div className="border-b border-[#3a3a3c] pb-2 mb-3 flex items-center justify-between shrink-0">
                  <span className="text-gray-400 text-[10px] font-bold tracking-wider select-none uppercase">📡 LIVE AGENT TELEMETRY DEPLOYMENT STRATA</span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 bg-green-500 rounded-full animate-pulse" />
                    <span className="text-[9px] text-[#00ff66] font-bold tracking-widest uppercase">PIPELINE ONLINE</span>
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
                  {progressLogs.length === 0 ? (
                    <div className="text-gray-500 py-10 text-center italic select-none">
                      Awaiting container node allocation...
                    </div>
                  ) : (
                    progressLogs.map((log, index) => {
                      const logType = log.type || "system";
                      const agentName = log.agent || "System";
                      
                      // Style badges dynamically
                      let colorClass = "bg-gray-800 text-gray-400 border-gray-700";
                      if (agentName.includes("Agent-0")) {
                        colorClass = "bg-[#3e1d1d] text-[#ff6666] border-[#5e2d2d]";
                      } else if (agentName.includes("Agent-1")) {
                        colorClass = "bg-[#1d2e3e] text-[#66b3ff] border-[#2d455e]";
                      } else if (agentName.includes("Agent-2")) {
                        colorClass = "bg-[#1d3e1d] text-[#66ff66] border-[#2d5e2d]";
                      } else if (agentName.includes("Agent-3")) {
                        colorClass = "bg-[#2e1d3e] text-[#b366ff] border-[#452d5e]";
                      } else if (agentName.includes("Agent-4")) {
                        colorClass = "bg-[#3d331d] text-[#ffcc66] border-[#5c4a2d]";
                      } else if (agentName.includes("System") || agentName.includes("Orchestrator")) {
                        colorClass = "bg-gray-800 text-slate-300 border-gray-750";
                      }

                      return (
                        <div key={index} className="border border-transparent hover:border-[#2a2a2c] hover:bg-[#222224]/30 p-1 rounded-sm transition-all animate-fade-in">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] text-gray-500 whitespace-nowrap">
                              {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString()}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-sm border text-[9px] font-bold tracking-wide uppercase select-none ${colorClass}`}>
                              {agentName}
                            </span>
                          </div>
                          <p className="text-gray-200 pl-1 whitespace-pre-wrap leading-relaxed select-all">
                            {log.message}
                          </p>
                        </div>
                      );
                    })
                  )}
                  <div ref={logsEndRef} />
                </div>
              </div>

              {/* Explainer / Warning Line */}
              <div className="text-[10px] text-gray-400 font-sans tracking-wide leading-relaxed text-center py-1">
                Gemini Multi-Agent orchestrator is performing deep web search validation, economic sandbox models, investment debates, and editorial synthesis. Average completion: 15-20 seconds.
              </div>
            </div>
          ) : needsClarification ? (
            <div className="space-y-6 text-left" id="clarification-container">
              <div className="rounded-sm border border-[#e0e0d8] bg-white p-4">
                <div className="flex gap-2.5">
                  <AlertCircle className="h-5 w-5 text-[#111111] shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold text-[#1a1a1a] uppercase tracking-wider">Scarce Internet Facts Found</h3>
                    <p className="mt-1.5 text-xs text-gray-600 leading-relaxed font-sans">
                      Our Fact Finder agent found scarce public search traces for <strong>{name}</strong>.
                      To construct a fully authentic, investment-grade profile and prevent automated hallucinations, please answer one or more questions, or skip to compile with sparse/general data.
                    </p>
                  </div>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-sm border border-red-200 bg-red-50 p-3 text-xs text-red-800 font-mono">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <span className="font-bold">Submission Error:</span> {error}
                  </div>
                </div>
              )}

              <form onSubmit={(e) => handleSubmit(e, true, false)} className="space-y-5">
                <div className="max-h-[320px] overflow-y-auto pr-1 space-y-4">
                  {questions.map((q, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <label className="text-[11px] font-mono font-bold text-gray-700 block select-none uppercase tracking-wide">
                        {q}
                      </label>
                      <textarea
                        rows={3}
                        value={answers[q] || ""}
                        onChange={(e) => setAnswers(prev => ({ ...prev, [q]: e.target.value }))}
                        placeholder="Type any verified names, stats, or information here..."
                        className="w-full rounded-sm border border-[#e0e0d8] bg-white p-2.5 text-xs text-[#1a1a1a] placeholder-gray-405 outline-none focus:border-black transition-all resize-none font-sans"
                      />
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-[#e0e0d8] flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => handleSubmit(e, false, true)}
                    className="flex-1 rounded-sm border border-[#e0e0d8] bg-white py-2.5 text-xs font-mono font-semibold tracking-wider text-gray-600 hover:bg-gray-100 transition-all cursor-pointer"
                  >
                    SKIP QUESTIONNAIRE
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-sm bg-black py-2.5 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    SUBMIT ANSWERS
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={(e) => handleSubmit(e, false, false)} className="space-y-6">
              {error && (
                <div className="flex items-start gap-2 rounded-sm border border-red-200 bg-red-50 p-3 text-xs text-red-800 font-mono">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <span className="font-bold">Submission Error:</span> {error}
                  </div>
                </div>
              )}

              {/* Startup Name */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">
                  Startup Name <span className="text-[#111111]">*</span>
                </label>
                <div className="relative">
                  <Briefcase className="absolute top-3 left-3 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. Stripe, OpenAI, AcmeLabs"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-sm border border-[#e0e0d8] bg-white py-2.5 pl-9 pr-3 text-sm text-[#1a1a1a] placeholder-gray-400 outline-none focus:border-black transition-all font-sans"
                  />
                </div>
              </div>

              {/* Sector Selection */}
              <div className="space-y-2.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">
                  Sector / Industry <span className="text-[#111111]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AI & Machine Learning, DevTools, FinTech"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2 text-sm text-[#1a1a1a] placeholder-gray-400 outline-none focus:border-black transition-all font-sans"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {POPULAR_INDUSTRIES.map((ind) => (
                    <button
                      key={ind}
                      type="button"
                      onClick={() => setIndustry(ind)}
                      className={`rounded-sm px-2.5 py-1 text-[10px] font-mono border transition-all cursor-pointer ${
                        industry === ind
                          ? "bg-black border-black text-white font-bold"
                          : "bg-white border-[#e0e0d8] text-gray-650 hover:bg-gray-100"
                      }`}
                    >
                      {ind}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Info Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700">
                    Info Box / Details <span className="text-gray-400 font-normal font-sans">(Optional)</span>
                  </label>
                  <span className="text-[9px] font-mono text-gray-400">
                    {elevatorPitch.length} characters
                  </span>
                </div>
                <textarea
                  rows={6}
                  placeholder="Tell us what they do, who they serve, or any initial notes. If left blank, Gemini will automatically research or brainstorm realistic corporate details, competitors, funding stats, and timeline events for you."
                  value={elevatorPitch}
                  onChange={(e) => setElevatorPitch(e.target.value)}
                  className="w-full rounded-sm border border-[#e0e0d8] bg-white p-3 text-sm text-[#1a1a1a] placeholder-gray-400 outline-none focus:border-black transition-all resize-none font-sans"
                />
              </div>

              {/* Action Button */}
              <div className="pt-6 border-t border-[#e0e0d8] flex gap-3.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-sm border border-[#e0e0d8] bg-white py-3 text-xs font-mono font-bold tracking-wider text-gray-600 hover:bg-gray-100 active:scale-95 transition-all duration-200 cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-sm bg-black py-3 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  COMPILE ENTRY
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
