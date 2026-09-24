import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, Clock, ExternalLink, Loader2, Mail, Plus, Rocket, Search, Trash2, Trophy } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LaunchRecord } from "../types";
import { adminFetch, auth } from "../firebase";
import { dateLabel, daysLeft, daysLeftLabel, timeOf } from "../launch-format";
import { useLaunchVotes } from "../launch-votes";
import CommentSection from "./CommentSection";
import VoteButton from "./VoteButton";

interface LaunchProduct {
  id: string;
  name: string;
  pitch: string;
  logo?: string;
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

// The board's admin: signed in as this address, every launch row shows a delete
// control. The server independently enforces the same address on
// DELETE /api/launches — this only decides whether the button is rendered.
const LAUNCH_ADMIN_EMAIL = "pranesh.shivaraj.k@gmail.com";

// Instant admin removal: the DELETE call is authoritative (it removes the
// launch from Firestore), the local filter just keeps the row hidden until the
// next refetch.
function useLaunchDeletion(launches: LaunchRecord[]) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const visible = useMemo(() => launches.filter((launch) => !dismissed.includes(launch.id)), [launches, dismissed]);
  const deleteSubmission = async (id: string) => {
    if (!window.confirm("Delete this launch from the board? This cannot be undone.")) return;
    try {
      const res = await adminFetch(`/api/launches?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setDismissed((prev) => [...prev, id]);
    } catch {
      window.alert("The launch could not be deleted. Please try again.");
    }
  };
  return { visible, deleteSubmission };
}

// One launch → the card shape shared by the board and the archive search. The
// card itself opens the launch's own page; the website is a separate, explicit
// link so the two destinations cannot be confused.
function toProduct(launch: LaunchRecord): LaunchProduct {
  const gallery = launch.gallery || [];
  return {
    id: `launch-${launch.id}`,
    name: launch.name,
    pitch: launch.tagline || launch.about,
    logo: launch.logoUrl || undefined,
    image: gallery[launch.mainImageIndex] || gallery[0] || undefined,
    category: launch.category,
    maker: "Independent maker",
    websiteUrl: launch.websiteUrl,
    launchDate: launch.launchDate,
    launchUntil: launch.launchUntil,
    votes: launch.votes || 0,
    internalHref: `/launch/${launch.id}`,
  };
}

// The board only ever shows launches that were actually submitted and are still
// within their one-week window — never directory companies backfilled as filler.
function toProducts(launches: LaunchRecord[]): LaunchProduct[] {
  return launches
    .filter((launch) => timeOf(launch.launchUntil) > Date.now())
    .map(toProduct);
}

// Board cards are square, so a square-ish logo reads better than a cropped
// screenshot there; the wide spotlight is the other way round. Each falls
// through to its alternate source, and only then to the initial tile — a stored
// URL can be dead (an upload that never reached durable storage, a favicon that
// moved), and a broken-image icon is never an acceptable end state.
function ProductImage({ product, large = false, compact = false, prefer = "logo" }: { product: LaunchProduct; large?: boolean; compact?: boolean; prefer?: "logo" | "screenshot" }) {
  const [sourceIndex, setSourceIndex] = useState(0);
  useEffect(() => { setSourceIndex(0); }, [product.id, prefer]);
  const ordered = prefer === "logo" ? [product.logo, product.image] : [product.image, product.logo];
  const sources = Array.from(new Set(ordered.filter((value): value is string => !!value)));
  const src = sources[sourceIndex];
  const fallbackLetter = (product.name || "?").charAt(0).toUpperCase();
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-sm border border-[#e0e0d8] bg-[#f2f2ec] ${large ? "h-56 sm:h-72" : compact ? "h-10 w-10 sm:h-12 sm:w-12" : "h-16 w-16 sm:h-[88px] sm:w-[88px]"}`}>
      {src
        ? <img src={src} alt={`${product.name} logo`} onError={() => setSourceIndex((index) => index + 1)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        : <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#ffffff_0,#e7e7df_42%,#d5d5cc_100%)]"><span className={large ? "text-5xl font-black text-gray-400" : compact ? "text-sm font-black text-gray-400" : "text-2xl font-black text-gray-400"}>{fallbackLetter}</span></div>}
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
    <div className={`flex w-11 shrink-0 items-center justify-center border-r sm:w-14 ${top ? RANK_PLATE[rank - 1] : "border-[#e0e0d8] bg-[#fafaf6]"}`}>
      <span className="font-mono text-lg font-black leading-none text-black">{String(rank).padStart(2, "0")}</span>
    </div>
  );
}

function LaunchCard({ product, rank, count, hasVoted, onVote, onDelete }: { product: LaunchProduct; rank: number; count: number; hasVoted: boolean; onVote: () => void; onDelete?: (id: string) => void }) {
  const isLoggedIn = !!auth.currentUser;
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();
  const isAdmin = userEmail === LAUNCH_ADMIN_EMAIL;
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
            </div>
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-gray-600">{product.pitch}</p>
            {/* Category, date and time left — nothing else. Verification is a
                board-wide guarantee (stated once above), so it does not need a
                badge on every row. */}
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-mono tracking-wide text-gray-500">
              <span className="max-w-[190px] truncate font-semibold text-gray-700">{product.category}</span>
              <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
              <span>{dateLabel(product.launchDate)}</span>
              {left !== null && <>
                <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
                {left <= 2
                  ? <span className="inline-flex items-center gap-1 rounded-sm border border-[#d8c9a8] bg-[#f6efe0] px-1.5 py-0.5 font-bold uppercase tracking-wider text-[#8a641f]"><Clock className="h-3 w-3" /> {daysLeftLabel(left)}</span>
                  : <span>{daysLeftLabel(left)}</span>}
              </>}
            </div>
          </div>
        </ProductLink>
        {/* Desktop keeps the vote on its own; on mobile it drops into the
            footer row instead, where there is room for it. */}
        <div className="hidden shrink-0 items-center px-4 sm:flex">
          <VoteButton label={product.name} count={count} hasVoted={hasVoted} onVote={onVote} />
        </div>
      </div>
      {/* The row above opens this launch's page, so the website needs its own
          explicit link — otherwise clicking a card would silently leave the site. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-[#f0f0ea] px-4 py-3 sm:px-5">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1"><CommentSection launchId={realLaunchId} isLoggedIn={isLoggedIn} userEmail={userEmail} /></div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="sm:hidden"><VoteButton label={product.name} count={count} hasVoted={hasVoted} onVote={onVote} /></div>
          {onDelete && isAdmin && <button type="button" onClick={() => onDelete(realLaunchId)} className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-red-500 transition-colors hover:text-red-700 hover:underline"><Trash2 className="h-3 w-3" /> Delete</button>}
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
function RankedProducts({ products, votes, voted, vote, onDelete }: { products: LaunchProduct[]; votes: Record<string, number>; voted: Record<string, boolean>; vote: (id: string) => void; onDelete: (id: string) => void }) {
  let lastDay = "";
  return (
    <div className="space-y-4">
      {products.map((product, index) => {
        const day = dayLabel(product.launchDate);
        const showStamp = day !== lastDay;
        lastDay = day;
        return (
          <div key={product.id} className={showStamp ? "pt-1" : undefined}>
            {showStamp && (
              <div className="mb-3 flex items-center gap-3">
                <span className="rounded-sm bg-black px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-widest text-white">{day}</span>
                <span aria-hidden="true" className="h-px flex-1 bg-[#e0e0d8]" />
              </div>
            )}
            <LaunchCard product={product} rank={index + 1} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} onDelete={onDelete} />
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
  const { visible, deleteSubmission } = useLaunchDeletion(launches);
  const products: LaunchProduct[] = useMemo(() => toProducts(visible), [visible]);
  const { votes, voted, vote } = useLaunchVotes();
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
            <div key={product.id}><LaunchCard product={product} rank={index + 1} count={(product.votes || 0) + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} onDelete={deleteSubmission} /></div>
          ))}
        </div>
      </div>
    </section>
  );
}

// The homepage's embedded launch leaderboard: one compact widget with the
// week's top five in rank order. It used to be a single giant featured card,
// but the board is a leaderboard, so it reads as one here too. A row opens the
// launch's own page (full gallery, comments and website link live there); the
// icon next to the vote opens the website directly, and the admin account gets
// a delete control.
export function LaunchSpotlight({ launches }: { launches: LaunchRecord[] }) {
  const { visible, deleteSubmission } = useLaunchDeletion(launches);
  const products = useMemo(() => toProducts(visible), [visible]);
  const { votes, voted, vote } = useLaunchVotes();
  const isAdmin = auth.currentUser?.email?.toLowerCase().trim() === LAUNCH_ADMIN_EMAIL;
  const top = useMemo(
    () => [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)).slice(0, 5),
    [products, votes]
  );
  if (top.length === 0) return null;

  return (
    <section className="mt-16 w-full border-t border-[#e0e0d8] pt-12" aria-labelledby="launch-spotlight-heading">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500"><Rocket className="h-4 w-4 text-black" /> Launch board</p>
            <h2 id="launch-spotlight-heading" className="font-sans text-2xl font-black tracking-tight text-black">What&apos;s launching now</h2>
            <p className="mt-1.5 text-xs text-gray-500">This week&apos;s verified launches, ranked live by community upvotes.</p>
          </div>
          <Link to="/launch" className="hidden shrink-0 items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] transition-all hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#dcdcd3] hover:border-black hover:text-black active:translate-y-[2px] active:shadow-none sm:inline-flex">See all launches <ArrowRight className="h-3 w-3" /></Link>
        </div>
        <ol className="overflow-hidden rounded-sm border border-[#e0e0d8] bg-white shadow-[3px_3px_0_#e5e5dc]">
          {top.map((product, index) => (
            <li key={product.id} className={`flex items-stretch ${index > 0 ? "border-t border-[#f0f0ea]" : ""} ${index === 0 ? "bg-[#fffdf3]" : "bg-white"}`}>
              <div className={`flex w-10 shrink-0 items-center justify-center border-r sm:w-14 ${index < 3 ? RANK_PLATE[index] : "border-[#e0e0d8] bg-[#fafaf6]"}`}>
                <span className="font-mono text-sm font-black leading-none text-black">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <ProductLink product={product} className="group flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 sm:px-4">
                <ProductImage product={product} compact />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-sans text-[15px] font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>
                    {index === 0 && <span className="hidden shrink-0 items-center gap-1 rounded-sm border border-[#e6c45c] bg-[#ffd43b] px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-widest text-black sm:inline-flex"><Trophy className="h-2.5 w-2.5" /> Featured</span>}
                  </div>
                  <p className="mt-0.5 truncate text-xs leading-relaxed text-gray-600">{product.pitch}</p>
                </div>
                <span className="hidden shrink-0 text-[10px] font-mono uppercase tracking-wider text-gray-400 lg:block">{dateLabel(product.launchDate)}</span>
              </ProductLink>
              <div className="flex shrink-0 items-center gap-2.5 pr-3 sm:pr-4">
                {isAdmin && <button type="button" onClick={() => deleteSubmission(product.id.replace("launch-", ""))} aria-label={`Delete ${product.name}`} className="text-red-400 transition-colors hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>}
                <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "noopener noreferrer" : undefined} aria-label={`Visit ${product.name} website`} className="text-gray-400 transition-colors hover:text-black"><ExternalLink className="h-3.5 w-3.5" /></a>
                <VoteButton label={product.name} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} />
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 text-center sm:hidden">
          <Link to="/launch" className="inline-flex items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] active:translate-y-[2px] active:shadow-none">See all launches <ArrowRight className="h-3 w-3" /></Link>
        </div>
      </div>
    </section>
  );
}

// Below the board: search over every verified launch, not just the active
// week. A launch drops off the leaderboard when its seven-day window ends but
// its own page stays up — this is how people find those past projects again.
function LaunchArchiveSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LaunchProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      setSearched(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/launches?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : []))
        .then((data: LaunchRecord[]) => {
          if (controller.signal.aborted) return;
          setResults(Array.isArray(data) ? data.map(toProduct) : []);
          setSearched(true);
          setSearching(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setResults([]);
          setSearched(true);
          setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <section className="pt-12" aria-labelledby="launch-archive-heading">
      <div className="mb-5 border-b border-[#e0e0d8] pb-4">
        <h2 id="launch-archive-heading" className="font-sans text-xl font-bold tracking-tight text-black">Find a past launch</h2>
        <p className="mt-1.5 text-xs text-gray-500">A launch leaves the leaderboard when its week ends, but its page stays up. Search every product that has launched on StartupWiki.</p>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, tagline, or category…"
          aria-label="Search launches"
          className="w-full rounded-sm border border-[#e0e0d8] bg-white py-3 pl-10 pr-3.5 text-sm text-black placeholder:text-gray-400 shadow-[2px_2px_0_#e5e5dc] outline-none transition-all focus:border-black focus:shadow-[3px_3px_0_#dcdcd3]"
        />
      </div>
      <div className="mt-4">
        {searching ? (
          <p className="flex items-center gap-2 text-xs text-gray-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching launches…</p>
        ) : searched && results.length === 0 ? (
          <p className="text-xs text-gray-500">No launches match “{query.trim()}”. Try a product name, a category, or a word from the tagline.</p>
        ) : results.length > 0 ? (
          <ul className="space-y-3">
            {results.map((product) => {
              const left = daysLeft(product.launchUntil);
              return (
                <li key={product.id}>
                  <ProductLink product={product} className="group flex items-center gap-3 rounded-sm border border-[#e0e0d8] bg-white p-3 shadow-[2px_2px_0_#e5e5dc] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#cfcfc5] hover:shadow-[3px_3px_0_#dcdcd3]">
                    <ProductImage product={product} />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-sans text-[15px] font-bold tracking-tight text-black group-hover:underline">{product.name}</h3>
                      <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-gray-600">{product.pitch}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-mono tracking-wide text-gray-500">
                        <span className="max-w-[190px] truncate font-semibold text-gray-700">{product.category}</span>
                        <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
                        <span>{dateLabel(product.launchDate)}</span>
                        <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
                        {left === null
                          ? <span className="uppercase tracking-wider">Week ended</span>
                          : <span className="uppercase tracking-wider text-emerald-700">Live on the board</span>}
                      </div>
                    </div>
                  </ProductLink>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-gray-500">Type at least two characters — the search covers active launches and every past launch.</p>
        )}
      </div>
    </section>
  );
}

export default function LaunchPage({ launches }: LaunchPageProps) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const { visible, deleteSubmission } = useLaunchDeletion(launches);
  const products = useMemo(() => toProducts(visible), [visible]);
  const { votes, voted, vote } = useLaunchVotes();
  const displayedProducts = useMemo(() => sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : [...products].sort((a, b) => (b.votes + (votes[b.id] || 0)) - (a.votes + (votes[a.id] || 0)) || timeOf(b.launchDate) - timeOf(a.launchDate)), [products, sort, votes]);

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-10 md:py-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-7 flex items-center gap-1.5 text-[11px] font-mono text-gray-400" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span><span className="font-semibold text-black">Launch</span></nav>
      {/* Just the ask and the button: the shelf-life, blog feature and backlink
          promise all live in the sentence below, so repeating them as a strip of
          chips above the board only added noise. */}
      <header className="pb-8">
        <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end"><div className="max-w-2xl"><h1 className="font-sans text-4xl font-black tracking-[-0.045em] text-black sm:text-5xl">New products, <span className="bg-[linear-gradient(transparent_58%,#ffd43b_58%,#ffd43b_94%,transparent_94%)]">freshly shipped.</span></h1><p className="mt-4 max-w-xl text-sm leading-relaxed text-gray-500">Every launch gets a full week on the leaderboard in front of 10k+ monthly visits. Top products are featured in the StartupWiki blog, and you keep your backlink even after the week ends.</p></div><button onClick={() => navigate('/launch/submit')} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all duration-150 hover:-translate-y-0.5 hover:bg-gray-800 hover:shadow-[5px_5px_0_#dcdcd3] active:translate-y-[2px] active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button></div>
      </header>
      <section className="pt-9" aria-labelledby="active-launches-heading">
        <div className="mb-5 flex flex-col justify-between gap-4 border-b border-[#e0e0d8] pb-4 sm:flex-row sm:items-end">
          <div>
            <h2 id="active-launches-heading" className="font-sans text-xl font-bold tracking-tight text-black">Active launches</h2>
            <p className="mt-1.5 text-xs text-gray-500">Every launch here passed badge verification. One upvote per product per browser.</p>
          </div>
          <div className="flex items-center gap-1 self-start rounded-sm border border-[#e0e0d8] bg-white p-1 shadow-[2px_2px_0_#e5e5dc] sm:self-auto">
            <button onClick={() => setSort("ranked")} className={`rounded-sm px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-all active:translate-y-px ${sort === "ranked" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Top ranked</button>
            <button onClick={() => setSort("newest")} className={`rounded-sm px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-all active:translate-y-px ${sort === "newest" ? "bg-black text-white shadow-[1px_1px_0_#dcdcd3]" : "text-gray-500 hover:text-black"}`}>Newest</button>
          </div>
        </div>
        {displayedProducts.length ? <RankedProducts products={displayedProducts} votes={votes} voted={voted} vote={vote} onDelete={deleteSubmission} /> : (
          <div className="rounded-sm border border-[#e0e0d8] bg-white p-10 text-center shadow-[3px_3px_0_#e5e5dc] sm:p-14">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-[#e6c45c] bg-[#ffd43b] text-black shadow-[3px_3px_0_#e6c45c]"><Rocket className="h-5 w-5" /></span>
            <h2 className="mt-5 font-sans text-xl font-bold text-black">No launches live right now</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">The board is empty this week. Be the first: embed the Featured on StartupWiki button, verify it, and your product holds the top slot for seven days.</p>
            <button onClick={() => navigate('/launch/submit')} className="mt-6 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 hover:shadow-[5px_5px_0_#cfcfc5] active:translate-y-[2px] active:shadow-none"><Plus className="h-3.5 w-3.5" /> Submit a launch</button>
          </div>
        )}
      </section>
      <LaunchArchiveSearch />
      <SubstackPromoCard />
      <div className="mt-12 border-t border-[#e0e0d8] pt-8">
        <div className="text-center"><Link to="/" className="text-[11px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">← Back to directory</Link></div>
      </div>
    </motion.div>
  );
}
