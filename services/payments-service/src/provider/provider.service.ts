import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Payment } from '../payments/payment.schema';
import { sign } from '../webhooks/signature';
import { plannedEvent, ProviderEvent } from './planned-event';

/**
 * The simulated payment provider. It plays the part of an outside gateway: a few seconds after a payment (or refund)
 * request it POSTs a signed webhook to the API gateway, exactly as a real provider would.
 * A timer does the normal work; a sweeper every few seconds re-sends anything a restart or an outage lost.
 */
@Injectable()
export class ProviderService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Provider');
  private readonly inFlight = new Set<string>();
  private sweeper?: NodeJS.Timeout;

  constructor(@InjectModel(Payment.name) private readonly payments: Model<Payment>) {}

  onModuleInit() {
    this.sweeper = setInterval(() => this.sweep().catch((e) => this.log.error(e.message)), 10_000);
    this.sweeper.unref();
  }

  onModuleDestroy() {
    clearInterval(this.sweeper);
  }

  /** Report the result of a payment or refund after PROVIDER_DELAY_MS (default 3 s). */
  schedule(paymentId: string) {
    const timer = setTimeout(() => this.deliverFor(paymentId).catch((e) => this.log.error(e.message)), Number(process.env.PROVIDER_DELAY_MS ?? 3000));
    timer.unref();
  }

  private async sweep() {
    const stale = new Date(Date.now() - 20_000);
    const waiting = await this.payments
      .find({ updatedAt: { $lt: stale }, $or: [{ status: 'pending' }, { status: 'captured', $or: [{ fulfilledAt: { $exists: false } }, { refundRequestedAt: { $exists: true } }] }] })
      .limit(20);
    for (const p of waiting) await this.deliverFor(p.id);
  }

  private async deliverFor(paymentId: string) {
    if (this.inFlight.has(paymentId)) return;
    this.inFlight.add(paymentId);
    try {
      const p = await this.payments.findById(paymentId);
      const event = p && plannedEvent({ ...p.toObject(), id: p.id });
      if (event) await this.post(event);
    } finally {
      this.inFlight.delete(paymentId);
    }
  }

  private async post(event: ProviderEvent) {
    const body = JSON.stringify({ ...event, at: new Date().toISOString() });
    const url = process.env.PAYMENT_WEBHOOK_URL ?? `${process.env.GATEWAY_URL ?? 'http://localhost:8080'}/api/webhooks/payments`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-signature': sign(process.env.PAYMENT_WEBHOOK_SECRET!, body) },
          body,
          signal: AbortSignal.timeout(30_000),
        });
        this.log.log(`${event.type} for ${event.paymentId}: HTTP ${res.status} (attempt ${attempt})`);
        if (res.ok) return;
      } catch (err) {
        this.log.warn(`${event.type} for ${event.paymentId}: ${(err as Error).message} (attempt ${attempt})`);
      }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
