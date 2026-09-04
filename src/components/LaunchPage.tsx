import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowUp, ArrowRight, Clock, ExternalLink, Plus, Rocket, Sparkles, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { MicroCompany, Startup } from "../types";

interface LaunchProduct {
  id: string;
  name: string;
  pitch: string;
  description: string;
  emoji: string;
  image?: string;
  category: string;
  maker: string;
  href: string;
  launchDate: string;
  isMicro: boolean;
}

interface LaunchPageProps {
  microCompanies: MicroCompany[];
  startups: Startup[];
  onSubmit: () => void;
}

const VOTES_KEY = "startupwiki:launchVotes:v1";

function getTime(value: string | undefined): number {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function formatDate(value: string): string {
  if (!value) return "Recently launched";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function buildProducts(microCompanies: MicroCompany[], startups: Startup[]): LaunchProduct[] {
  const micros: LaunchProduct[] = [...microCompanies]
    .sort((a, b) => {
      const aBoosted = a.boostedUntil && getTime(a.boostedUntil) > Date.now() ? 1 : 0;
      const bBoosted = b.boostedUntil && getTime(b.boostedUntil) > Date.now() ? 1 : 0;
      return bBoosted - aBoosted || getTime(b.lastUpdated) - getTime(a.lastUpdated);
    })
    .map((company) => ({
      id: `micro-${company.id}`,
      name: company.name,
      pitch: company.oneSentencePitch || "An independent product built by a small, focused team.",
      description: company.oneSentencePitch || company.launchHistory || "Discover the story, stack, and launch details behind this independent product.",
      emoji: company.logoEmoji || "🚀",
      image: company.screenshotImage,
      category: "Micro SaaS",
      maker: "Independent maker",
      href: `/micro/${company.id}`,
      launchDate: company.launchDate || company.lastUpdated,
      isMicro: true,
    }));

  // Keep the launch page useful while the dedicated micro-business list grows.
  // Existing startup profiles are presented as directory launches, not duplicated records.
  const startupLaunches: LaunchProduct[] = [...startups]
    .sort((a, b) => getTime(b.lastUpdated) - getTime(a.lastUpdated))
    .slice(0, 12)
    .map((startup) => ({
      id: `startup-${startup.id}`,
      name: startup.name,
      pitch: startup.tagline || startup.elevatorPitch || "A company worth watching in the StartupWiki directory.",
      description: startup.elevatorPitch || startup.tagline || "Explore the full research profile in the StartupWiki directory.",
      emoji: startup.logoEmoji || startup.profile?.header?.logo || "🚀",
      image: startup.bannerImage,
      category: startup.industry || "Startup",
      maker: "StartupWiki directory",
      href: `/startup/${startup.id}`,
      launchDate: startup.lastUpdated,
      isMicro: false,
    }));

  return [...micros, ...startupLaunches];
}

function useLaunchVotes(products: LaunchProduct[]) {
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(VOTES_KEY) || "{}");
      setVotes(stored.votes || {});
      setVoted(stored.voted || {});
    } catch {
      // Local storage can be disabled; the launch board still works without it.
    }
  }, []);

  const vote = (id: string) => {
    if (voted[id]) return;
    const nextVotes = { ...votes, [id]: (votes[id] || 0) + 1 };
    const nextVoted = { ...voted, [id]: true };
    setVotes(nextVotes);
    setVoted(nextVoted);
    try {
      localStorage.setItem(VOTES_KEY, JSON.stringify({ votes: nextVotes, voted: nextVoted }));
    } catch {
      // Keep the vote in memory for this session.
    }
  };

  return { votes, voted, vote, hasVotes: products.some((product) => votes[product.id]) };
}

function ProductVisual({ product, large = false }: { product: LaunchProduct; large?: boolean }) {
  return (
    <div className={`relative overflow-hidden border-b border-[#e0e0d8] bg-[#ecece5] ${large ? "h-52 sm:h-64" : "h-28"}`}>
      {product.image ? (
        <img src={product.image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]">
          <span className={large ? "text-7xl" : "text-4xl"}>{product.emoji}</span>
        </div>
      )}
      <span className="absolute left-3 top-3 rounded-sm bg-black/75 px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-wider text-white backdrop-blur-sm">
        {product.category}
      </span>
    </div>
  );
}

function VoteButton({ product, count, hasVoted, onVote, large = false }: { product: LaunchProduct; count: number; hasVoted: boolean; onVote: () => void; large?: boolean }) {
  return (
    <button
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); onVote(); }}
      aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${product.name}`}
      className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border transition-all cursor-pointer ${large ? "min-w-[64px] px-3 py-2" : "min-w-[48px] px-2 py-1.5"} ${
        hasVoted ? "border-black bg-black text-white" : "border-[#e0e0d8] bg-white text-gray-500 hover:border-black hover:text-black"
      }`}
    >
      <ArrowUp className={`transition-transform group-hover/vote:-translate-y-0.5 ${large ? "h-4 w-4" : "h-3.5 w-3.5"}`} />
      <span className="mt-0.5 text-[10px] font-mono font-bold">{count}</span>
    </button>
  );
}

function LaunchCard({ product, rank, count, hasVoted, onVote }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void }) {
  return (
    <Link to={product.href} className="group flex min-h-[154px] overflow-hidden rounded-sm border border-[#e0e0d8] bg-white transition-all hover:border-black hover:shadow-md">
      <div className="flex w-12 shrink-0 flex-col items-center border-r border-[#e0e0d8] bg-[#fafaf5] pt-5">
        <span className="text-[9px] font-mono font-bold tracking-widest text-gray-400">#{String(rank).padStart(2, "0")}</span>
        <span className="mt-4 text-xl">{product.emoji}</span>
      </div>
      <div className="min-w-0 flex-1 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-sans text-base font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>
              {rank === 1 && <span className="inline-flex items-center gap-1 rounded-sm border border-[#ead77e] bg-[#fff4c2] px-1.5 py-0.5 text-[8px] font-mono font-bold uppercase tracking-wider text-[#705018]"><Trophy className="h-2.5 w-2.5" /> Top launch</span>}
            </div>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-600">{product.pitch}</p>
          </div>
          <VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] font-mono uppercase tracking-wider text-gray-400">
          <span>{product.maker}</span>
          <span className="text-gray-300">·</span>
          <span>{formatDate(product.launchDate)}</span>
          <span className="text-gray-300">·</span>
          <span className="inline-flex items-center gap-1 text-black group-hover:underline">View launch <ArrowRight className="h-3 w-3" /></span>
        </div>
      </div>
    </Link>
  );
}

export function LaunchSpotlight({ microCompanies, startups }: Omit<LaunchPageProps, "onSubmit">) {
  const products = useMemo(() => buildProducts(microCompanies, startups), [microCompanies, startups]);
  const { votes, voted, vote } = useLaunchVotes(products);
  const topProduct = products[0];

  if (!topProduct) return null;

  return (
    <section className="w-full mt-16 border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-spotlight-heading">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Rocket className="h-4 w-4 text-black" /> Launch board</div>
            <h2 id="launch-spotlight-heading" className="font-sans text-2xl font-black tracking-tight text-black">What&apos;s launching now</h2>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-gray-500">The newest product in the StartupWiki launch queue, selected for the community to discover.</p>
          </div>
          <Link to="/launch" className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#e0e0d8] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 transition-all hover:border-black hover:text-black">See all launches <ArrowRight className="h-3 w-3" /></Link>
        </div>
        <div className="group overflow-hidden rounded-sm border border-[#e0e0d8] bg-white transition-all hover:border-black">
          <div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr]">
            <ProductVisual product={topProduct} large />
            <div className="flex flex-col justify-center p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-400">#01 · Featured launch</span>
                  <h3 className="mt-2 font-sans text-2xl font-black tracking-tight text-black">{topProduct.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{topProduct.pitch}</p>
                </div>
                <VoteButton product={topProduct} count={votes[topProduct.id] || 0} hasVoted={!!voted[topProduct.id]} onVote={() => vote(topProduct.id)} large />
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2 text-[9px] font-mono uppercase tracking-wider text-gray-400">
                <span className="rounded-sm border border-[#e0e0d8] bg-[#f6f6ef] px-2 py-1">{topProduct.category}</span>
                <span>{formatDate(topProduct.launchDate)}</span>
                <Link to={topProduct.href} className="ml-auto inline-flex items-center gap-1 font-bold text-black hover:underline">Explore product <ExternalLink className="h-3 w-3" /></Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function LaunchPage({ microCompanies, startups, onSubmit }: LaunchPageProps) {
  const products = useMemo(() => buildProducts(microCompanies, startups), [microCompanies, startups]);
  const { votes, voted, vote } = useLaunchVotes(products);
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const displayedProducts = useMemo(() => {
    if (sort === "newest") return [...products].sort((a, b) => getTime(b.launchDate) - getTime(a.launchDate));
    return [...products].sort((a, b) => (votes[b.id] || 0) - (votes[a.id] || 0) || getTime(b.launchDate) - getTime(a.launchDate));
  }, [products, sort, votes]);

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-12 md:py-20" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-5 flex items-center gap-1.5 text-[10px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav>
      <div className="relative overflow-hidden rounded-sm border border-[#e0e0d8] bg-[#111111] px-6 py-10 text-white sm:px-10 md:py-14">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full border border-white/10" /><div className="absolute -right-4 -top-12 h-48 w-48 rounded-full border border-white/10" />
        <div className="relative max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-sm border border-white/20 bg-white/10 px-2.5 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-white/75"><Sparkles className="h-3 w-3 text-[#fff4c2]" /> The StartupWiki launch board</div>
          <h1 className="font-sans text-4xl font-black tracking-[-0.04em] text-white sm:text-5xl">Find the next product worth talking about.</h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/65">A community-powered launch feed for independent makers and ambitious startups. Discover what just shipped, give it a signal, and follow the teams building it.</p>
          <div className="mt-7 flex flex-wrap items-center gap-3"><button onClick={onSubmit} className="inline-flex items-center gap-2 rounded-sm bg-white px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-black transition-colors hover:bg-[#fff4c2]"><Plus className="h-3.5 w-3.5" /> Submit a launch</button><span className="text-[10px] font-mono uppercase tracking-wider text-white/45">New products · real makers · no pay-to-win</span></div>
        </div>
      </div>

      <div className="mt-12 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end"><div><div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Trophy className="h-4 w-4 text-[#8a641f]" /> Today&apos;s launches</div><p className="mt-1.5 text-xs text-gray-500">Upvote a product you want to see win. One vote per browser.</p></div><div className="flex items-center gap-1 rounded-sm border border-[#e0e0d8] bg-white p-1"><button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-colors ${sort === "ranked" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Top ranked</button><button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-colors ${sort === "newest" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Newest</button></div></div>

      {displayedProducts.length > 0 ? <div className="mt-5 space-y-3">{displayedProducts.map((product, index) => <LaunchCard key={product.id} product={product} rank={index + 1} count={votes[product.id] || 0} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} />)}</div> : <div className="mt-5 rounded-sm border border-[#e0e0d8] bg-white p-10 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-[#e0e0d8] bg-[#f6f6ef]"><Rocket className="h-5 w-5 text-gray-400" /></div><h2 className="mt-4 font-sans text-lg font-bold text-black">Be the first product on the board</h2><p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-gray-500">Launch your product to start today&apos;s conversation in the StartupWiki community.</p><button onClick={onSubmit} className="mt-5 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white hover:bg-gray-800"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>}

      <div className="mt-12 grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><Rocket className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Launch early</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Share what you are building while the story is still being written.</p></div><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><ArrowUp className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Find signal</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Surface products the community is curious enough to click and support.</p></div><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><Clock className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Keep shipping</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Every launch links back to a living profile that can evolve over time.</p></div></div>
      <div className="mt-10 border-t border-[#e0e0d8] pt-6 text-center"><Link to="/" className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>
    </motion.div>
  );
}
