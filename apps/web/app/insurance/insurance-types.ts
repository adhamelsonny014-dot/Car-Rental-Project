// Member 5: shapes returned by insurance-service and claims-service (through the gateway).

export type AddonCode = 'CDW' | 'SCDW' | 'CHILD_SEAT' | 'GPS' | 'EXTRA_DRIVER';

export interface Addon {
  id: string;
  code: AddonCode;
  name: string;
  type: 'insurance' | 'extra';
  pricePerDay: number;
  description: string;
}

export interface QuoteLine { code: AddonCode; name: string; type: Addon['type']; pricePerDay: number; days: number; total: number }
export interface Quote { days: number; items: QuoteLine[]; total: number; currency: 'EGP' }

export type ClaimStatus = 'submitted' | 'under_review' | 'approved' | 'rejected' | 'charged';
export type ClaimType = 'damage' | 'traffic_fine';

export interface Claim {
  id: string;
  bookingId: string;
  customerId: string;
  vehicleId: string;
  type: ClaimType;
  description: string;
  photoUrls: string[];
  amount: number;
  deductible: number;
  fineReason?: string;
  status: ClaimStatus;
  adjusterId?: string;
  decisionNote?: string;
  chargedAmount?: number;
  chargeId?: string;
  history: { status: ClaimStatus; at: string; by?: string; note?: string }[];
  createdAt: string;
  updatedAt: string;
}

/** The poller stops at these (docs/CS425_Work_Order.pdf, Member 5). */
export const FINAL_STATUSES: ClaimStatus[] = ['approved', 'rejected', 'charged'];

export const STATUS_LABEL: Record<ClaimStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  charged: 'Charged',
};

export const egp = (n: number) => `${n.toLocaleString('en-US')} EGP`;
