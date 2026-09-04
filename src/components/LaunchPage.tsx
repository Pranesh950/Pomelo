import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowUp, Check, Clock, ExternalLink, Plus, Rocket, Sparkles, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { User } from "firebase/auth";
import { LaunchRecord, MicroCompany, Startup } from "../types";
import LaunchSubmissionForm from "./LaunchSubmissionForm";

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
  microCompanies: MicroCompany[];
  startups: Startup[];
  currentUser: User | null;
  onSignIn: () => void;
  onSubmitted: (launch: LaunchRecord) => void;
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

function toProducts(launches: LaunchRecord[], microCompanies: MicroCompany[], startups: Startup[]): LaunchProduct[] {
  const active = launches.filter((launch) => timeOf(launch.launchUntil) > Date.now());
  if (active.length) {
    return active.map((launch) => ({
      id: `launch-${launch.id}`,
      name: launch.name,
      pitch: launch.tagline || launch.about,
      image: launch.gallery[launch.mainImageIndex] || launch.gallery[0] || launch.logoUrl,
      emoji: "🚀",
      category: launch.category,
      maker: launch.submitterEmail || "Independent maker",
      websiteUrl: launch.websiteUrl,
      launchDate: launch.launchDate,
      launchUntil: launch.launchUntil,
      votes: launch.votes || 0,
      isVerified: true,
    }));
  }

  const microProducts = [...microCompanies].sort((a, b) => timeOf(b.lastUpdated) - timeOf(a.lastUpdated)).map((company) => ({
    id: `micro-${company.id}`,
    name: company.name,
    pitch: company.oneSentencePitch || "An independent product built by a small, focused team.",
    image: company.screenshotImage,
    emoji: company.logoEmoji || "🚀",
    category: "Micro SaaS",
    maker: "Independent maker",
    websiteUrl: "",
    launchDate: company.launchDate || company.lastUpdated,
    votes: 0,
    isVerified: false,
    internalHref: `/micro/${company.id}`,
  }));

  return [...microProducts, ...startups.slice(0, 12).map((startup) => ({
    id: `startup-${startup.id}`,
    name: startup.name,
    pitch: startup.tagline || startup.elevatorPitch || "A company worth watching in the StartupWiki directory.",
    image: startup.bannerImage,
    emoji: startup.logoEmoji || "🚀",
    category: startup.industry || "Startup",
    maker: "StartupWiki directory",
    websiteUrl: startup.websiteUrl || "",
    launchDate: startup.lastUpdated,
    votes: 0,
    isVerified: false,
    internalHref: `/startup/${startup.id}`,
  }))];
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

  return { votes, voted, vote };
}

function VoteButton({ product, count, hasVoted, onVote, large = false }: { product: LaunchProduct; count: number; hasVoted: boolean; onVote: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={onVote}
      aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${product.name}`}
      className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border transition-all duration-150 active:translate-y-px active:shadow-none ${large ? "min-w-[64px] px-3 py-2.5" : "min-w-[52px] px-2.5 py-2"} ${hasVoted ? "border-black bg-black text-white shadow-[2px_2px_0_#d6d6cc]" : "border-[#cfcfc5] bg-[#fafaf5] text-gray-500 shadow-[2px_2px_0_#e5e5dc] hover:-translate-y-0.5 hover:border-black hover:text-black"}`}
    >
      <ArrowUp className={`transition-transform group-hover/vote:-translate-y-0.5 ${large ? "h-4 w-4" : "h-3.5 w-3.5"}`} />
      <span className="mt-0.5 text-[10px] font-mono font-bold">{count}</span>
    </button>
  );
}

function ProductImage({ product, large = false }: { product: LaunchProduct; large?: boolean }) {
  return (
    <div className={`relative overflow-hidden border border-[#e0e0d8] bg-[#ecece5] ${large ? "h-56 sm:h-72" : "h-24 w-24 sm:h-28 sm:w-32"}`}>
      {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]"><span className={large ? "text-7xl" : "text-4xl"}>{product.emoji}</span></div>}
      <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-sm bg-white/90 px-1.5 py-1 text-[8px] font-mono font-bold uppercase tracking-wider text-gray-600 shadow-sm">{product.category}</span>
    </div>
  );
}

function ProductLink({ product, children, className }: { product: LaunchProduct; children: ReactNode; className?: string }) {
  if (product.internalHref) return <Link to={product.internalHref} className={className}>{children}</Link>;
  return <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} className={className}>{children}</a>;
}

function LaunchCard({ product, rank, count, hasVoted, onVote }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void }) {
  return (
    <article className="group relative flex items-stretch overflow-hidden rounded-sm border border-[#dcdcd3] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-black hover:shadow-[3px_3px_0_#dcdcd3]">
      <div className="flex w-12 shrink-0 flex-col items-center border-r border-[#e8e8e0] bg-[#fafaf5] pt-4 sm:w-16">
        <span className="text-[9px] font-mono font-bold tracking-widest text-gray-400">#{String(rank).padStart(2, "0")}</span>
        <span className="mt-4 text-xl grayscale transition-all group-hover:grayscale-0">{product.emoji}</span>
      </div>
      <ProductLink product={product} className="flex min-w-0 flex-1 gap-3 p-3.5 sm:gap-5 sm:p-4">
        <ProductImage product={product} />
        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-sans text-base font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>
            {rank === 1 && <span className="inline-flex items-center gap-1 rounded-sm border border-[#ead77e] bg-[#fff4c2] px-1.5 py-0.5 text-[8px] font-mono font-bold uppercase tracking-wider text-[#705018]"><Trophy className="h-2.5 w-2.5" /> Top</span>}
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-gray-600">{product.pitch}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-mono uppercase tracking-wider text-gray-400">
            <span className="max-w-[180px] truncate">{product.maker}</span><span className="text-gray-300">·</span><span>{dateLabel(product.launchDate)}</span>
            {product.isVerified && <><span className="text-gray-300">·</span><span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3 w-3" /> Verified</span></>}
          </div>
        </div>
      </ProductLink>
      <div className="flex items-center pr-3 sm:pr-4"><VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} /></div>
    </article>
  );
}

function RankedProducts({ products, votes, voted, vote }: { products: LaunchProduct[]; votes: Record<string, number>; voted: Record<string, boolean>; vote: (id: string) => void }) {
  return <div className="space-y-3">{products.map((product, index) => <div key={product.id}><LaunchCard product={product} rank={index + 1} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} /></div>)}</div>;
}

export function LaunchSpotlight({ launches, microCompanies, startups }: { launches: LaunchRecord[]; microCompanies: MicroCompany[]; startups: Startup[] }) {
  const products = useMemo(() => toProducts(launches, microCompanies, startups), [launches, microCompanies, startups]);
  const { votes, voted, vote } = useVotes();
  const topProduct = [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate))[0];
  if (!topProduct) return null;

  return (
    <section className="mt-16 w-full border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-spotlight-heading">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div><p className="mb-2 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Rocket className="h-4 w-4 text-black" /> Launch board</p><h2 id="launch-spotlight-heading" className="font-sans text-2xl font-black tracking-tight text-black">What&apos;s launching now</h2><p className="mt-1.5 text-xs text-gray-500">The top verified product on the StartupWiki launch board.</p></div>
          <Link to="/launch" className="hidden shrink-0 items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] transition-all hover:-translate-y-0.5 hover:border-black hover:text-black sm:inline-flex">See all launches <ArrowRight className="h-3 w-3" /></Link>
        </div>
        <div className="overflow-hidden rounded-sm border border-[#dcdcd3] bg-white shadow-[3px_3px_0_#e5e5dc]">
          <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]"><ProductImage product={topProduct} large /><div className="flex flex-col justify-center p-5 sm:p-7"><div className="flex items-start justify-between gap-4"><ProductLink product={topProduct} className="min-w-0"><span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-400">#01 · Featured launch</span><h3 className="mt-2 font-sans text-2xl font-black tracking-tight text-black hover:underline">{topProduct.name}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{topProduct.pitch}</p></ProductLink><VoteButton product={topProduct} count={topProduct.votes + (votes[topProduct.id] || 0)} hasVoted={!!voted[topProduct.id]} onVote={() => vote(topProduct.id)} large /></div><div className="mt-6 flex flex-wrap items-center gap-3 text-[9px] font-mono uppercase tracking-wider text-gray-400"><span className="rounded-sm border border-[#e0e0d8] bg-[#f6f6ef] px-2 py-1">{topProduct.category}</span><span>{dateLabel(topProduct.launchDate)}</span><ProductLink product={topProduct} className="ml-auto inline-flex items-center gap-1 font-bold text-black hover:underline">Explore product <ExternalLink className="h-3 w-3" /></ProductLink></div></div></div>
        </div>
      </div>
    </section>
  );
}

export default function LaunchPage({ launches, microCompanies, startups, currentUser, onSignIn, onSubmitted }: LaunchPageProps) {
  const [showSubmission, setShowSubmission] = useState(false);
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const products = useMemo(() => toProducts(launches, microCompanies, startups), [launches, microCompanies, startups]);
  const { votes, voted, vote } = useVotes();
  const displayedProducts = useMemo(() => sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)), [products, sort, votes]);

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-10 md:py-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-7 flex items-center gap-1.5 text-[10px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav>
      <header className="border-b border-[#dcdcd3] pb-9">
        <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end"><div className="max-w-2xl"><div className="mb-4 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><span className="flex h-6 w-6 items-center justify-center rounded-sm border border-[#d0d0c7] bg-white text-black shadow-[2px_2px_0_#e5e5dc]"><Rocket className="h-3.5 w-3.5" /></span> StartupWiki launch board</div><h1 className="font-sans text-4xl font-black tracking-[-0.045em] text-black sm:text-5xl">New products, freshly shipped.</h1><p className="mt-4 max-w-xl text-sm leading-relaxed text-gray-500">A tactile, community-powered shelf for independent makers and ambitious startups. Discover what just launched, then give the products worth watching a signal.</p></div><button onClick={() => setShowSubmission(true)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 active:translate-y-0.5 active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>
        <div className="mt-8 grid grid-cols-2 divide-x divide-[#e0e0d8] border border-[#e0e0d8] bg-white sm:grid-cols-4"><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">On the board</p><p className="mt-1 text-lg font-black text-black">{displayedProducts.length}</p></div><div className="p-3.5"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Window</p><p className="mt-1 text-lg font-black text-black">7 days</p></div><div className="hidden p-3.5 sm:block"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Standard</p><p className="mt-1 flex items-center gap-1 text-sm font-bold text-black"><Check className="h-3.5 w-3.5" /> Verified</p></div><div className="hidden p-3.5 sm:block"><p className="text-[9px] font-mono uppercase tracking-widest text-gray-400">Voting</p><p className="mt-1 text-sm font-bold text-black">One signal</p></div></div>
      </header>
      <section className="pt-10" aria-labelledby="active-launches-heading"><div className="mb-5 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end"><div><h2 id="active-launches-heading" className="flex items-center gap-2 font-sans text-xl font-bold tracking-tight text-black"><Trophy className="h-4 w-4 text-[#8a641f]" /> Active launches</h2><p className="mt-1.5 text-xs text-gray-500">Upvote a product you want to see win. Each browser gets one signal per product.</p></div><div className="flex items-center gap-1 self-start rounded-sm border border-[#dcdcd3] bg-white p-1 shadow-[2px_2px_0_#e5e5dc] sm:self-auto"><button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-all active:scale-95 ${sort === "ranked" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Top ranked</button><button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider transition-all active:scale-95 ${sort === "newest" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Newest</button></div></div>{displayedProducts.length ? <RankedProducts products={displayedProducts} votes={votes} voted={voted} vote={vote} /> : <div className="rounded-sm border border-[#dcdcd3] bg-white p-10 text-center shadow-[3px_3px_0_#e5e5dc]"><Sparkles className="mx-auto h-5 w-5 text-gray-400" /><h2 className="mt-4 font-sans text-lg font-bold text-black">Be the first product on the board</h2><p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-gray-500">Launch your product to start today&apos;s conversation.</p><button onClick={() => setShowSubmission(true)} className="mt-5 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[2px_2px_0_#cfcfc5] active:translate-y-px active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>}</section>
      <div className="mt-12 grid grid-cols-1 gap-3 border-t border-[#e0e0d8] pt-8 sm:grid-cols-3"><div className="border border-[#e0e0d8] bg-white p-4 shadow-[2px_2px_0_#e5e5dc]"><Rocket className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Launch early</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Share what you are building while the story is still being written.</p></div><div className="border border-[#e0e0d8] bg-white p-4 shadow-[2px_2px_0_#e5e5dc]"><ArrowUp className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Find signal</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Surface products the community is curious enough to support.</p></div><div className="border border-[#e0e0d8] bg-white p-4 shadow-[2px_2px_0_#e5e5dc]"><Clock className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Keep shipping</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Every verified launch stays live for seven days.</p></div></div>
      <div className="mt-10 border-t border-[#e0e0d8] pt-6 text-center"><Link to="/" className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>
      {showSubmission && <LaunchSubmissionForm currentUser={currentUser} onClose={() => setShowSubmission(false)} onSignIn={onSignIn} onSubmitted={(launch) => { onSubmitted(launch); setShowSubmission(false); }} />}
    </motion.div>
  );
}
