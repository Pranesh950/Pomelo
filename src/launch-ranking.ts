// Launch board ranking, shared by the client board and the API list endpoints
// (server.ts and api/lib/launch.ts). This module is intentionally dependency-free
// so the standalone Vercel functions can import it without pulling in the
// Express bundle — see the note at the top of api/lib/launch.ts.
//
// Upvotes are the primary signal and never decay: a launch with more real votes
// always outranks one with fewer, however old it is. Time is a secondary,
// decaying edge so a product that just launched sits above older launches with
// a similar score, then settles into its true vote rank.
//
//   score = votes + FRESHNESS_WEIGHT * 0.5 ^ (ageDays / FRESHNESS_HALF_LIFE_DAYS)
//
// FRESHNESS_WEIGHT is roughly the number of "ghost votes" a brand-new launch
// carries; the half-life controls how long that edge lasts. Both are gentle on
// purpose: this is a long-term board, not a fast-moving feed.

export const FRESHNESS_WEIGHT = 10;
export const FRESHNESS_HALF_LIFE_DAYS = 21;

export interface RankableLaunch {
  id: string;
  votes?: number;
  launchDate: string;
}

function timeOf(value?: string): number {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Ranking score for one launch. `votes` should be the launch's total visible
 * votes (stored votes plus any optimistic local upvote).
 */
export function launchScore(votes: number | undefined, launchDate: string, now: number = Date.now()): number {
  const started = timeOf(launchDate) || now;
  const ageDays = Math.max(0, (now - started) / 86_400_000);
  const freshness = FRESHNESS_WEIGHT * Math.pow(0.5, ageDays / FRESHNESS_HALF_LIFE_DAYS);
  return (Number(votes) || 0) + freshness;
}

/**
 * Rank a board list highest first. `extraVotes` carries per-browser optimistic
 * upvotes (keyed by launch id) so a vote registers in the ordering immediately,
 * and `now` can be pinned so a whole batch shares one timestamp.
 */
export function rankLaunches<T extends RankableLaunch>(
  launches: T[],
  extraVotes: Record<string, number> = {},
  now: number = Date.now(),
): T[] {
  return [...launches].sort(
    (a, b) =>
      launchScore((b.votes || 0) + (extraVotes[b.id] || 0), b.launchDate, now) -
        launchScore((a.votes || 0) + (extraVotes[a.id] || 0), a.launchDate, now) ||
      timeOf(b.launchDate) - timeOf(a.launchDate),
  );
}

/**
 * A verified launch stays on the board permanently — it is never aged off when
 * its featured week ends. Only badge verification gates board membership.
 */
export function isBoardLaunch(launch: { verifiedAt?: string }): boolean {
  return !!launch.verifiedAt;
}
