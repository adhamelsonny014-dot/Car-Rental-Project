/** Loyalty rules, agreed by the whole team (docs/CS425_Work_Order.pdf): bronze 0+, silver 500+, gold 1500+ points; points = floor(trip total / 10). */
export const TIERS = ['bronze', 'silver', 'gold'] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_THRESHOLDS: Record<Tier, number> = { bronze: 0, silver: 500, gold: 1500 };

/** 10 EGP of trip total = 1 point (whole pounds, rounded down). */
export const pointsFor = (total: number) => Math.max(0, Math.floor(total / 10));

export function tierFor(points: number): Tier {
  if (points >= TIER_THRESHOLDS.gold) return 'gold';
  if (points >= TIER_THRESHOLDS.silver) return 'silver';
  return 'bronze';
}

export const tierRank = (t: Tier) => TIERS.indexOf(t);

/** The next tier and how many points are missing, or null for gold. */
export function nextTier(points: number): { tier: Tier; pointsNeeded: number } | null {
  const next = TIERS[tierRank(tierFor(points)) + 1];
  return next ? { tier: next, pointsNeeded: TIER_THRESHOLDS[next] - points } : null;
}
