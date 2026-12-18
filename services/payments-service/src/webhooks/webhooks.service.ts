import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingClient } from '../clients/booking.client';
import { InvoicesClient } from '../clients/invoices.client';
import { Payment, PaymentDocument } from '../payments/payment.schema';
import { ProviderEventDto } from './dto';
import { WebhookEvent } from './webhook-event.schema';

/**
 * Every step can safely run twice. If something throws, the provider gets an error, delivers the event again,
 * and the steps that are still missing run then. The event id is stored only after everything succeeded.
 */
@Injectable()
export class WebhooksService {
  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(WebhookEvent.name) private readonly events: Model<WebhookEvent>,
    private readonly invoices: InvoicesClient,
    private readonly bookings: BookingClient,
  ) {}

  async handle(event: ProviderEventDto) {
    if (await this.events.exists({ eventId: event.id })) return { received: true, duplicate: true };

    const payment = await this.payments.findById(event.paymentId);
    if (!payment) throw new NotFoundException('Unknown payment');

    if (event.type === 'payment.failed') await this.fail(payment, event);
    else if (event.type === 'refund.settled') await this.refundSettled(payment, event);
    else await this.capture(payment, event);

    try {
      await this.events.create({ eventId: event.id, type: event.type, paymentId: event.paymentId });
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // a parallel delivery of the same event stored it first
    }
    return { received: true };
  }

  private async capture(payment: PaymentDocument, e: ProviderEventDto) {
    if (payment.type !== (e.type === 'deposit.captured' ? 'rental' : 'charge')) throw new BadRequestException('Event does not match the payment type');
    if (e.amount !== payment.amount) throw new BadRequestException('Amount does not match the payment');

    // Only a pending payment becomes captured. A late or repeated event changes nothing.
    await this.payments.updateOne(
      { _id: payment._id, status: 'pending' },
      { $set: { status: 'captured' }, $push: { events: { type: e.type, at: new Date(e.at) } } },
    );
    const current = await this.payments.findById(payment._id);
    if (current?.status === 'captured') await this.fulfil(current);
  }

  /** Invoice first, then the booking. Both calls are safe to repeat. */
  private async fulfil(payment: PaymentDocument) {
    if (payment.fulfilledAt) return;
    await this.invoices.create({
      paymentId: payment.id,
      bookingId: payment.bookingId,
      customerId: payment.customerId,
      type: payment.type,
      reason: payment.reason,
      amount: payment.amount,
    });
    if (payment.type === 'rental') await this.bookings.confirm(payment.bookingId);
    await this.payments.updateOne({ _id: payment._id, fulfilledAt: { $exists: false } }, { $set: { fulfilledAt: new Date() } });
  }

  private async fail(payment: PaymentDocument, e: ProviderEventDto) {
    await this.payments.updateOne(
      { _id: payment._id, status: 'pending' },
      // The key is removed so the customer can try to pay the same booking again.
      { $set: { status: 'failed' }, $unset: { idempotencyKey: 1 }, $push: { events: { type: e.type, at: new Date(e.at) } } },
    );
  }

  private async refundSettled(payment: PaymentDocument, e: ProviderEventDto) {
    await this.payments.updateOne(
      { _id: payment._id, status: 'captured' },
      { $set: { status: 'refunded', refundedAt: new Date() }, $push: { events: { type: e.type, at: new Date(e.at) } } },
    );
    const current = await this.payments.findById(payment._id);
    if (current?.status === 'refunded') await this.invoices.markRefunded(current.id);
  }
}
