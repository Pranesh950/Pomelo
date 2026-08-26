import { Gift } from "lucide-react";
import { Link } from "react-router-dom";

export default function GiveawayBanner() {
  return (
    <div className="w-full border-b border-[#e0e0d8] bg-[#f6f6ef] text-black">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center gap-2 px-3 py-2 text-center sm:px-6 lg:px-8">
        <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p className="text-[10px] font-mono font-bold uppercase tracking-wide sm:text-xs">
          We are giving away lifetime Pro subscriptions for a limited time.
        </p>
        <Link
          to="/giveaway"
          className="shrink-0 text-[10px] font-mono font-bold uppercase tracking-wide underline underline-offset-2 hover:no-underline sm:text-xs"
        >
          Find out how <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}
