import { useState, useEffect } from "react";
import { Search, ArrowUp, Sparkles, BookOpen, Clock, AlertCircle, RefreshCw, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Startup } from "./types";
import StartupCard from "./components/StartupCard";
import StartupArticle from "./components/StartupArticle";
import SubmissionForm from "./components/SubmissionForm";

import { auth, db, googleProvider, handleFirestoreError, OperationType } from "./firebase";
import { onAuthStateChanged, signInWithPopup, signOut, User } from "firebase/auth";
import { collection, onSnapshot, query, orderBy, doc, deleteDoc } from "firebase/firestore";

// Helper to filter Cognition, Strip, and duplicate Solugen entries in real-time
function processStartupsList(rawList: Startup[]): Startup[] {
  if (!Array.isArray(rawList)) return [];

  // 1. Remove cognition and strip
  const filtered = rawList.filter((s) => {
    const nameLower = (s.name || "").toLowerCase();
    const idLower = (s.id || "").toLowerCase();
    const isCognition = nameLower.includes("cognition") || idLower.includes("cognition");
    const isStrip = nameLower.includes("strip") || idLower.includes("strip");
    return !isCognition && !isStrip;
  });

  // 2. Deduplicate solugen (case-insensitive)
  const solugenItems = filtered.filter((s) => (s.name || "").toLowerCase().trim() === "solugen");
  if (solugenItems.length <= 1) {
    return filtered;
  }

  // Find the best Solugen copy to keep (prefer the one with id 'solugen')
  const keepItem = solugenItems.find((s) => s.id === "solugen") || solugenItems[0];
  return filtered.filter((s) => {
    const nameLower = (s.name || "").toLowerCase().trim();
    if (nameLower === "solugen") {
      return s.id === keepItem.id;
    }
    return true;
  });
}

const RECOGNIZED_CATEGORIES = [
  "All",
  "AI & Machine Learning",
  "Robotics & Automation",
  "Biotech & Life Sciences",
  "Quantum Computing",
  "CleanTech & Climate",
  "DevTools & SaaS",
  "FinTech",
  "Cybersecurity"
];

export default function App() {
  const [startups, setStartups] = useState<Startup[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedStartupId, setSelectedStartupId] = useState<string | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill startup name if they click to submit straight from a searched non-existent name
  const [prefilledSubName, setPrefilledSubName] = useState("");

  // Firebase auth state tracking
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isPurging, setIsPurging] = useState(false);

  const userEmail = currentUser?.email?.toLowerCase().trim();
  const isAuthorisedEditor = userEmail === "pranesh.shivaraj.k@gmail.com";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError("Sign in failed: " + err.message);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setSelectedStartupId(null);
    } catch (err: any) {
      setError("Sign out failed: " + err.message);
    }
  };

  // Load startups in real-time on mount
  useEffect(() => {
    setIsLoading(true);
    const q = query(collection(db, "startups"), orderBy("lastUpdated", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Startup[] = [];
      snapshot.forEach((docSnapshot) => {
        list.push({ ...docSnapshot.data() } as Startup);
      });
      // Filter out cognition, strip, and duplicate solugens in real-time
      setStartups(processStartupsList(list));
      setIsLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, "startups");
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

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
    
    // Category check
    const matchesCategory = selectedCategory === "All" || 
      startup.industry.toLowerCase().includes(selectedCategory.toLowerCase()) ||
      (selectedCategory === "Biotech & Life Sciences" && (startup.industry.toLowerCase().includes("biotech") || startup.industry.toLowerCase().includes("life sci") || startup.industry.toLowerCase().includes("science"))) ||
      (selectedCategory === "Robotics & Automation" && (startup.industry.toLowerCase().includes("robot") || startup.industry.toLowerCase().includes("automat"))) ||
      (selectedCategory === "CleanTech & Climate" && (startup.industry.toLowerCase().includes("clean") || startup.industry.toLowerCase().includes("climat") || startup.industry.toLowerCase().includes("energy"))) ||
      (selectedCategory === "AI & Machine Learning" && (startup.industry.toLowerCase().includes("ai") || startup.industry.toLowerCase().includes("machine") || startup.industry.toLowerCase().includes("intelligence") || startup.industry.toLowerCase().includes("learning")));

    if (!matchesCategory) return false;
    if (!query) return true;

    return (
      startup.name.toLowerCase().includes(query) ||
      startup.industry.toLowerCase().includes(query) ||
      startup.tagline.toLowerCase().includes(query) ||
      startup.elevatorPitch.toLowerCase().includes(query)
    );
  });

  const handleCreateSuccess = (newStartup: Startup) => {
    setStartups((prev) => [newStartup, ...prev]);
    setIsSubmitOpen(false);
    // Automatically transition to see the newly generated gorgeous article right away!
    setSelectedStartupId(newStartup.id);
  };

  const handleRefineSuccess = (updatedStartup: Startup) => {
    setStartups((prev) =>
      prev.map((s) => (s.id === updatedStartup.id ? updatedStartup : s))
    );
  };

  const handleDeleteSuccess = (id: string) => {
    setStartups((prev) => prev.filter((s) => s.id !== id));
    setSelectedStartupId(null);
  };

  const handlePurgeAll = async () => {
    if (!window.confirm("ARE YOU ABSOLUTELY SURE YOU WANT TO PERMANENTLY DELETE ALL ARTICLES FROM THE DATABASE? This cannot be undone.")) {
      return;
    }
    
    setIsPurging(true);
    setError(null);
    try {
      const dbPromises = startups.map(async (startup) => {
        const startupRef = doc(db, "startups", startup.id);
        await deleteDoc(startupRef);
      });
      await Promise.all(dbPromises);
      setSelectedStartupId(null);
    } catch (err: any) {
      setError("Failed to purge articles: " + (err.message || err));
    } finally {
      setIsPurging(false);
    }
  };

  // Safe fetch single startup by ID
  const selectedStartup = startups.find((s) => s.id === selectedStartupId);

  return (
    <div className="min-h-screen bg-[#f6f6ef] pb-16 text-[#1a1a1a]">
      
      {/* Dynamic Top Authentication Navigation Bar (Minimalist Light Theme Style) */}
      <div className="w-full bg-white sticky top-0 z-40 border-b border-[#e0e0d8] h-11 flex items-center">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          {selectedStartupId !== null ? (
            <button 
              onClick={() => {
                setSelectedStartupId(null);
                setSearchQuery("");
              }}
              className="font-sans font-bold tracking-tight text-sm text-[#1a1a1a] hover:opacity-85 focus:outline-none cursor-pointer flex items-center gap-1.5"
            >
              <span className="font-black text-[#1a1a1a]">StartupWiki</span>
            </button>
          ) : (
            <div />
          )}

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
                onClick={handleSignIn}
                className="hover:underline cursor-pointer font-bold uppercase tracking-wider text-[10px] text-gray-700"
              >
                login
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Outer Layout Grid Container */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        
        {/* VIEW 1: Detailed Startup Wiki Article */}
        {selectedStartup ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.2 }}
          >
            <StartupArticle
              startup={selectedStartup}
              onBack={() => {
                setSelectedStartupId(null);
                setSearchQuery(""); // clean state
              }}
              onDelete={handleDeleteSuccess}
              onUpdate={handleRefineSuccess}
            />
          </motion.div>
        ) : (
          
          /* VIEW 2: Interactive Directory Grid and Search */
          <div className="flex flex-col items-center pt-12 md:pt-20">
            
            {/* Elegant Header Pairings */}
            <header className="text-center select-none mb-8">
              <h1 className="font-sans text-4xl font-black tracking-tight text-black md:text-5xl leading-none">
                StartupWiki
              </h1>
              <p className="mt-2 text-[10px] tracking-widest font-mono text-gray-500 uppercase">
                THE COMMUNITY RESEARCH DIRECTORY OF GLOBAL VENTURES
              </p>
            </header>

            {/* Flat styled Search Input Bar */}
            <div className="relative mx-auto w-full max-w-xl px-4">
              <div className="relative flex items-center bg-white border border-[#e0e0d8] focus-within:border-black rounded-sm shadow-none transition-all">
                <Search className="absolute left-4 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search startup name, industry, pitch details..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent py-3 pl-11 pr-14 text-sm text-gray-950 outline-none"
                  id="main-search-input"
                />
                <button
                  onClick={() => {
                    const matched = filteredStartups[0];
                    if (matched) {
                      setSelectedStartupId(matched.id);
                    } else if (searchQuery.trim().length > 0) {
                      // Prefill and open submission form
                      setIsSubmitOpen(true);
                    }
                  }}
                  className="absolute right-2 px-3 py-1.5 bg-black/5 text-black hover:bg-black hover:text-white rounded-sm text-xs font-mono font-bold transition-all"
                  title={searchQuery ? "Go to startup or open form" : "Submit startup"}
                >
                  GO
                </button>
              </div>
            </div>

            {/* Submit Startup Button */}
            <div className="mt-8 flex justify-center text-center">
              <button
                onClick={() => {
                  setPrefilledSubName("");
                  setIsSubmitOpen(true);
                }}
                className="group flex items-center justify-center rounded-sm border border-[#e0e0d8] bg-white px-6 py-2.5 text-xs font-mono font-bold tracking-wider text-black hover:border-black hover:bg-[#f6f6ef] active:scale-[0.98] transition-all cursor-pointer"
                id="submit-startup-outline-btn"
              >
                <span>+ SUBMIT STARTUP ENTRY</span>
              </button>
            </div>

            {/* Category Filter Pills */}
            <div className="mt-8 flex flex-wrap justify-center gap-2 px-4 max-w-4xl mx-auto">
              {RECOGNIZED_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-[10px] font-mono tracking-wider uppercase font-bold transition-all border cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-black border-black text-white hover:bg-neutral-800"
                      : "bg-[#f6f6ef]/85 hover:bg-[#f6f6ef] border-[#e0e0d8] text-gray-500 hover:text-black hover:border-gray-400"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Error alerts */}
            {error && (
              <div className="mt-8 flex items-center gap-2 rounded-sm border border-red-250 bg-red-50 p-4 text-xs text-red-800 font-mono">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>SERVER ERROR DETAILS: {error}</span>
              </div>
            )}

            {/* Grid display section */}
            <div className="w-full mt-16 border-t border-[#e0e0d8] pt-12">
              <div className="flex flex-col items-center justify-center gap-2 mb-8">
                <h3 className="font-mono text-[10px] tracking-widest text-gray-500 text-center uppercase">
                  CURRENT CATALOGUE ({filteredStartups.length} ARTICLES)
                </h3>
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

              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400">
                  <RefreshCw className="h-5 w-5 animate-spin mb-3 text-black" />
                  <p className="text-xs font-mono">RETRIEVING FROM DIRECTORY ARCHIVES...</p>
                </div>
              ) : filteredStartups.length > 0 ? (
                <motion.div
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: { opacity: 0 },
                    visible: {
                      opacity: 1,
                      transition: { staggerChildren: 0.05 }
                    }
                  }}
                  className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
                  id="startup-grid"
                >
                  {filteredStartups.map((startup) => (
                    <motion.div
                      key={startup.id}
                      variants={{
                        hidden: { opacity: 0, y: 10 },
                        visible: { opacity: 1, y: 0 }
                      }}
                    >
                      <StartupCard
                        startup={startup}
                        onClick={() => setSelectedStartupId(startup.id)}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              ) : (
                /* EMPTY STATE / SMART RECOMMENDATION PANEL */
                <div className="mx-auto max-w-md rounded-sm border border-[#e0e0d8] bg-white p-8 text-center" id="empty-state-card">
                  <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
                    <BookOpen className="h-4 w-4 text-gray-400" />
                  </div>
                  
                  {searchQuery ? (
                    <div>
                      <h4 className="font-sans font-bold text-sm text-gray-900">
                        No matches found for "{searchQuery}"
                      </h4>
                      <p className="mt-1.5 text-xs text-gray-500 leading-relaxed font-sans">
                        Be the wiki contributor who profiles this venture! Submit a short pitch and our editor will draft a comprehensive article.
                      </p>
                      <button
                        onClick={() => {
                          setPrefilledSubName(searchQuery);
                          setIsSubmitOpen(true);
                        }}
                        className="mt-5 rounded-sm bg-black hover:bg-gray-900 px-5 py-2.5 text-xs font-mono font-semibold tracking-wider text-white active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
                      >
                        COMPILE "{searchQuery.toUpperCase()}"
                      </button>
                    </div>
                  ) : (
                    <div>
                      <h4 className="font-sans font-semibold text-sm text-gray-900">
                        Wiki is Empty
                      </h4>
                      <p className="mt-1.5 text-xs text-[#1a1a1a] leading-relaxed font-sans">
                        There are currently no startup profiles listed in global directory. Be the founding writer to submit an entry!
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        )}

      </div>

      {/* Slide-over Overlay form drawer */}
      <AnimatePresence>
        {isSubmitOpen && (
          <SubmissionForm
            // Pre-fill startup name if they typed in search query and hit Compile
            prefilledName={prefilledSubName}
            currentUser={currentUser}
            onSignIn={handleSignIn}
            onClose={() => setIsSubmitOpen(false)}
            onSubmitSuccess={handleCreateSuccess}
          />
        )}
      </AnimatePresence>
      
    </div>
  );
}
