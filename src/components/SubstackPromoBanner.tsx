import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronLeft, ChevronRight, Mail, X } from "lucide-react";
import { SUBSTACK_PROMOS } from "../substack-promos";

const ROTATE_MS = 6000;
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000; // 1 week
const DISMISS_KEY = "startupwiki:substackPromoDismissedUntil";

/**
 * Slim, auto-rotating promotion banner for partner Substack newsletters.
 *
 * - Shows ONE promo at a time and rotates every few seconds, so a long list
 *   of promos never stacks up and crowds the page.
 * - Sits directly under the top nav and scrolls away with the page.
 * - Dismissible for a week (remembered in localStorage).
 * - Renders nothing when there are no promos configured or after dismissal.
 */
export default function SubstackPromoBanner() {
  const promos = SUBSTACK_PROMOS;

  const [index, setIndex] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
    } catch {
      return false;
    }
  });

  // Respect prefers-reduced-motion: no auto-rotation, manual nav only.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Auto-rotate one promo at a time. Paused while hovered (so readers can
  // click through), and resetKey restarts the clock after manual navigation.
  // Also stops entirely once dismissed, so no stale interval keeps ticking.
  useEffect(() => {
    if (paused || dismissed || reducedMotion || promos.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % promos.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [paused, dismissed, reducedMotion, promos.length, resetKey]);

  // Keep the index valid if the config list shrinks.
  useEffect(() => {
    if (index >= promos.length) setIndex(0);
  }, [index, promos.length]);

  if (promos.length === 0 || dismissed) return null;

  const promo = promos[index] ?? promos[0];

  const go = (dir: 1 | -1) => {
    setIndex((i) => (i + dir + promos.length) % promos.length);
    setResetKey((k) => k + 1);
  };

  const jump = (i: number) => {
    setIndex(i);
    setResetKey((k) => k + 1);
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_FOR_MS));
    } catch {
      /* localStorage unavailable — hide for this session only */
    }
    setDismissed(true);
  };

  return (
    <div
      className="w-full bg-white border-b border-[#e0e0d8]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8 py-1.5 flex items-center gap-2 sm:gap-3">
        {/* Label chip */}
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 bg-black text-white text-[9px] font-mono font-bold uppercase tracking-wider rounded-sm shrink-0">
          <Mail className="h-2.5 w-2.5" />
          Substack Spotlight
        </span>

        {/* Rotating promo (fixed height so rotations never shift the layout) */}
        <div className="flex-1 min-w-0 relative h-5" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.a
              key={index}
              href={promo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group absolute inset-0 flex items-center gap-1.5 min-w-0"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25 }}
            >
              <span className="text-[11px] sm:text-xs text-gray-900 font-semibold truncate">
                {promo.name}
              </span>
              <span className="hidden sm:inline text-[11px] sm:text-xs text-gray-500 truncate">
                — {promo.tagline}
              </span>
              <span className="ml-auto shrink-0 inline-flex items-center gap-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-black group-hover:underline">
                Subscribe <ArrowRight className="h-3 w-3" />
              </span>
            </motion.a>
          </AnimatePresence>
        </div>

        {/* Prev / next arrows (desktop only) */}
        {promos.length > 1 && (
          <div className="hidden md:flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => go(-1)}
              aria-label="Previous promotion"
              className="p-1 text-gray-400 hover:text-black transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => go(1)}
              aria-label="Next promotion"
              className="p-1 text-gray-400 hover:text-black transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Rotation dots */}
        {promos.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            {promos.map((p, i) => (
              <button
                key={i}
                onClick={() => jump(i)}
                aria-label={`Show ${p.name}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === index ? "w-3 bg-black" : "w-1.5 bg-gray-300 hover:bg-gray-400"
                }`}
              />
            ))}
          </div>
        )}

        {/* Dismiss */}
        <button
          onClick={handleDismiss}
          aria-label="Hide promotions for a week"
          title="Hide for a week"
          className="p-1 text-gray-400 hover:text-black transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
