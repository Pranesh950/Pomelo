import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowUp, Clock, ExternalLink, Plus, Rocket, Sparkles, Trophy } from "lucide-react";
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

function useVotes(products: LaunchProduct[]) {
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
  return <button onClick={(event) => { event.preventDefault(); event.stopPropagation(); onVote(); }} aria-label={`${hasVoted ? "Voted for" : "Upvote"} ${product.name}`} className={`group/vote flex shrink-0 flex-col items-center justify-center rounded-sm border transition-all cursor-pointer ${large ? "min-w-[64px] px-3 py-2" : "min-w-[48px] px-2 py-1.5"} ${hasVoted ? "border-black bg-black text-white" : "border-[#e0e0d8] bg-white text-gray-500 hover:border-black hover:text-black"}`}><ArrowUp className={`group-hover/vote:-translate-y-0.5 transition-transform ${large ? "h-4 w-4" : "h-3.5 w-3.5"}`} /><span className="mt-0.5 text-[10px] font-mono font-bold">{count}</span></button>;
}

function ProductImage({ product, large = false }: { product: LaunchProduct; large?: boolean }) {
  return <div className={`relative overflow-hidden border-b border-[#e0e0d8] bg-[#ecece5] ${large ? "h-52 sm:h-64" : "h-28"}`}>{product.image ? <img src={product.image} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]"><span className={large ? "text-7xl" : "text-4xl"}>{product.emoji}</span></div>}<span className="absolute left-3 top-3 rounded-sm bg-black/75 px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-wider text-white">{product.category}</span></div>;
}

function ProductLink({ product, children, className }: { product: LaunchProduct; children: ReactNode; className?: string }) {
  if (product.internalHref) return <Link to={product.internalHref} className={className}>{children}</Link>;
  return <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} className={className}>{children}</a>;
}

function LaunchCard({ product, rank, count, hasVoted, onVote }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void }) {
  return <ProductLink product={product} className="group flex min-h-[154px] overflow-hidden rounded-sm border border-[#e0e0d8] bg-white transition-all hover:border-black hover:shadow-md"><div className="flex w-12 shrink-0 flex-col items-center border-r border-[#e0e0d8] bg-[#fafaf5] pt-5"><span className="text-[9px] font-mono font-bold tracking-widest text-gray-400">#{String(rank).padStart(2, "0")}</span><span className="mt-4 text-xl">{product.emoji}</span></div><div className="min-w-0 flex-1 p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-sans text-base font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>{rank === 1 && <span className="inline-flex items-center gap-1 rounded-sm border border-[#ead77e] bg-[#fff4c2] px-1.5 py-0.5 text-[8px] font-mono font-bold uppercase tracking-wider text-[#705018]"><Trophy className="h-2.5 w-2.5" /> Top launch</span>}</div><p className="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-600">{product.pitch}</p></div><VoteButton product={product} count={count} hasVoted={hasVoted} onVote={onVote} /></div><div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] font-mono uppercase tracking-wider text-gray-400"><span>{product.maker}</span><span className="text-gray-300">·</span><span>{dateLabel(product.launchDate)}</span><span className="text-gray-300">·</span><span className="inline-flex items-center gap-1 text-black group-hover:underline">View launch <ArrowRight className="h-3 w-3" /></span></div></div></ProductLink>;
}

export function LaunchSpotlight({ launches, microCompanies, startups }: { launches: LaunchRecord[]; microCompanies: MicroCompany[]; startups: Startup[] }) {
  const products = useMemo(() => toProducts(launches, microCompanies, startups), [launches, microCompanies, startups]);
  const { votes, voted, vote } = useVotes(products);
  const topProduct = products[0];
  if (!topProduct) return null;
  return <section className="w-full mt-16 border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-spotlight-heading"><div className="mx-auto max-w-5xl px-4"><div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Rocket className="h-4 w-4 text-black" /> Launch board</div><h2 id="launch-spotlight-heading" className="font-sans text-2xl font-black tracking-tight text-black">What&apos;s launching now</h2><p className="mt-1.5 max-w-xl text-xs leading-relaxed text-gray-500">The top verified product on the StartupWiki launch board.</p></div><Link to="/launch" className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#e0e0d8] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 hover:border-black hover:text-black">See all launches <ArrowRight className="h-3 w-3" /></Link></div><div className="group overflow-hidden rounded-sm border border-[#e0e0d8] bg-white"><div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr]"><ProductImage product={topProduct} large /><div className="flex flex-col justify-center p-6 sm:p-8"><div className="flex items-start justify-between gap-4"><div><span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-400">#01 · Featured launch</span><h3 className="mt-2 font-sans text-2xl font-black tracking-tight text-black">{topProduct.name}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{topProduct.pitch}</p></div><VoteButton product={topProduct} count={(topProduct.votes || 0) + (votes[topProduct.id] || 0)} hasVoted={!!voted[topProduct.id]} onVote={() => vote(topProduct.id)} large /></div><div className="mt-6 flex flex-wrap items-center gap-2 text-[9px] font-mono uppercase tracking-wider text-gray-400"><span className="rounded-sm border border-[#e0e0d8] bg-[#f6f6ef] px-2 py-1">{topProduct.category}</span><span>{dateLabel(topProduct.launchDate)}</span><ProductLink product={topProduct} className="ml-auto inline-flex items-center gap-1 font-bold text-black hover:underline">Explore product <ExternalLink className="h-3 w-3" /></ProductLink></div></div></div></div></div></section>;
}

export default function LaunchPage({ launches, microCompanies, startups, currentUser, onSignIn, onSubmitted }: LaunchPageProps) {
  const [showSubmission, setShowSubmission] = useState(false);
  const products = useMemo(() => toProducts(launches, microCompanies, startups), [launches, microCompanies, startups]);
  const { votes, voted, vote } = useVotes(products);
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const displayedProducts = useMemo(() => sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)), [products, sort, votes]);

  return <motion.div className="mx-auto w-full max-w-5xl px-4 py-12 md:py-20" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}><nav className="mb-5 flex items-center gap-1.5 text-[10px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav><div className="relative overflow-hidden rounded-sm border border-[#e0e0d8] bg-[#111111] px-6 py-10 text-white sm:px-10 md:py-14"><div className="absolute -right-20 -top-28 h-72 w-72 rounded-full border border-white/10" /><div className="absolute -right-4 -top-12 h-48 w-48 rounded-full border border-white/10" /><div className="relative max-w-2xl"><div className="mb-4 inline-flex items-center gap-2 rounded-sm border border-white/20 bg-white/10 px-2.5 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-white/75"><Sparkles className="h-3 w-3 text-[#fff4c2]" /> The StartupWiki launch board</div><h1 className="font-sans text-4xl font-black tracking-[-0.04em] text-white sm:text-5xl">Find the next product worth talking about.</h1><p className="mt-4 max-w-xl text-sm leading-relaxed text-white/65">A community-powered launch feed for independent makers and ambitious startups. Discover what just shipped, give it a signal, and follow the teams building it.</p><div className="mt-7 flex flex-wrap items-center gap-3"><button onClick={() => setShowSubmission(true)} className="inline-flex items-center gap-2 rounded-sm bg-white px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-black hover:bg-[#fff4c2]"><Plus className="h-3.5 w-3.5" /> Submit a launch</button><span className="text-[10px] font-mono uppercase tracking-wider text-white/45">Verified badge required · live for one week</span></div></div></div><div className="mt-12 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end"><div><div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Trophy className="h-4 w-4 text-[#8a641f]" /> Active launches</div><p className="mt-1.5 text-xs text-gray-500">Upvote a product you want to see win. One vote per browser.</p></div><div className="flex items-center gap-1 rounded-sm border border-[#e0e0d8] bg-white p-1"><button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider ${sort === "ranked" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Top ranked</button><button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider ${sort === "newest" ? "bg-black text-white" : "text-gray-500 hover:text-black"}`}>Newest</button></div></div>{displayedProducts.length ? <div className="mt-5 space-y-3">{displayedProducts.map((product, index) => <div key={product.id}><LaunchCard product={product} rank={index + 1} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} /></div>)}</div> : <div className="mt-5 rounded-sm border border-[#e0e0d8] bg-white p-10 text-center"><Rocket className="mx-auto h-5 w-5 text-gray-400" /><h2 className="mt-4 font-sans text-lg font-bold text-black">Be the first product on the board</h2><p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-gray-500">Launch your product to start today&apos;s conversation.</p><button onClick={() => setShowSubmission(true)} className="mt-5 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>}<div className="mt-12 grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><Rocket className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Launch early</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Share what you are building while the story is still being written.</p></div><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><ArrowUp className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Find signal</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Surface products the community is curious enough to support.</p></div><div className="rounded-sm border border-[#e0e0d8] bg-white p-4"><Clock className="h-4 w-4 text-black" /><h3 className="mt-3 text-sm font-bold text-black">Keep shipping</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">Every verified launch stays live for seven days.</p></div></div><div className="mt-10 border-t border-[#e0e0d8] pt-6 text-center"><Link to="/" className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>{showSubmission && <LaunchSubmissionForm currentUser={currentUser} onClose={() => setShowSubmission(false)} onSignIn={onSignIn} onSubmitted={(launch) => { onSubmitted(launch); setShowSubmission(false); }} />}</motion.div>;
}
