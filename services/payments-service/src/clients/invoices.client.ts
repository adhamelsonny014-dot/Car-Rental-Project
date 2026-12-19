import { internalRequest } from '@app/common';
import { Injectable } from '@nestjs/common';

export interface InvoiceRequest {
  paymentId: string;
  bookingId: string;
  customerId: string;
  type: 'rental' | 'charge';
  reason?: string;
  amount: number;
}

/** Calls my own second service. Both endpoints are safe to call again with the same data. */
@Injectable()
export class InvoicesClient {
  private get base() {
    return process.env.INVOICES_SERVICE_URL ?? 'http://localhost:3007';
  }

  create(body: InvoiceRequest) {
    return internalRequest('POST', `${this.base}/internal/invoices`, { body, timeoutMs: 30_000 });
  }

  markRefunded(paymentId: string) {
    return internalRequest('POST', `${this.base}/internal/invoices/refunds`, { body: { paymentId }, timeoutMs: 30_000 });
  }
}
