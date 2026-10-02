import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, Clock, ExternalLink, Loader2, Mail, Plus, Rocket, Search, Trash2, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { LaunchRecord } from "../types";
import { adminFetch, auth } from "../firebase";
import { dateLabel, daysLeft, daysLeftLabel, timeOf } from "../launch-format";
import { isBoardLaunch, rankLaunches } from "../launch-ranking";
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

// The board shows every verified launch for good — a product never ages off
// when its featured week ends. Only badge verification gates membership, so
// directory companies backfilled as filler still never appear.
function toProducts(launches: LaunchRecord[]): LaunchProduct[] {
  return launches.filter(isBoardLaunch).map(toProduct);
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
  return <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "nofollow noopener noreferrer" : undefined} className={className}>{children}</a>;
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
    <article className={`group relative flex flex-col overflow-hidden rounded-lg border bg-white transition-all duration-150 hover:-translate-y-0.5 ${isLeader ? "border-[#e6c45c] shadow-[3px_3px_0_#f0dfae] hover:shadow-[5px_5px_0_#f0dfae]" : "border-[#e0e0d8] shadow-[2px_2px_0_#e5e5dc] hover:border-[#cfcfc5] hover:shadow-[4px_4px_0_#e5e5dc]"}`}>
      <div className="flex items-stretch">
        <RankMedal rank={rank} />
        <ProductLink product={product} className="flex min-w-0 flex-1 gap-3 p-4 sm:gap-5 sm:p-5">
          <ProductImage product={product} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-sans text-[17px] font-bold tracking-tight text-black group-hover:underline sm:text-lg">{product.name}</h3>
              {isLeader && <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4c2] px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-wide text-[#705018]"><Trophy className="h-3 w-3" /> Top launch</span>}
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
          <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "nofollow noopener noreferrer" : undefined} className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">Visit site <ExternalLink className="h-3 w-3" /></a>
        </div>
      </div>
    </article>
  );
}

// Board list — a flat ranked stack. Preserve global ranks when filtered or sorted.
function RankedProducts({ products, ranks, votes, voted, vote, onDelete }: { products: LaunchProduct[]; ranks?: Record<string, number>; votes: Record<string, number>; voted: Record<string, boolean>; vote: (id: string) => void; onDelete: (id: string) => void }) {
  return (
    <div className="space-y-4">
      {products.map((product, index) => (
        <div key={product.id}><LaunchCard product={product} rank={ranks?.[product.id] ?? index + 1} count={product.votes + (votes[product.id] || 0)} hasVoted={!!voted[product.id]} onVote={() => vote(product.id)} onDelete={onDelete} /></div>
      ))}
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
          <a href={SUBSTACK_URL} target="_blank" rel="nofollow noopener noreferrer" className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-sm border border-[#cfcfc5] bg-white px-4 py-2.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 shadow-[2px_2px_0_#e5e5dc] transition-all duration-150 hover:-translate-y-0.5 hover:border-black hover:text-black hover:shadow-[3px_3px_0_#e5e5dc] active:translate-y-0 active:shadow-none">Check it out on Substack <ArrowRight className="h-3 w-3" /></a>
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
    () => rankLaunches(products, votes).slice(0, 5),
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
// top five in rank order. It used to be a single giant featured card,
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
    () => rankLaunches(products, votes).slice(0, 5),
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
            <p className="mt-1.5 text-xs text-gray-500">Verified launches ranked live by community upvotes — newest gets a decaying boost.</p>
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
                <a href={product.websiteUrl || "/launch"} target={product.websiteUrl ? "_blank" : undefined} rel={product.websiteUrl ? "nofollow noopener noreferrer" : undefined} aria-label={`Visit ${product.name} website`} className="text-gray-400 transition-colors hover:text-black"><ExternalLink className="h-3.5 w-3.5" /></a>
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

// Below the board: search over every verified launch on the board.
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
        <p className="mt-1.5 text-xs text-gray-500">Search every product that has launched on StartupWiki.</p>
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
                        {left !== null && <>
                          <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />
                          <span className="uppercase tracking-wider text-emerald-700">New this week</span>
                        </>}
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
  const [sort, setSort] = useState<"ranked" | "newest">("ranked");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const { visible, deleteSubmission } = useLaunchDeletion(launches);
  const products = useMemo(() => toProducts(visible), [visible]);
  const { votes, voted, vote } = useLaunchVotes();
  const rankedProducts = useMemo(() => rankLaunches(products, votes), [products, votes]);
  const ranks = useMemo(() => Object.fromEntries(rankedProducts.map((product, index) => [product.id, index + 1])), [rankedProducts]);
  const categories = useMemo(() => [...new Set(products.map((product) => product.category))].sort(), [products]);
  const newThisWeek = products.filter((product) => daysLeft(product.launchUntil) !== null).length;
  const displayedProducts = useMemo(() => {
    const sorted = sort === "newest" ? [...products].sort((a, b) => timeOf(b.launchDate) - timeOf(a.launchDate)) : rankedProducts;
    const term = query.trim().toLowerCase();
    return sorted.filter((product) => (!category || product.category === category)
      && (!term || `${product.name} ${product.pitch} ${product.category}`.toLowerCase().includes(term)));
  }, [products, rankedProducts, sort, query, category]);
  const clearFilters = () => { setQuery(""); setCategory(""); };

  return (
    <motion.div className="mx-auto w-full max-w-5xl px-4 py-8 md:py-12" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-6 flex items-center gap-2 text-[11px] font-mono text-gray-500" aria-label="Breadcrumb"><Link to="/" className="hover:text-black hover:underline">Home</Link><span aria-hidden="true">/</span><span className="font-semibold text-black">Launch</span></nav>
      <header className="overflow-hidden rounded-lg border border-[#ddd9ca] bg-[#faf6e9] shadow-[4px_4px_0_#e5e5dc]">
        <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#705018]"><Rocket className="h-4 w-4" /> Built by makers. Backed by you.</p>
            <h1 className="font-sans text-4xl font-black leading-[1.08] tracking-[-0.045em] text-black sm:text-5xl">Small teams.<br /><span className="bg-[linear-gradient(transparent_58%,#ffd43b_58%,#ffd43b_94%,transparent_94%)]">Big new ideas.</span></h1>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-gray-600">Discover what makers are shipping, find your next favorite tool, and give great products a boost.</p>
          </div>
          <div className="max-w-xs rounded-lg border border-[#e3dcc5] bg-white/80 p-5 md:w-64">
            <h2 className="text-base font-bold tracking-tight text-black">Made something great?</h2>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">Put it in front of 10k+ monthly visits. Your listing stays, and top products get featured on our blog.</p>
            <Link to="/launch/submit" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#d6d0bd] transition-all hover:-translate-y-0.5 hover:bg-gray-800 active:translate-y-[2px] active:shadow-none"><Plus className="h-4 w-4" /> Submit a launch</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 border-t border-[#e3dcc5] bg-white/50 px-6 py-4 text-xs text-gray-600 sm:px-9">
          <span><strong className="font-mono text-black">{products.length}</strong> products on the board</span>
          <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" /><strong className="font-mono text-black">{newThisWeek}</strong> new this week</span>
          <span className="inline-flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-[#8a641f]" /> Community ranked</span>
        </div>
      </header>

      <section className="pt-10" aria-labelledby="active-launches-heading">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 id="active-launches-heading" className="font-sans text-2xl font-bold tracking-tight text-black">Explore the launch board</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-500">Upvote your favorites. Fresh launches get a boost.</p>
          </div>
          <div className="inline-flex items-center gap-1 self-start rounded-md border border-[#e0e0d8] bg-white p-1" role="group" aria-label="Sort launches">
            <button type="button" aria-pressed={sort === "ranked"} onClick={() => setSort("ranked")} className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${sort === "ranked" ? "bg-black text-white" : "text-gray-500 hover:bg-[#f6f6ef] hover:text-black"}`}><Trophy className="h-3 w-3" /> Top ranked</button>
            <button type="button" aria-pressed={sort === "newest"} onClick={() => setSort("newest")} className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${sort === "newest" ? "bg-black text-white" : "text-gray-500 hover:bg-[#f6f6ef] hover:text-black"}`}><Clock className="h-3 w-3" /> Newest</button>
          </div>
        </div>
        <div className="mb-6 rounded-lg border border-[#e0e0d8] bg-[#fafaf6] p-3 sm:p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a product, idea, or category…" aria-label="Filter the launch board" className="w-full rounded-md border border-[#e0e0d8] bg-white py-3 pl-10 pr-4 text-sm text-black outline-none transition-colors placeholder:text-gray-400 focus:border-black focus:ring-2 focus:ring-[#ffd43b]/40" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {["", ...categories].map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)} className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${category === value ? "border-black bg-black text-white" : "border-[#e0e0d8] bg-white text-gray-600 hover:border-gray-400 hover:text-black"}`}>{value || "All products"}</button>)}
          </div>
        </div>
        <div className="mb-4 flex items-center justify-between gap-3 text-[11px] text-gray-500">
          <p role="status">Showing {displayedProducts.length} of {products.length} products</p>
          {(query || category) && <button type="button" onClick={clearFilters} className="font-medium text-black underline underline-offset-4 hover:text-gray-600">Clear filters</button>}
        </div>
        {displayedProducts.length ? <RankedProducts products={displayedProducts} ranks={ranks} votes={votes} voted={voted} vote={vote} onDelete={deleteSubmission} /> : (
          <div className="rounded-lg border border-dashed border-[#d4d4c9] bg-white px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#e6c45c] bg-[#ffd43b] text-black shadow-[3px_3px_0_#e6c45c]">{products.length ? <Search className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}</span>
            <h3 className="mt-5 font-sans text-xl font-bold text-black">{products.length ? "No matching products" : "The next great idea could be yours"}</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">{products.length ? "Try a different search or category to find your next favorite." : "Be the first to launch. Add the StartupWiki badge to your site, verify it, and share what you’ve built."}</p>
            {products.length ? <button type="button" onClick={clearFilters} className="mt-5 rounded-sm border border-[#d4d4c9] px-4 py-2.5 text-xs font-semibold hover:bg-[#f6f6ef]">Clear filters</button> : <Link to="/launch/submit" className="mt-6 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white hover:bg-gray-800"><Plus className="h-4 w-4" /> Submit a launch</Link>}
          </div>
        )}
        <p className="mt-5 text-center text-[11px] leading-relaxed text-gray-500">Every listed product has verified its StartupWiki badge. One upvote per product per browser.</p>
      </section>
      <LaunchArchiveSearch />
      <SubstackPromoCard />
      <div className="mt-12 border-t border-[#e0e0d8] pt-8 text-center"><Link to="/" className="text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500 hover:text-black hover:underline">← Back to directory</Link></div>
    </motion.div>
  );
}
