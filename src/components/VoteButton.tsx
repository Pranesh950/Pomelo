import { ArrowUp } from "lucide-react";

// The board, the homepage leaderboard and a launch's own page all render the
// same control so a product's vote looks and behaves identically everywhere.
export default function VoteButton({ label, count, hasVoted, onVote, large = false }: { label: string; count: number; hasVoted: boolean; onVote: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={onVote}
      aria-pressed={hasVoted}
      aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${label}`}
      className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border transition-all duration-150 active:translate-y-[2px] active:shadow-none ${large ? "min-w-[76px] px-4 py-3" : "min-w-[60px] px-3 py-2.5"} ${hasVoted ? "border-[#e6c45c] bg-[#ffd43b] text-black shadow-[2px_2px_0_#e5e5dc]" : "border-[#dcdcd3] bg-white text-gray-600 shadow-[2px_2px_0_#e5e5dc] hover:-translate-y-0.5 hover:border-[#cfcfc5] hover:shadow-[3px_3px_0_#e5e5dc] hover:text-black"}`}
    >
      <ArrowUp className={`transition-transform group-hover/vote:-translate-y-0.5 ${large ? "h-5 w-5" : "h-4 w-4"}`} />
      <span className={`font-mono font-bold leading-none ${large ? "mt-1 text-lg" : "mt-1 text-sm"}`}>{count}</span>
      {large && <span className="mt-1.5 text-[9px] font-mono font-bold uppercase tracking-widest">{hasVoted ? "voted" : "upvote"}</span>}
    </button>
  );
}
