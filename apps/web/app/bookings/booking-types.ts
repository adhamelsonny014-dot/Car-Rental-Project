// Types for booking-service and pricing-service responses through the API gateway.

export type BookingStatus = 'pending' | 'confirmed' | 'ready' | 'active' | 'completed' | 'cancelled';

export interface BookingQuote {
  days: number;
  subtotal: number;
  discount: number;
  total: number;
}

export interface BookingExtra {
  code: string;
  name: string;
  total: number;
}

export interface StatusHistoryItem {
  status: BookingStatus;
  at: string;
  message?: string;
}

export interface Booking {
  id: string;
  customerId: string;
  vehicleId: string;
  branchId: string;
  startDate: string;
  endDate: string;
  status: BookingStatus;
  quote: BookingQuote;
  extras: BookingExtra[];
  total: number;
  couponCode?: string;
  statusHistory: StatusHistoryItem[];
  createdAt?: string;
}

export interface QuoteDayBreakdown {
  date: string;
  baseRate: number;
  weekendMultiplier: number;
  seasonMultiplier: number;
  seasonName: string | null;
  dayTotal: number;
}

export interface PricingQuote {
  days: number;
  subtotal: number;
  discount: number;
  total: number;
  currency: 'EGP';
  breakdown: QuoteDayBreakdown[];
}

export interface SeasonPromo {
  id: string;
  name: string;
  from: string;
  to: string;
  multiplier: number;
}

export interface CouponPromo {
  id: string;
  code: string;
  percentOff?: number;
  amountOff?: number;
  validFrom: string;
  validTo: string;
  maxUses: number;
  used: number;
}

export interface PromosResponse {
  weekendMultiplier: number;
  seasons: SeasonPromo[];
  coupons: CouponPromo[];
}

export const formatEgp = (amount: number) => `${amount.toLocaleString('en-US')} EGP`;
