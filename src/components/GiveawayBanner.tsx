import { ArrowRight, Gift, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export default function GiveawayBanner() {
  return (
    <div className="w-full border-b border-[#d8c9a8] bg-[#f1eadb] text-[#211d16] shadow-[0_3px_0_0_rgba(216,201,168,0.45)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-2 px-3 py-3 text-center sm:flex-row sm:gap-3 sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#c7ad77] bg-[#e6d8b9] px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-wider text-[#5f4518]">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Limited time
        </div>
        <p className="flex items-center gap-1.5 text-xs font-mono font-black uppercase tracking-wide sm:text-sm">
          <Gift className="h-4 w-4 shrink-0 text-[#8a641f]" aria-hidden="true" />
          <span>Get lifetime Pro free</span>
        </p>
        <span className="hidden text-xs text-[#665d4d] sm:inline">API access · export PDF/CSV · no ads</span>
        <Link
          to="/giveaway"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-[#8a641f] px-3 py-1.5 text-[10px] font-mono font-black uppercase tracking-wide text-white transition-colors hover:bg-[#705018] sm:text-xs"
        >
          Claim yours
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
