import { useEffect, useState } from "react";

// Upvotes are a per-browser signal stored locally, shared by the board, the
// homepage leaderboard and a launch's own page so a vote registers everywhere.
export const LAUNCH_VOTES_KEY = "startupwiki:launchVotes:v1";

export function useLaunchVotes() {
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(LAUNCH_VOTES_KEY) || "{}");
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
    try { localStorage.setItem(LAUNCH_VOTES_KEY, JSON.stringify({ votes: nextVotes, voted: nextVoted })); } catch { /* session-only vote */ }
  };

  return { votes, voted, vote };
}
