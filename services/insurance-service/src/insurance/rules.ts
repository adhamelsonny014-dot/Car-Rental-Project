/** Member 5 business rules, kept free of NestJS/MongoDB so they are easy to unit test. */

export const ADDON_CODES = ['CDW', 'SCDW', 'CHILD_SEAT', 'GPS', 'EXTRA_DRIVER'] as const;
export type AddonCode = (typeof ADDON_CODES)[number];
export type AddonType = 'insurance' | 'extra';

export interface AddonData {
  code: AddonCode;
  name: string;
  type: AddonType;
  /** Whole EGP per rental day. */
  pricePerDay: number;
  description: string;
}

/** The catalog every new database starts with (staff/admin can change prices later). */
export const DEFAULT_ADDONS: AddonData[] = [
  { code: 'CDW', name: 'Collision Damage Waiver', type: 'insurance', pricePerDay: 150, description: 'Lowers what you pay for damage to the car from 10,000 EGP to 3,000 EGP.' },
  { code: 'SCDW', name: 'Super Collision Damage Waiver', type: 'insurance', pricePerDay: 300, description: 'Full cover: you pay nothing for damage to the car.' },
  { code: 'CHILD_SEAT', name: 'Child seat', type: 'extra', pricePerDay: 75, description: 'For children 9-36 kg, fitted before pickup.' },
  { code: 'GPS', name: 'GPS navigation', type: 'extra', pricePerDay: 50, description: 'Portable GPS with Egypt maps.' },
  { code: 'EXTRA_DRIVER', name: 'Additional driver', type: 'extra', pricePerDay: 100, description: 'A second licensed driver, covered like the main one.' },
];

/** Booking statuses where add-ons can still be attached (before pickup). */
export const ATTACHABLE_BOOKING_STATUSES = ['pending', 'confirmed', 'ready'];

const DAY = 86_400_000;

/** Rental days of a booking: every started 24 h counts, at least 1 (same rule as a hotel night). */
export function rentalDays(startDate: string | Date, endDate: string | Date) {
  const ms = new Date(endDate).getTime() - new Date(startDate).getTime();
  return Math.max(1, Math.ceil(ms / DAY));
}

/** "cdw, GPS,gps" -> ['CDW', 'GPS'] (upper-case, no blanks, no duplicates, order kept). */
export function parseCodes(raw: string | string[]) {
  const list = (Array.isArray(raw) ? raw : raw.split(',')).map((c) => c.trim().toUpperCase()).filter(Boolean);
  return [...new Set(list)];
}

export interface QuoteLine { code: string; name: string; type: AddonType; pricePerDay: number; days: number; total: number }
export interface Quote { days: number; items: QuoteLine[]; total: number; currency: 'EGP' }

/** Price of the chosen add-ons for `days` days. Unknown codes are returned in `unknown` so the caller can refuse them. */
export function quote(catalog: Pick<AddonData, 'code' | 'name' | 'type' | 'pricePerDay'>[], codes: string[], days: number) {
  const byCode = new Map(catalog.map((a) => [a.code as string, a]));
  const unknown = codes.filter((c) => !byCode.has(c));
  const items: QuoteLine[] = codes
    .filter((c) => byCode.has(c))
    .map((c) => {
      const a = byCode.get(c)!;
      return { code: a.code, name: a.name, type: a.type, pricePerDay: a.pricePerDay, days, total: a.pricePerDay * days };
    });
  const result: Quote = { days, items, total: items.reduce((s, i) => s + i.total, 0), currency: 'EGP' };
  return { quote: result, unknown };
}

/** CDW and SCDW are two levels of the same cover: one booking can't have both. */
export function conflictingCover(codes: string[]) {
  return codes.includes('CDW') && codes.includes('SCDW');
}
