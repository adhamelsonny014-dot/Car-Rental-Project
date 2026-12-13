// Member 6: shapes returned by reviews-service and loyalty-service (through the gateway).

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  vehicleId: string;
  branchId: string;
  carRating: number;
  branchRating: number;
  comment: string;
  createdAt: string;
}

/** GET /api/reviews/vehicles/:id (and /branches/:id with branchId instead of vehicleId). */
export interface VehicleReviews {
  vehicleId: string;
  average: number;
  count: number;
  reviews: Review[];
  page: number;
  limit: number;
  totalPages: number;
}

export interface RatedVehicle { vehicleId: string; average: number; count: number }
export interface RatedBranch { branchId: string; average: number; count: number }
/** GET /api/reviews/top */
export interface TopRated { vehicles: RatedVehicle[]; branches: RatedBranch[] }

/** Only what these pages need from fleet-service / branches-service (Member 1). */
export interface CarInfo { id: string; make: string; model: string; year: number; category: string }
export interface BranchInfo { id: string; name: string; city: string }

export type Tier = 'bronze' | 'silver' | 'gold';

export interface LoyaltyMe {
  customerId: string;
  points: number;
  tier: Tier;
  nextTier: { tier: Tier; pointsNeeded: number } | null;
  history: { type: 'trip'; points: number; bookingId: string; at: string }[];
  unreadAlerts: number;
}

export interface AlertItem { id: string; type: string; title: string; message: string; read: boolean; createdAt: string }

export const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
