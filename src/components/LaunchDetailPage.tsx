import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowUpRight, Check, Clock, ExternalLink, Loader2, Rocket } from "lucide-react";
import { Link } from "react-router-dom";
import { LaunchRecord } from "../types";
import { auth } from "../firebase";
import { dateLabel, daysLeft, daysLeftLabel, timeOf } from "../launch-format";
import { useLaunchVotes } from "../launch-votes";
import CommentSection from "./CommentSection";
import VoteButton from "./VoteButton";

interface LaunchDetailPageProps {
  launchId: string;
  // The board's list already holds most of the record, so the page can paint a
  // real header immediately and let the full record (whole gallery) arrive after.
  launches: LaunchRecord[];
}

function MetaDot() {
  return <span aria-hidden="true" className="h-3 w-px bg-[#dcdcd3]" />;
}

export default function LaunchDetailPage({ launchId, launches }: LaunchDetailPageProps) {
  const fromBoard = launches.find((item) => item.id === launchId) || null;
  const [launch, setLaunch] = useState<LaunchRecord | null>(fromBoard);
  const [loading, setLoading] = useState(!fromBoard);
  const [notFound, setNotFound] = useState(false);
  const { votes, voted, vote } = useLaunchVotes();

  useEffect(() => {
    let cancelled = false;
    setLaunch(launches.find((item) => item.id === launchId) || null);
    setNotFound(false);
    setLoading(true);

    fetch(`/api/launches?id=${encodeURIComponent(launchId)}`)
      .then(async (res) => {
        if (res.status === 404) throw new Error("not-found");
        if (!res.ok) throw new Error("failed");
        return res.json();
      })
      .then((data: LaunchRecord) => { if (!cancelled) { setLaunch(data); setNotFound(false); } })
      .catch((error: Error) => { if (!cancelled) setNotFound(error.message === "not-found"); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [launchId, launches]);

  useEffect(() => {
    if (launch) document.title = `${launch.name} — StartupWiki launch board`;
  }, [launch]);

  const voteKey = `launch-${launchId}`;
  const count = (launch?.votes || 0) + (votes[voteKey] || 0);
  const hasVoted = !!voted[voteKey];
  const left = launch ? daysLeft(launch.launchUntil) : null;
  const ended = !!launch && !left && timeOf(launch.launchUntil) > 0;
  const gallery = launch?.gallery || [];
  const orderedGallery = launch ? [...gallery.slice(launch.mainImageIndex || 0), ...gallery.slice(0, launch.mainImageIndex || 0)] : [];
  const isLoggedIn = !!auth.currentUser;
  const userEmail = auth.currentUser?.email?.toLowerCase().trim();

  return (
    <motion.div className="mx-auto w-full max-w-4xl px-4 py-10 md:py-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <nav className="mb-7 flex items-center gap-1.5 text-[11px] font-mono text-gray-400" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-black hover:underline">Home</Link><span>›</span>
        <Link to="/launch" className="hover:text-black hover:underline">Launch</Link><span>›</span>
        <span className="truncate font-semibold text-black">{launch?.name || "Launch"}</span>
      </nav>

      {notFound && !launch ? (
        <div className="rounded-sm border border-[#e0e0d8] bg-white p-10 text-center shadow-[3px_3px_0_#e5e5dc] sm:p-14">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-[#e0e0d8] bg-[#fafaf6] text-gray-400"><Rocket className="h-5 w-5" /></span>
          <h1 className="mt-5 font-sans text-xl font-bold text-black">That launch isn&apos;t here</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">The link may be wrong, or the launch was taken off the board because the badge was removed from its site.</p>
          <Link to="/launch" className="mt-6 inline-flex items-center gap-2 rounded-sm bg-black px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 active:translate-y-[2px] active:shadow-none"><ArrowLeft className="h-3.5 w-3.5" /> Back to the board</Link>
        </div>
      ) : !launch ? (
        <div className="flex items-center gap-2 rounded-sm border border-[#e0e0d8] bg-white p-8 text-sm text-gray-500 shadow-[3px_3px_0_#e5e5dc]"><Loader2 className="h-4 w-4 animate-spin" /> Loading launch…</div>
      ) : (
        <>
          <header className="border-b border-[#dcdcd3] pb-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#e0e0d8] bg-[#f2f2ec] shadow-[2px_2px_0_#e5e5dc]">
                {launch.logoUrl
                  ? <img src={launch.logoUrl} alt={`${launch.name} logo`} className="h-full w-full object-cover" />
                  : <span className="text-3xl font-black text-gray-400">{(launch.name || "?").charAt(0).toUpperCase()}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="font-sans text-3xl font-black tracking-[-0.04em] text-black sm:text-4xl">{launch.name}</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">{launch.tagline}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[11px] font-mono tracking-wide text-gray-500">
                  <span className="font-semibold text-gray-700">{launch.category}</span>
                  <MetaDot />
                  <span>Launched {dateLabel(launch.launchDate)}</span>
                  <MetaDot />
                  {ended
                    ? <span className="font-bold uppercase tracking-wider text-gray-500">Week ended</span>
                    : left !== null && (left <= 2
                      ? <span className="inline-flex items-center gap-1 rounded-sm border border-[#d8c9a8] bg-[#f6efe0] px-1.5 py-0.5 font-bold uppercase tracking-wider text-[#8a641f]"><Clock className="h-3 w-3" /> {daysLeftLabel(left)}</span>
                      : <span>{daysLeftLabel(left)}</span>)}
                  <MetaDot />
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5" /> Badge verified</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <VoteButton label={launch.name} count={count} hasVoted={hasVoted} onVote={() => vote(voteKey)} large />
                <a href={launch.websiteUrl} target="_blank" rel="nofollow noopener noreferrer" className="inline-flex items-center gap-2 rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#cfcfc5] transition-all duration-150 hover:-translate-y-0.5 hover:bg-gray-800 hover:shadow-[5px_5px_0_#dcdcd3] active:translate-y-[2px] active:shadow-none">
                  Visit site <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </header>

          <section className="pt-8" aria-labelledby="launch-about-heading">
            <h2 id="launch-about-heading" className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400">About this launch</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-700">{launch.about || launch.longDescription}</p>
          </section>

          {orderedGallery.length > 0 && (
            <section className="pt-9" aria-labelledby="launch-shots-heading">
              <h2 id="launch-shots-heading" className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400">
                Screenshots <span className="font-normal normal-case tracking-normal text-gray-400">· {orderedGallery.length}</span>
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {orderedGallery.map((image, index) => (
                  <a key={`${image.slice(-24)}-${index}`} href={image} target="_blank" rel="nofollow noopener noreferrer" className="group block overflow-hidden rounded-sm border border-[#e0e0d8] bg-white shadow-[2px_2px_0_#e5e5dc] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#cfcfc5] hover:shadow-[4px_4px_0_#e5e5dc]">
                    <img src={image} alt={`${launch.name} screenshot ${index + 1}`} className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="pt-9" aria-labelledby="launch-comments-heading">
            <h2 id="launch-comments-heading" className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400">Discussion</h2>
            <div className="mt-3 rounded-sm border border-[#e0e0d8] bg-white px-4 py-3 shadow-[2px_2px_0_#e5e5dc]">
              <CommentSection launchId={launch.id} isLoggedIn={isLoggedIn} userEmail={userEmail} />
            </div>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#e0e0d8] pt-6">
            <Link to="/launch" className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline"><ArrowLeft className="h-3 w-3" /> Back to the board</Link>
            {loading && <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-gray-400"><Loader2 className="h-3 w-3 animate-spin" /> Loading details</span>}
            <a href={launch.websiteUrl} target="_blank" rel="nofollow noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black hover:underline">Website <ExternalLink className="h-3 w-3" /></a>
          </div>
        </>
      )}
    </motion.div>
  );
}
