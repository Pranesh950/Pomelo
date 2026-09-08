import { useState, useEffect, type MouseEvent } from "react";
import { Startup } from "../types";
import { Calendar, MapPin, ArrowRight, Star } from "lucide-react";
import { auth } from "../firebase";

interface StartupCardProps {
  startup: Startup;
  onClick: () => void;
}

// Function to resolve deterministic high-fidelity visual cards images matching industries
export function getStartupImage(startup: Startup) {
  const seed = encodeURIComponent((startup.name || "startup").toLowerCase().trim());
  const ind = (startup.industry || "").toLowerCase().trim();
  
  if (ind.includes("robotic") || ind.includes("automation") || ind.includes("drone") || ind.includes("hardware") || ind.includes("haptic") || ind.includes("sensor")) {
    return "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=600&q=80"; // robotics arm
  }
  if (ind.includes("bio") || ind.includes("health") || ind.includes("therapeut") || ind.includes("climat") || ind.includes("clean") || ind.includes("green") || ind.includes("synthetic") || ind.includes("life") || ind.includes("science")) {
    return "https://images.unsplash.com/photo-1532187863486-abf9d39d66e8?auto=format&fit=crop&w=600&q=80"; // science lab
  }
  if (ind.includes("finance") || ind.includes("capital") || ind.includes("pay") || ind.includes("ledger") || ind.includes("checkout") || ind.includes("bank") || ind.includes("blockchain") || ind.includes("fintech")) {
    return "https://images.unsplash.com/photo-1642543492481-44e81e3914a7?auto=format&fit=crop&w=600&q=80"; // abstract fintech digital blocks
  }
  if (ind.includes("ai") || ind.includes("artificial") || ind.includes("machine") || ind.includes("learning") || ind.includes("intellig") || ind.includes("nlp") || ind.includes("llm") || ind.includes("generative")) {
    return "https://images.unsplash.com/photo-1677442136019-21780efad99a?auto=format&fit=crop&w=600&q=80"; // ai abstract structure
  }
  if (ind.includes("software") || ind.includes("cloud") || ind.includes("code") || ind.includes("developer") || ind.includes("infra") || ind.includes("database") || ind.includes("devtools") || ind.includes("saas")) {
    return "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=600&q=80"; // clean developer lines code
  }
  if (ind.includes("space") || ind.includes("aero") || ind.includes("satell") || ind.includes("orbit")) {
    return "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=80"; // deep blue space satellite/nebula
  }
  if (ind.includes("cyber") || ind.includes("security") || ind.includes("shield") || ind.includes("cryptograph")) {
    return "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=600&q=80"; // cybersecurity technology server wires
  }
  if (ind.includes("logistic") || ind.includes("supply") || ind.includes("chain") || ind.includes("ship") || ind.includes("warehouse")) {
    return "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=80"; // logistics warehouse distribution
  }
  // Generic tech/business seed
  return `https://picsum.photos/seed/${seed}/650/400`;
}

export default function StartupCard({ startup, onClick }: StartupCardProps) {
  const [starred, setStarred] = useState(false);
  const [starCount, setStarCount] = useState(0);
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();

  useEffect(() => {
    if (!userEmail) return;
    fetch(`/api/startups/${startup.id}/star?email=${userEmail}`)
      .then(res => res.json())
      .then(data => {
        setStarred(data.starred);
        setStarCount(data.starCount);
      })
      .catch(() => {});
  }, [startup.id, userEmail]);

  const handleStar = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!userEmail) return;
    try {
      const res = await fetch(`/api/startups/${startup.id}/star`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail })
      });
      const data = await res.json();
      setStarred(data.starred);
      setStarCount(data.starCount);
    } catch {}
  };

  // Truncate pitch to 120 characters for clean grid layout
  const truncatedPitch = startup.elevatorPitch.length > 130
    ? startup.elevatorPitch.substring(0, 120) + "..."
    : startup.elevatorPitch;

  return (
    <div
      onClick={onClick}
      className="group relative flex flex-col justify-between overflow-hidden rounded-sm border-2 border-[#e0e0d8] bg-white p-5 cursor-pointer hover:border-black hover:shadow-[4px_4px_0_#000] transition-all duration-200"
      id={`startup-card-${startup.id}`}
    >
      <div>
        {/* Company Picture Banner above company name */}
        <div className="relative h-36 w-full overflow-hidden rounded-sm bg-neutral-100 border-2 border-neutral-200/40 mb-4">
          {startup.bannerImage ? (
            <img
              src={startup.bannerImage}
              alt={startup.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-neutral-100 to-neutral-200" />
          )}
          {/* Industry badge floating on top right of the picture */}
          {userEmail && (
            <button
              onClick={handleStar}
              className="absolute top-2 left-2 flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-mono transition-all bg-black/40 backdrop-blur-xs hover:bg-black/60 z-10"
            >
              <Star className={`h-3 w-3 ${starred ? "fill-amber-400 text-amber-400" : "text-white/80"}`} />
              <span className="text-[10px] text-white/90 font-medium">{starCount}</span>
            </button>
          )}
          {startup.logoImage && (
            <span className="absolute top-2 left-2 rounded-sm w-8 h-8 overflow-hidden border border-white/50 shadow-xs" style={userEmail ? { left: '36px' } : {}}>
              <img src={startup.logoImage} alt="" className="w-full h-full object-cover" />
            </span>
          )}
          <span className="absolute top-2 right-2 rounded-sm bg-black/75 backdrop-blur-xs px-2 py-0.5 text-[9px] font-mono font-medium text-white uppercase tracking-widest">
            {startup.industry}
          </span>
        </div>

        {/* Title and Tagline */}
        <div className="mt-2">
          <h3 className="font-sans text-base font-bold tracking-tight text-gray-900 group-hover:text-black flex items-center gap-1.5 transition-colors">
            {startup.name}
            <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 text-[#111111]" />
          </h3>
          <p className="mt-1 font-sans text-xs text-gray-400 font-medium leading-relaxed">
            {startup.tagline}
          </p>
        </div>

        {/* Truncated elevator pitch */}
        <p className="mt-3 text-xs text-gray-650 leading-relaxed font-sans">
          {truncatedPitch}
        </p>
      </div>

      {/* Card Footer Details */}
      <div className="mt-5 pt-3 border-t border-[#f0f0e8] flex items-center justify-between text-[9px] font-mono text-gray-400 uppercase tracking-wider">
        <span className="flex items-center gap-1">
          <MapPin className="h-3 w-3 shrink-0 text-gray-450" />
          {startup.location}
        </span>
        <span className="flex items-center gap-1">
          <Calendar className="h-3 w-3 shrink-0 text-gray-450" />
          EST. {startup.foundedYear}
        </span>
      </div>
    </div>
  );
}
