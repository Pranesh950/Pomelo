// Launch dates and the one-week window are formatted in more than one place
// (the board, the homepage spotlight, a launch's own page), so they live here.

export const LAUNCH_DRAFT_URL_KEY = "startupwiki:launchDraftUrl";

export function timeOf(value?: string) {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
}

export function dateLabel(value?: string) {
  if (!value) return "Recently launched";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Whole days remaining in a launch's one-week window. 0 means it ends today;
// returns null when the window is missing or already over.
export function daysLeft(until?: string): number | null {
  const time = timeOf(until);
  if (!time || time <= Date.now()) return null;
  return Math.floor((time - Date.now()) / 86_400_000);
}

export function daysLeftLabel(days: number): string {
  if (days <= 0) return "Last day";
  return days === 1 ? "1 day left" : `${days} days left`;
}
