export interface SubstackPromo {
  /** Newsletter / Substack name shown in bold */
  name: string;
  /** Full link (e.g. https://name.substack.com) */
  url: string;
  /** One-line pitch shown next to the name */
  tagline: string;
}

/**
 * Promoted Substack newsletters.
 *
 * The banner auto-rotates through these ONE at a time, so you can list as
 * many as you like without cluttering the UI. Order in the array = rotation
 * order. To add someone, just append an entry here — no other changes needed.
 * Set the array to [] to hide the banner entirely.
 */
export const SUBSTACK_PROMOS: SubstackPromo[] = [
  {
    name: "Second Brain Notes",
    url: "https://secondbrainnotes.substack.com/?utm_campaign=startupwiki_banner",
    tagline: "Mental health, tech & performance — notes on ambition, resilience, and thinking in the age of AI.",
  },
];
