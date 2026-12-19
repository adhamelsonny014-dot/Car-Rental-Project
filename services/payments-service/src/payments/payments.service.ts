import { CurrentUserData, Paginated, PaginationQueryDto, Role } from '@app/common';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { ProviderService } from '../provider/provider.service';
import { CreateChargeDto, CreateDepositDto } from './dto';
import { Payment, PaymentDocument } from './payment.schema';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    private readonly provider: ProviderService,
  ) {}

  /** The booking's rental payment. Calling it again for the same booking returns the same payment. */
  async createDeposit(dto: CreateDepositDto) {
    const key = `rental:${dto.bookingId}`;
    try {
      const payment = await this.payments.create({
        ...dto,
        type: 'rental',
        providerRef: `sim_${randomUUID()}`,
        idempotencyKey: key,
        events: [{ type: 'payment.requested', at: new Date() }],
      });
      this.provider.schedule(payment.id);
      return this.short(payment);
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
      const existing = await this.payments.findOne({ idempotencyKey: key });
      if (!existing) throw new ConflictException('Payment is being created, try again');
      return this.short(existing);
    }
  }

  /** Add-on prices, fines and deductibles (Member 5). */
  async createCharge(dto: CreateChargeDto) {
    const payment = await this.payments.create({
      ...dto,
      type: 'charge',
      providerRef: `sim_${randomUUID()}`,
      events: [{ type: 'payment.requested', at: new Date() }],
    });
    this.provider.schedule(payment.id);
    return this.short(payment);
  }

  /**
   * Asks the provider to refund the booking's rental payment. The status becomes "refunded" only when the
   * provider confirms with the refund.settled webhook, so the answer here is the current status.
   */
  async refund(bookingId: string) {
    const payment = await this.payments.findOne({ bookingId, type: 'rental', status: { $in: ['pending', 'captured', 'refunded'] } });
    if (!payment) throw new NotFoundException('No rental payment for this booking');
    if (payment.status === 'refunded') return this.short(payment);
    if (payment.status === 'pending') throw new ConflictException('The payment is not captured yet, nothing to refund');

    const updated = await this.payments.findOneAndUpdate(
      { _id: payment._id, status: 'captured', refundRequestedAt: { $exists: false } },
      { $set: { refundRequestedAt: new Date() }, $push: { events: { type: 'refund.requested', at: new Date() } } },
      { new: true },
    );
    if (updated) this.provider.schedule(updated.id); // otherwise a refund was already requested: do not ask twice
    return this.short(updated ?? payment);
  }

  async list(user: CurrentUserData, q: PaginationQueryDto) {
    const filter = user.role === Role.ADMIN ? {} : { customerId: user.userId };
    const [items, total] = await Promise.all([
      this.payments.find(filter).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.payments.countDocuments(filter),
    ]);
    return Paginated.of(items.map((p) => this.view(p)), total, q);
  }

  async findOne(id: string, user: CurrentUserData) {
    const payment = await this.payments.findById(id);
    // 404 (not 403) for other people's payments, so ids cannot be probed.
    if (!payment || (user.role !== Role.ADMIN && payment.customerId !== user.userId)) throw new NotFoundException('Payment not found');
    return this.view(payment);
  }

  /** Member 6 (Loyalty): are this booking's payments captured? */
  async listByBooking(bookingId: string) {
    const items = await this.payments.find({ bookingId }).sort({ createdAt: 1 });
    return items.map((p) => ({ id: p.id as string, type: p.type, amount: p.amount, status: p.status }));
  }

  private short(p: PaymentDocument) {
    return { id: p.id as string, status: p.status };
  }

  private view(p: PaymentDocument) {
    return {
      id: p.id as string,
      bookingId: p.bookingId,
      customerId: p.customerId,
      type: p.type,
      reason: p.reason,
      amount: p.amount,
      currency: 'EGP',
      status: p.status,
      providerRef: p.providerRef,
      refundRequested: !!p.refundRequestedAt,
      events: p.events.map((e) => ({ type: e.type, at: e.at })),
      createdAt: (p as any).createdAt as Date,
    };
  }
}
