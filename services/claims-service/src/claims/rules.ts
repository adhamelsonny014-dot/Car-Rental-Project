/** The Claim status contract (docs/CS425_Work_Order.pdf) and money rules, free of NestJS so they are easy to test. */

export const CLAIM_STATUSES = ['submitted', 'under_review', 'approved', 'rejected', 'charged'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_TYPES = ['damage', 'traffic_fine'] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

/** submitted -> under_review -> approved | rejected; approved -> charged. Anything else is 409. */
export const TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  submitted: ['under_review'],
  under_review: ['approved', 'rejected'],
  approved: ['charged'],
  rejected: [],
  charged: [],
};

export const canTransition = (from: ClaimStatus, to: ClaimStatus) => TRANSITIONS[from].includes(to);
export const statusesThatCanBecome = (to: ClaimStatus) => CLAIM_STATUSES.filter((from) => canTransition(from, to));

/** The poller on the website stops at these. */
export const FINAL_STATUSES: ClaimStatus[] = ['approved', 'rejected', 'charged'];

/** Damage claims are possible once the customer has (or had) the car. */
export const CLAIMABLE_BOOKING_STATUSES = ['ready', 'active', 'completed'];

/**
 * The most a customer pays for damage to the car, depending on the cover bought with Member 5's add-ons
 * (recorded on the booking's extras): none 10,000 EGP, CDW 3,000 EGP, SCDW 0.
 */
export const DEDUCTIBLE = { none: 10_000, CDW: 3_000, SCDW: 0 } as const;

export function deductibleFor(extras: { code: string }[] = []) {
  const codes = extras.map((e) => e.code);
  if (codes.includes('SCDW')) return DEDUCTIBLE.SCDW;
  if (codes.includes('CDW')) return DEDUCTIBLE.CDW;
  return DEDUCTIBLE.none;
}

/**
 * What Payments charges when a claim is approved:
 * - damage: the assessed damage, capped by the deductible (the insurance pays the rest), reason "deductible:damage";
 * - traffic fine: the whole fine, reason "fine:<reason>", e.g. "fine:speeding".
 */
export function chargeFor(claim: { type: ClaimType; amount: number; deductible: number; fineReason?: string }) {
  if (claim.type === 'traffic_fine') return { amount: claim.amount, reason: `fine:${claim.fineReason || 'traffic'}` };
  return { amount: Math.min(claim.amount, claim.deductible), reason: 'deductible:damage' };
}
