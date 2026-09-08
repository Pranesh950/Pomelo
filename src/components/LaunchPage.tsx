import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowUp, Check, Clock, ExternalLink, Mail, Plus, Rocket, Sparkles, Trophy } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LaunchRecord } from "../types";
import { auth } from "../firebase";
import CommentSection from "./CommentSection";

interface LaunchProduct {
  id: string;
  name: string;
  pitch: string;
  image?: string;
  emoji: string;
  category: string;
  maker: string;
  websiteUrl: string;
  launchDate: string;
  launchUntil?: string;
  votes: number;
  isVerified: boolean;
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
      emoji: "🚀",
      category: launch.category,
      maker: "Independent maker",
      websiteUrl: launch.websiteUrl,
      launchDate: launch.launchDate,
      launchUntil: launch.launchUntil,
      votes: launch.votes || 0,
      isVerified: true,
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
      aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${product.name}`}
      className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border-2 border-black transition-all duration-150 active:translate-y-[3px] active:shadow-none ${large ? "min-w-[64px] px-3 py-2.5" : "min-w-[52px] px-2.5 py-2"} ${hasVoted ? "bg-[#ffd43b] text-black shadow-[3px_3px_0_#111]" : "bg-white text-gray-500 shadow-[3px_3px_0_#111] hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#111] hover:text-black"}`}
    >
      <ArrowUp className={`transition-transform group-hover/vote:-translate-y-0.5 ${large ? "h-4 w-4" : "h-3.5 w-3.5"}`} />
      <span className="mt-0.5 text-[10px] font-mono font-bold">{count}</span>
    </button>
  );
}

function ProductImage({ product, large = false }: { product: LaunchProduct; large?: boolean }) {
  const fallbackLetter = (product.name || "?").charAt(0).toUpperCase();
  return (
    <div className={`relative overflow-hidden border-2 border-black bg-[#ecece5] ${large ? "h-56 sm:h-72" : "h-24 w-24 sm:h-28 sm:w-32"}`}>
      {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]"><span className={large ? "text-5xl font-black text-gray-400" : "text-3xl font-black text-gray-400"}>{fallbackLetter}</span></div>}
      <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-sm border border-black bg-white px-1.5 py-1 text-[8px] font-mono font-bold uppercase tracking-wider text-black shadow-[2px_2px_0_#111] transition-transform duration-150 group-hover:-translate-y-px">{product.category}</span>
    </div>
  );
}

function ProductLink({ product, children, className }: { product: LaunchProduct; children: ReactNode; className?: string }) {
  if (product.internalHref) return <Link to={product.internalHref} className={className}>{children}</Link>;
  return <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} className={className}>{children}</a>;
}

function LaunchCard({ product, rank, count, hasVoted, onVote }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void }) {
  const isLoggedIn = !!auth.currentUser;
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const realLaunchId = product.id.replace("launch-", "");
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-sm border-2 border-black bg-white shadow-[5px_5px_0_#111] transition-all duration-150 hover:-translate-y-1 hover:shadow-[8px_8px_0_#111] active:translate-y-0 active:shadow-[2px_2px_0_#111]">
      <div className="flex items-stretch">
        <div className={`flex w-12 shrink-0 flex-col items-center border-r-2 border-black pt-4 sm:w-16 ${rank === 1 ? "bg-[#ffd43b]" : rank === 2 ? "bg-[#dcdcd3]" : rank === 3 ? "bg-[#e0a458]" : "bg-[#f1eadb]"}`}>
          <span className="text-[11px] font-mono font-black tracking-widest text-black">#{String(rank).padStart(2, "0")}</span>
          <span className="mt-4 text-xl grayscale transition-all group-hover:grayscale-0">{product.emoji}</span>
        </div>
        <ProductLink product={product} className="flex min-w-0 flex-1 gap-3 p-3.5 sm:gap-5 sm:p-4">
          <ProductImage product={product} />
          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-sans text-base font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>
              {rank === 1 && <span className="inline-flex items-center gap-1 rounded-sm border border-black bg-[#ffd43b] px-1.5 py-0.5 text-[8px] font-mono font-bold uppercase tracking-wider text-black shadow-[2px_2px_0_#111]"><Trophy className="h-2.5 w-2.5" /> Leader</span>}
            </div>
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-gray-600">{product.pitch}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-mono uppercase tracking-wider text-gray-400">
              <span className="max-w-[180px] truncate">{product.maker}</span><span className="text-gray-300">·</span><span>{dateLabel(product.launchDate)}</span>
              {product.isVerified && <><span className="text-gray-300">·</span><span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3 w-3" /> Verified</span></>}
            </div>
          </div>
        </ProductLink>
        <div className="flex items-center pr-3 sm:pr-4"><VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} /></div>
      </div>
      <div className="border-t border-gray-100 px-4 py-2.5 sm:pl-[calc(3rem+1rem)] sm:pl-[calc(4rem+1rem)]">
        <CommentSection launchId={realLaunchId} isLoggedIn={isLoggedIn} userEmail={userEmail} />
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
  let lastDay = "";
  return (
    <div className="space-y-3">
      {products.map((product, index) => {
        const day = dayLabel(product.launchDate);
        const showStamp = day !== lastDay;
        lastDay = day;
        return (
          <div key={product.id} className="space-y-3">
            {showStamp && (
              <div className="flex items-center gap-2.5 pt-2">
                <span className="rounded-sm border-2 border-black bg-black px-2.5 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-white shadow-[2px_2px_0_#cfcfc5]">{day}</span>
                <span aria-hidden="true" className="h-0.5 flex-1 bg-black" />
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
      <div className="grid grid-cols-1 overflow-hidden rounded-sm border-2 border-black bg-white shadow-[6px_6px_0_#111] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[9px_9px_0_#111] md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-center border-b-2 border-black bg-[#f1eadb] p-6 sm:p-8 md:border-b-0 md:border-r-2">
          <p className="flex items-center gap-2 text-[8px] font-mono font-bold uppercase tracking-wider text-[#8a641f]"><Mail className="h-3.5 w-3.5" /> The StartupWiki newsletter</p>
          <h2 id="substack-promo-heading" className="mt-2 font-sans text-xl font-black tracking-tight text-black sm:text-2xl">The build scene, twice a week.</h2>
          <p className="mt-2 max-w-sm text-[10px] leading-relaxed text-[#665d4d] sm:text-sm">Tuesday&apos;s short brief rounds up cool projects, fresh funding, and the tech news worth knowing. Thursday&apos;s deep dive breaks down an industry with practical tips for founders. Free, no spam, unsubscribe anytime.</p>
          <a href={SUBSTACK_URL} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-sm border-2 border-black bg-white px-4 py-2.5 text-[10px] font-mono font-bold uppercase tracking-wider text-black shadow-[3px_3px_0_#111] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#111] active:translate-y-[2px] active:shadow-none">Check it out on Substack <ArrowRight className="h-3 w-3" /></a>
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
          <Link to="/launch" className="text-[10px] font-mono text-gray-400 hover:text-black hover:underline">Full board →</Link>
        </div>
        <div className="space-y-2.5">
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
        <div className="overflow-hidden rounded-sm border-2 border-black bg-white shadow-[6px_6px_0_#111] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[9px_9px_0_#111]">
          <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]"><ProductImage product={topProduct} large /><div className="flex flex-col justify-center p-5 sm:p-7"><div className="flex items-start justify-between gap-4"><ProductLink product={topProduct} className="min-w-0"><span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-400">#01 · Featured launch</span><h3 className="mt-2 font-sans text-2xl font-black tracking-tight text-black hover:underline">{topProduct.name}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{topProduct.pitch}</p></ProductLink><VoteButton product={topProduct} count={topProduct.votes + (votes[topProduct.id] || 0)} hasVoted={!!voted[topProduct.id]} onVote={() => vote(topProduct.id)} large /></div><div className="mt-6 flex flex-wrap items-center gap-3 text-[9px] font-mono uppercase tracking-wider text-gray-400"><span className="rounded-sm border border-[#e0e0d8] bg-[#f6f6ef] px-2 py-1">{topProduct.category}</span><span>{dateLabel(topProduct.launchDate)}</span><ProductLink product={topProduct} className="ml-auto inline-flex items-center gap-1 font-bold text-black hover:underline">Explore product <ExternalLink className="h-3 w-3" /></ProductLink></div></div></div>
        </div>
      </div>
    </section>
  );
}

export default function LaunchPage({ launches }: LaunchPageProps) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const products = useMemo(() => toProducts(launches), [launches]);
  const { votes, voted, vote } = useVotes();
  const displayedProducts = useMemo(() => sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)), [products, sort, votes]);

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-10 md:py-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-7 flex items-center gap-1.5 text-[10px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav>
      <header className="border-b border-[#dcdcd3] pb-9">
        <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end"><div className="max-w-2xl"><div className="mb-4 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><span className="flex h-6 w-6 items-center justify-center rounded-sm border border-[#d0d0c7] bg-white text-black shadow-[2px_2px_0_#e5e5dc]"><Rocket className="h-3.5 w-3.5" /></span> StartupWiki launch board</div><h1 className="font-sans text-4xl font-black tracking-[-0.045em] text-black sm:text-5xl">New products, <span className="bg-[linear-gradient(transparent_58%,#ffd43b_58%,#ffd43b_94%,transparent_94%)]">freshly shipped.</span></h1><p className="mt-4 max-w-xl text-sm leading-relaxed text-gray-500">Every launch gets a full week on the leaderboard in front of 10k+ monthly visits. Top products are featured in the StartupWiki blog, and you keep your backlink even after the week ends.</p></div><button onClick={() => navigate('/launch/submit')} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[4px_4px_0_#111] transition-all duration-150 -rotate-1 hover:-translate-y-1 hover:rotate-0 hover:bg-gray-800 hover:shadow-[6px_6px_0_#111] active:translate-y-[3px] active:rotate-0 active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>
        <div className="mt-8 grid grid-cols-2 divide-x divide-y divide-[#e0e0d8] border-2 border-black bg-white shadow-[4px_4px_0_#111] sm:grid-cols-4 sm:divide-y-0"><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Monthly visits</p><p className="mt-1 text-lg font-black text-black">10k+</p></div><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Top products</p><p className="mt-1 text-sm font-bold text-black">Featured in blog</p></div><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Leaderboard</p><p className="mt-1 text-sm font-bold text-black">All week long</p></div><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Backlink</p><p className="mt-1 text-sm font-bold text-black">Kept after the week</p></div></div>
      </header>
      <div aria-hidden="true" className="mt-10 h-2.5 w-full rounded-sm border-2 border-black bg-[#faf3e0]" />
      <section className="pt-9" aria-labelledby="active-launches-heading"><div className="mb-5 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end"><div><h2 id="active-launches-heading" className="flex items-center gap-2 font-sans text-xl font-bold tracking-tight text-black"><Trophy className="h-4 w-4 text-[#8a641f]" /> Active launches</h2><p className="mt-1.5 text-xs text-gray-500">Upvote a product you want to see win. Each browser gets one signal per product.</p></div><div className="flex items-center gap-1 self-start rounded-sm border-2 border-black bg-white p-1 shadow-[2px_2px_0_#111] sm:self-auto"><button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-all active:scale-95 active:translate-y-px ${sort === "ranked" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Top ranked</button><button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-all active:scale-95 active:translate-y-px ${sort === "newest" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Newest</button></div></div>{displayedProducts.length ? <RankedProducts products={displayedProducts} votes={votes} voted={voted} vote={vote} /> : <div className="rounded-sm border-2 border-black bg-white p-10 text-center shadow-[5px_5px_0_#111] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_#111]"><Sparkles className="mx-auto h-5 w-5 text-gray-400" /><h2 className="mt-4 font-sans text-lg font-bold text-black">Be the first product on the board</h2><p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-gray-500">Launch your product to start today&apos;s conversation.</p><button onClick={() => navigate('/launch/submit')} className="mt-5 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#cfcfc5] active:translate-y-[2px] active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>}</section>
      <SubstackPromoCard />
      <div className="mt-12 grid grid-cols-1 gap-3 border-t border-[#e0e0d8] pt-8 sm:grid-cols-3"><div className="border-2 border-black bg-white p-4 shadow-[3px_3px_0_#111] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#111]"><Rocket className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Launch early</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Share what you are building while the story is still being written.</p></div><div className="border-2 border-black bg-white p-4 shadow-[3px_3px_0_#111] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#111]"><ArrowUp className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Find signal</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Surface products the community is curious enough to support.</p></div><div className="border-2 border-black bg-white p-4 shadow-[3px_3px_0_#111] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#111]"><Clock className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Keep shipping</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Every verified launch stays live for seven days.</p></div></div>
      <div className="mt-10 border-t border-[#e0e0d8] pt-8">
        <div className="flex flex-wrap justify-center items-center gap-x-6 gap-y-4 mb-6">
          <a href="https://launch-list.org/product/startupwiki" target="_blank" rel="noopener noreferrer">
            <img src="https://launch-list.org/badges/svg/launch_list_badge_live.svg" alt="Launch List Badge" style={{ height: "50px" }} loading="lazy" />
          </a>
          <a href="https://mossai.org" title="MossAI Tools" target="_blank" rel="noopener noreferrer" className="text-[11px] font-mono text-gray-400 hover:text-black hover:underline flex items-center">
            MossAI Tools
          </a>
          <a href="https://acidtools.com/ai/startupwiki" target="_blank" rel="noopener noreferrer">
            <img src="https://acidtools.com/assets/images/badge.png" alt="Acid Tools" height="54" loading="lazy" />
          </a>
          <a href="https://toolrain.com/item/startupwiki" target="_blank" rel="noopener noreferrer">
            <img src="https://toolrain.com/badges/badge-listed-light.svg" alt="Listed on ToolRain" style={{ height: "60px", width: "auto" }} loading="lazy" />
          </a>
        </div>
        <div className="text-center"><Link to="/" className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>
      </div>
    </motion.div>
  );
}
