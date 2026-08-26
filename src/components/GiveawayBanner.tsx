import { ArrowRight, Gift, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export default function GiveawayBanner() {
  return (
    <div className="w-full border-b-2 border-black bg-black text-white shadow-[0_4px_0_0_rgba(138,100,31,0.35)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-2 px-3 py-3 text-center sm:flex-row sm:gap-3 sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#d6a83f] px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-wider text-black">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Limited time
        </div>
        <p className="flex items-center gap-1.5 text-xs font-mono font-black uppercase tracking-wide sm:text-sm">
          <Gift className="h-4 w-4 shrink-0 text-[#d6a83f]" aria-hidden="true" />
          <span>Get lifetime Pro free</span>
        </p>
        <span className="hidden text-xs text-gray-300 sm:inline">API access · export PDF/CSV · no ads</span>
        <Link
          to="/giveaway"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-[#d6a83f] px-3 py-1.5 text-[10px] font-mono font-black uppercase tracking-wide text-black transition-colors hover:bg-[#f0c968] sm:text-xs"
        >
          Claim yours
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
