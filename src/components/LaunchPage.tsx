import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowUp, CalendarDays, Check, Clock, ExternalLink, Link2, Mail, Plus, Rocket, TrendingUp, Trophy } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LaunchRecord } from "../types";
import { auth } from "../firebase";
import CommentSection from "./CommentSection";

interface LaunchProduct {
  id: string;
  name: string;
  pitch: string;
  image?: string;
  category: string;
  maker: string;
  websiteUrl: string;
  launchDate: string;
  launchUntil: string;
  votes: number;
  internalHref?: string;
}

interface LaunchPageProps {
  launches: LaunchRecord[];
}

const VOTES_KEY = "startupwiki:launchVotes:v1";

function timeOf(value?: string) {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
}

function dateLabel(value?: string) {
  if (!value) return "Recently launched";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Whole days remaining in a launch's one-week window. 0 means it ends today;
// returns null when the window is missing or already over.
function daysLeft(until?: string): number | null {
  const time = timeOf(until);
  if (!time || time <= Date.now()) return null;
  return Math.floor((time - Date.now()) / 86_400_000);
}

function daysLeftLabel(days: number): string {
  if (days <= 0) return "Last day";
  return days === 1 ? "1 day left" : `${days} days left`;
}

// The board only ever shows launches that were actually submitted and are still
// within their one-week window — never directory companies backfilled as filler.
function toProducts(launches: LaunchRecord[]): LaunchProduct[] {
  return launches
    .filter((launch) => timeOf(launch.launchUntil) > Date.now())
    .map((launch) => ({
      id: `launch-${launch.id}`,
      name: launch.name,
      pitch: launch.tagline || launch.about,
      image: launch.gallery[launch.mainImageIndex] || launch.gallery[0] || launch.logoUrl,
      category: launch.category,
      maker: "Independent maker",
      websiteUrl: launch.websiteUrl,
      launchDate: launch.launchDate,
      launchUntil: launch.launchUntil,
      votes: launch.votes || 0,
    }));
}

function useVotes() {
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(VOTES_KEY) || "{}");
      setVotes(stored.votes || {});
      setVoted(stored.voted || {});
    } catch { /* localStorage may be disabled */ }
  }, []);

  const vote = (id: string) => {
    if (voted[id]) return;
    const nextVotes = { ...votes, [id]: (votes[id] || 0) + 1 };
    const nextVoted = { ...voted, [id]: true };
    setVotes(nextVotes);
    setVoted(nextVoted);
    try { localStorage.setItem(VOTES_KEY, JSON.stringify({ votes: nextVotes, voted: nextVoted })); } catch { /* session-only vote */ }
  };

  return { votes: votes as Record<string, number>, voted: voted as Record<string, boolean>, vote };
}

function VoteButton({ product, count, hasVoted, onVote, large = false }: { product: LaunchProduct; count: number; hasVoted: boolean; onVote: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={onVote}
      aria-pressed={hasVoted}
      aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${product.name}`}
      className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border transition-all duration-150 active:translate-y-[2px] active:shadow-none ${large ? "min-w-[76px] px-4 py-3" : "min-w-[60px] px-3 py-2.5"} ${hasVoted ? "border-[#e6c45c] bg-[#ffd43b] text-black shadow-[2px_2px_0_#e5e5dc]" : "border-[#dcdcd3] bg-white text-gray-600 shadow-[2px_2px_0_#e5e5dc] hover:-translate-y-0.5 hover:border-[#cfcfc5] hover:shadow-[3px_3px_0_#e5e5dc] hover:text-black"}`}
    >
      <ArrowUp className={`transition-transform group-hover/vote:-translate-y-0.5 ${large ? "h-5 w-5" : "h-4 w-4"}`} />
      <span className={`font-mono font-bold leading-none ${large ? "mt-1 text-lg" : "mt-1 text-sm"}`}>{count}</span>
      {large && <span className="mt-1.5 text-[9px] font-mono font-bold uppercase tracking-widest">{hasVoted ? "voted" : "upvote"}</span>}
    </button>
  );
}

function ProductImage({ product, large = false }: { product: LaunchProduct; large?: boolean }) {
  const fallbackLetter = (product.name || "?").charAt(0).toUpperCase();
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-sm border border-[#e0e0d8] bg-[#f2f2ec] ${large ? "h-56 sm:h-72" : "h-16 w-16 sm:h-[88px] sm:w-[88px]"}`}>
      {product.image
        ? <img src={product.image} alt={`${product.name} preview`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        : <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]"><span className={large ? "text-5xl font-black text-gray-400" : "text-2xl font-black text-gray-400"}>{fallbackLetter}</span></div>}
      {large && <span className="absolute left-2.5 top-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-sm border border-[#e0e0d8] bg-white px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 shadow-[1px_1px_0_#e5e5dc]">{product.category}</span>}
    </div>
  );
}

function ProductLink({ product, children, className }: { product: LaunchProduct; children: ReactNode; className?: string }) {
  if (product.internalHref) return <Link to={product.internalHref} className={className}>{children}</Link>;
  return <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} className={className}>{children}</a>;
}

// Rank medals replace the old full-height number + emoji strip: a compact
// plate, gold / silver / bronze for the top three and neutral below.
const RANK_PLATE = ["border-[#e6c45c] bg-[#ffd43b]", "border-[#d6d6cd] bg-[#e9e9e2]", "border-[#e0c9a3] bg-[#f4e2c7]"];

function RankMedal({ rank }: { rank: number }) {
  const top = rank <= 3;
  return (
    <div className={`flex w-11 shrink-0 flex-col items-center justify-center border-r sm:w-14 ${top ? RANK_PLATE[rank - 1] : "border-[#e0e0d8] bg-[#fafaf6]"}`}>
      <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-gray-600">rank</span>
      <span className="mt-1 font-mono text-xl font-black leading-none text-black">{String(rank).padStart(2, "0")}</span>
    </div>
  );
}

function LaunchCard({ product, rank, count, hasVoted, onVote }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void }) {
  const isLoggedIn = !!auth.currentUser;
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const realLaunchId = product.id.replace("launch-", "");
  const left = daysLeft(product.launchUntil);
  const isLeader = rank === 1;
  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-sm border bg-white transition-all duration-150 hover:-translate-y-0.5 ${isLeader ? "border-[#e6c45c] shadow-[3px_3px_0_#f0dfae] hover:shadow-[5px_5px_0_#f0dfae]" : "border-[#e0e0d8] shadow-[2px_2px_0_#e5e5dc] hover:border-[#cfcfc5] hover:shadow-[4px_4px_0_#e5e5dc]"}`}>
      <div className="flex items-stretch">
        <RankMedal rank={rank} />
        <ProductLink product={product} className="flex min-w-0 flex-1 gap-3 p-4 sm:gap-5 sm:p-5">
          <ProductImage product={product} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-sans text-[17px] font-bold tracking-tight text-black group-hover:underline sm:text-lg">{product.name}</h3>
              {isLeader && <span className="inline-flex items-center gap-1 rounded-sm border border-[#e6c45c] bg-[#ffd43b] px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-black"><Trophy className="h-2.5 w-2.5" /> Leading</span>}
            </div>
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-gray-600">{product.pitch}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-mono tracking-wide text-gray-500">
              <span className="max-w-[190px] truncate font-semibold text-gray-700">{product.category}</span>
              <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
              <span>{dateLabel(product.launchDate)}</span>
              {left !== null && <>
                <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
                <span className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${left <= 2 ? "border-[#d8c9a8] bg-[#f6efe0] text-[#8a641f]" : "border-[#e0e0d8] bg-[#fafaf6] text-gray-600"}`}>
                  <Clock className="h-3 w-3" /> {daysLeftLabel(left)}
                </span>
              </>}
              <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
              <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5" /> Verified</span>
            </div>
          </div>
        </ProductLink>
        {/* Desktop keeps the vote in its own rail; on mobile the rail has no
            room, so the button moves down into the footer row instead. */}
        <div className="hidden shrink-0 items-center border-l border-[#f0f0ea] px-4 sm:flex">
          <VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-[#f0f0ea] px-4 py-3 sm:px-5">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1"><CommentSection launchId={realLaunchId} isLoggedIn={isLoggedIn} userEmail={userEmail} /></div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="sm:hidden"><VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} /></div>
          <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">Visit site <ExternalLink className="h-3 w-3" /></a>
        </div>
      </div>
    </article>
  );
}

function dayLabel(value?: string) {
  if (!value) return "Earlier";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Earlier";
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfToday - startOfDay) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

// Board list with editorial day stamps (TODAY / YESTERDAY / …) so the stack
// reads like a feed. Ranks stay global across the whole board.
function RankedProducts({ products, votes, voted, vote }: { products: LaunchProduct[]; votes: Record<string, number>; voted: Record<string, boolean>; vote: (id: string) => void }) {
  const perDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      const day = dayLabel(product.launchDate);
      counts.set(day, (counts.get(day) || 0) + 1);
    }
    return counts;
  }, [products]);

  let lastDay = "";
  return (
    <div className="space-y-4">
      {products.map((product, index) => {
        const day = dayLabel(product.launchDate);
        const showStamp = day !== lastDay;
        lastDay = day;
        const dayCount = perDay.get(day) || 0;
        return (
          <div key={product.id} className={showStamp ? "pt-1" : undefined}>
            {showStamp && (
              <div className="mb-3 flex items-center gap-3">
                <span className="rounded-sm bg-black px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-widest text-white">{day}</span>
                <span aria-hidden="true" className="h-px flex-1 bg-[#e0e0d8]" />
                <span className="text-[10px] font-mono uppercase tracking-widest text-gray-400">{dayCount} launch{dayCount === 1 ? "" : "es"}</span>
              </div>
            )}
            <LaunchCard product={product} rank={index + 1} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} />
          </div>
        );
      })}
    </div>
  );
}

const SUBSTACK_URL = "https://startupwiki.substack.com";

// Newsletter promo card shown under the launch board: pitch on the left,
// live Substack subscribe embed on the right (stacks on mobile).
function SubstackPromoCard() {
  return (
    <section className="mt-12" aria-labelledby="substack-promo-heading">
      <div className="grid grid-cols-1 overflow-hidden rounded-sm border border-[#e0e0d8] bg-white shadow-[3px_3px_0_#e5e5dc] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#e5e5dc] md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-center border-b border-[#e0e0d8] bg-[#faf6ec] p-6 sm:p-8 md:border-b-0 md:border-r">
          <p className="flex items-center gap-2 text-[9px] font-mono font-bold uppercase tracking-wider text-[#8a641f]"><Mail className="h-3.5 w-3.5" /> The StartupWiki newsletter</p>
          <h2 id="substack-promo-heading" className="mt-2 font-sans text-xl font-black tracking-tight text-black sm:text-2xl">The build scene, twice a week.</h2>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#665d4d] sm:text-sm">Tuesday&apos;s short brief rounds up cool projects, fresh funding, and the tech news worth knowing. Thursday&apos;s deep dive breaks down an industry with practical tips for founders. Free, no spam, unsubscribe anytime.</p>
          <a href={SUBSTACK_URL} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-4 py-2.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 shadow-[2px_2px_0_#e5e5dc] transition-all duration-150 hover:-translate-y-0.5 hover:border-black hover:text-black hover:shadow-[3px_3px_0_#e5e5dc] active:translate-y-0 active:shadow-none">Check it out on Substack <ArrowRight className="h-3 w-3" /></a>
        </div>
        <div className="flex items-center justify-center bg-white p-5 sm:p-6">
          <iframe
            src="https://startupwiki.substack.com/embed"
            width="480"
            height="320"
            style={{ border: "1px solid #EEE", background: "white" }}
            frameBorder="0"
            scrolling="no"
            title="Subscribe to the StartupWiki newsletter"
            className="block w-full max-w-[480px]"
          />
        </div>
      </div>
    </section>
  );
}

// Compact top-5 leaderboard embedded on the homepage — shares the launch page's
// voting state (same localStorage key) so votes stay consistent across pages.
export function LaunchLeaderboard({ launches }: { launches: LaunchRecord[] }) {
  const products: LaunchProduct[] = useMemo(() => toProducts(launches), [launches]);
  const { votes, voted, vote } = useVotes();
  const top: LaunchProduct[] = useMemo(
    () => [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)).slice(0, 5),
    [products, votes]
  );
  if (top.length === 0) return null;

  return (
    <section className="w-full border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-leaderboard-heading">
      <div className="mx-auto max-w-4xl px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#8a641f]" />
            <h2 id="launch-leaderboard-heading" className="font-mono text-[10px] font-bold tracking-widest text-gray-500 uppercase">Launch leaderboard</h2>
          </div>
          <Link to="/launch" className="text-[11px] font-mono text-gray-400 hover:text-black hover:underline">Full board →</Link>
        </div>
        <div className="space-y-4">
          {top.map((product, index) => (
            <div key={product.id}><LaunchCard product={product} rank={index + 1} count={(product.votes || 0) + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} /></div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LaunchSpotlight({ launches }: { launches: LaunchRecord[] }) {
  const products = useMemo(() => toProducts(launches), [launches]);
  const { votes, voted, vote } = useVotes();
  const topProduct = [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate))[0];
  if (!topProduct) return null;

  return (
    <section className="mt-16 w-full border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-spotlight-heading">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div><p className="mb-2 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Rocket className="h-4 w-4 text-black" /> Launch board</p><h2 id="launch-spotlight-heading" className="font-sans text-2xl font-black tracking-tight text-black">What&apos;s launching now</h2><p className="mt-1.5 text-xs text-gray-500">The top verified product on the StartupWiki launch board.</p></div>
          <Link to="/launch" className="hidden shrink-0 items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] transition-all hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#dcdcd3] hover:border-black hover:text-black active:translate-y-[2px] active:shadow-none sm:inline-flex">See all launches <ArrowRight className="h-3 w-3" /></Link>
        </div>
        <div className="overflow-hidden rounded-sm border border-[#e6c45c] bg-white shadow-[3px_3px_0_#f0dfae] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#f0dfae]">
          <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]"><ProductImage product={topProduct} large /><div className="flex flex-col justify-center p-5 sm:p-7"><div className="flex items-start justify-between gap-4"><ProductLink product={topProduct} className="min-w-0"><span className="inline-flex items-center gap-1.5 rounded-sm border border-[#e6c45c] bg-[#ffd43b] px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-widest text-black"><Trophy className="h-3 w-3" /> #01 Featured launch</span><h3 className="mt-3 font-sans text-2xl font-black tracking-tight text-black hover:underline">{topProduct.name}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{topProduct.pitch}</p></ProductLink><VoteButton product={topProduct} count={topProduct.votes + (votes[topProduct.id] || 0)} hasVoted={!!voted[topProduct.id]} onVote={() => vote(topProduct.id)} large /></div><div className="mt-6 flex flex-wrap items-center gap-3 text-[10px] font-mono uppercase tracking-wider text-gray-500"><span className="rounded-sm border border-[#e0e0d8] bg-[#f6f6ef] px-2 py-1">{topProduct.category}</span><span>{dateLabel(topProduct.launchDate)}</span><ProductLink product={topProduct} className="ml-auto inline-flex items-center gap-1 font-bold text-black hover:underline">Explore product <ExternalLink className="h-3 w-3" /></ProductLink></div></div></div>
        </div>
      </div>
    </section>
  );
}

// One compact strip replaces the old 4-up stat grid — the board itself should
// carry the page, not a second row of marketing tiles.
const BOARD_FACTS = [
  { Icon: CalendarDays, label: "1 week on the board" },
  { Icon: Trophy, label: "Top product written up in the blog" },
  { Icon: Link2, label: "Backlink kept after the week" },
  { Icon: TrendingUp, label: "10k+ monthly visits" },
];

export default function LaunchPage({ launches }: LaunchPageProps) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const products = useMemo(() => toProducts(launches), [launches]);
  const { votes, voted, vote } = useVotes();
  const displayedProducts = useMemo(() => sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)), [products, sort, votes]);

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-10 md:py-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-7 flex items-center gap-1.5 text-[11px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav>
      <header className="pb-8">
        <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end"><div className="max-w-2xl"><div className="mb-4 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><span className="flex h-6 w-6 items-center justify-center rounded-sm border border-[#d0d0c7] bg-white text-black shadow-[2px_2px_0_#e5e5dc]"><Rocket className="h-3.5 w-3.5" /></span> StartupWiki launch board</div><h1 className="font-sans text-4xl font-black tracking-[-0.045em] text-black sm:text-5xl">New products, <span className="bg-[linear-gradient(transparent_58%,#ffd43b_58%,#ffd43b_94%,transparent_94%)]">freshly shipped.</span></h1><p className="mt-4 max-w-xl text-sm leading-relaxed text-gray-500">Every launch gets a full week on the leaderboard in front of 10k+ monthly visits. Top products are featured in the StartupWiki blog, and you keep your backlink even after the week ends.</p></div><button onClick={() => navigate('/launch/submit')} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all duration-150 hover:-translate-y-0.5 hover:bg-gray-800 hover:shadow-[5px_5px_0_#dcdcd3] active:translate-y-[2px] active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>
        <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-y border-[#e0e0d8] py-3">
          {BOARD_FACTS.map(({ Icon, label }) => (
            <li key={label} className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500"><Icon className="h-3.5 w-3.5 text-[#8a641f]" /> {label}</li>
          ))}
        </ul>
      </header>
      <section className="pt-9" aria-labelledby="active-launches-heading">
        <div className="mb-5 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end">
          <div>
            <h2 id="active-launches-heading" className="flex flex-wrap items-center gap-2 font-sans text-xl font-bold tracking-tight text-black">
              <Trophy className="h-4 w-4 text-[#8a641f]" /> Active launches
              {products.length > 0 && <span className="rounded-sm border border-[#e6c45c] bg-[#ffd43b] px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-black">{products.length} live</span>}
            </h2>
            <p className="mt-1.5 text-xs text-gray-500">Upvote a product you want to see win. Each browser gets one signal per product.</p>
          </div>
          <div className="flex items-center gap-1 self-start rounded-sm border border-[#e0e0d8] bg-white p-1 shadow-[2px_2px_0_#e5e5dc] sm:self-auto">
            <button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-all active:translate-y-px ${sort === "ranked" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Top ranked</button>
            <button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-all active:translate-y-px ${sort === "newest" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Newest</button>
          </div>
        </div>
        {displayedProducts.length ? <RankedProducts products={displayedProducts} votes={votes} voted={voted} vote={vote} /> : (
          <div className="rounded-sm border border-[#e0e0d8] bg-white p-10 text-center shadow-[3px_3px_0_#e5e5dc] sm:p-14">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-[#e6c45c] bg-[#ffd43b] text-black shadow-[3px_3px_0_#e6c45c]"><Rocket className="h-5 w-5" /></span>
            <h2 className="mt-5 font-sans text-xl font-bold text-black">No launches live right now</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">The board is empty this week. Be the first: embed the Featured on StartupWiki button, verify it, and your product holds the top slot for seven days.</p>
            <button onClick={() => navigate('/launch/submit')} className="mt-6 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 hover:shadow-[5px_5px_0_#cfcfc5] active:translate-y-[2px] active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button>
          </div>
        )}
      </section>
      <SubstackPromoCard />
      <div className="mt-12 border-t border-[#e0e0d8] pt-8">
        <div className="text-center"><Link to="/" className="text-[11px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>
      </div>
    </motion.div>
  );
}
