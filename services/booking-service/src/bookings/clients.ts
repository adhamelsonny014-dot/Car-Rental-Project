import { internalRequest } from '@app/common';
import { HttpException, Injectable, NotFoundException } from '@nestjs/common';

export interface VehicleSummary {
  id: string;
  make: string;
  model: string;
  category: string;
  branchId: string;
  dailyRate: number;
  status: string;
}

export interface QuoteResponse {
  days: number;
  subtotal: number;
  discount: number;
  total: number;
  currency: 'EGP';
  breakdown: unknown[];
}

export interface PaymentDepositResponse {
  id: string;
  status: 'pending' | string;
}

export interface PaymentRefundResponse {
  id: string;
  status: string;
}

export interface LoyaltyTripResponse {
  pointsAwarded: number;
  tier: string;
}

function isUnavailableOrNotImplemented(err: unknown): boolean {
  if (!(err instanceof HttpException)) return false;
  const status = err.getStatus();
  return status === 404 || status === 502 || status === 503;
}

// Client for Member 1's fleet-service (real service calls).
@Injectable()
export class FleetClient {
  private readonly base = process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002';

  async getVehicle(vehicleId: string): Promise<VehicleSummary> {
    try {
      return await internalRequest<VehicleSummary>('GET', `${this.base}/internal/vehicles/${vehicleId}`);
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 404) {
        throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
      }
      throw e;
    }
  }

  async setVehicleStatus(vehicleId: string, status: 'available' | 'reserved' | 'rented', reason?: string) {
    return internalRequest('PATCH', `${this.base}/internal/vehicles/${vehicleId}/status`, {
      body: { status, ...(reason && { reason }) },
    });
  }
}

// Client for Member 2's pricing-service.
@Injectable()
export class PricingClient {
  private readonly base = process.env.PRICING_SERVICE_URL ?? 'http://localhost:3005';

  async getQuote(input: {
    dailyRate: number;
    category: string;
    startDate: string;
    endDate: string;
    couponCode?: string;
  }): Promise<QuoteResponse> {
    return internalRequest<QuoteResponse>('POST', `${this.base}/internal/pricing/quote`, { body: input });
  }

  async redeemCoupon(code: string) {
    return internalRequest('POST', `${this.base}/internal/pricing/coupons/${encodeURIComponent(code)}/redeem`);
  }
}

// Client for Member 3's payments-service; returns a matching stub if Payments is not ready yet.
@Injectable()
export class PaymentsClient {
  private readonly base = process.env.PAYMENTS_SERVICE_URL ?? 'http://localhost:3006';

  async createDeposit(input: { bookingId: string; customerId: string; amount: number }): Promise<PaymentDepositResponse> {
    try {
      return await internalRequest<PaymentDepositResponse>('POST', `${this.base}/internal/payments/deposits`, {
        body: input,
        timeoutMs: 2000,
      });
    } catch (e) {
      if (isUnavailableOrNotImplemented(e)) {
        return { id: `stub-pay-${input.bookingId}`, status: 'pending' };
      }
      throw e;
    }
  }

  async requestRefund(input: { bookingId: string }): Promise<PaymentRefundResponse> {
    try {
      return await internalRequest<PaymentRefundResponse>('POST', `${this.base}/internal/payments/refunds`, {
        body: input,
        timeoutMs: 2000,
      });
    } catch (e) {
      if (isUnavailableOrNotImplemented(e)) {
        return { id: `stub-refund-${input.bookingId}`, status: 'refunded' };
      }
      throw e;
    }
  }
}

// Client for Member 6's loyalty-service; returns a matching stub if Loyalty is not ready yet.
@Injectable()
export class LoyaltyClient {
  private readonly base = process.env.LOYALTY_SERVICE_URL ?? 'http://localhost:3013';

  async tripCompleted(input: { bookingId: string; customerId: string }): Promise<LoyaltyTripResponse> {
    try {
      return await internalRequest<LoyaltyTripResponse>('POST', `${this.base}/internal/loyalty/trip-completed`, {
        body: input,
        timeoutMs: 2000,
      });
    } catch (e) {
      if (isUnavailableOrNotImplemented(e)) {
        return { pointsAwarded: 100, tier: 'bronze' };
      }
      throw e;
    }
  }
}
