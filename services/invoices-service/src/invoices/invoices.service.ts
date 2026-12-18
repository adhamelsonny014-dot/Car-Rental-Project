import { CurrentUserData, Paginated, PaginationQueryDto, Role } from '@app/common';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Counter } from './counter.schema';
import { CreateInvoiceDto } from './dto';
import { Invoice, InvoiceDocument } from './invoice.schema';
import { splitIncludingVat } from './tax';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectModel(Invoice.name) private readonly invoices: Model<Invoice>,
    @InjectModel(Counter.name) private readonly counters: Model<Counter>,
  ) {}

  /** Called by Payments after a capture. Calling it again for the same payment returns the same invoice. */
  async create(dto: CreateInvoiceDto) {
    const existing = await this.invoices.findOne({ paymentId: dto.paymentId });
    if (existing) return this.view(existing);

    const year = new Date().getFullYear();
    const counter = await this.counters.findOneAndUpdate({ key: `invoice-${year}` }, { $inc: { value: 1 } }, { upsert: true, new: true });
    const { subtotal, vat, total } = splitIncludingVat(dto.amount);
    const description = dto.type === 'rental' ? `Car rental, booking ${dto.bookingId}` : dto.reason ?? 'Additional charge';
    try {
      const invoice = await this.invoices.create({
        number: `INV-${year}-${String(counter.value).padStart(4, '0')}`,
        paymentId: dto.paymentId,
        bookingId: dto.bookingId,
        customerId: dto.customerId,
        items: [{ description, amount: subtotal }],
        subtotal,
        vat,
        total,
      });
      return this.view(invoice);
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
      // Two calls raced: the other one won, return its invoice.
      const winner = await this.invoices.findOne({ paymentId: dto.paymentId });
      if (!winner) throw err;
      return this.view(winner);
    }
  }

  /** Marks the invoice of a refunded payment. Does nothing if there is no invoice or it is already marked. */
  async markRefunded(paymentId: string) {
    const invoice = await this.invoices.findOneAndUpdate({ paymentId, refundedAt: { $exists: false } }, { $set: { refundedAt: new Date() } }, { new: true });
    return invoice ? this.view(invoice) : { updated: false };
  }

  async list(user: CurrentUserData, q: PaginationQueryDto) {
    const filter = user.role === Role.ADMIN ? {} : { customerId: user.userId };
    const [items, total] = await Promise.all([
      this.invoices.find(filter).sort({ issuedAt: -1 }).skip(q.skip).limit(q.limit),
      this.invoices.countDocuments(filter),
    ]);
    return Paginated.of(items.map((i) => this.view(i)), total, q);
  }

  async findOne(id: string, user: CurrentUserData) {
    const invoice = await this.invoices.findById(id);
    if (!invoice || (user.role !== Role.ADMIN && invoice.customerId !== user.userId)) throw new NotFoundException('Invoice not found');
    return this.view(invoice);
  }

  private view(i: InvoiceDocument) {
    return {
      id: i.id as string,
      number: i.number,
      paymentId: i.paymentId,
      bookingId: i.bookingId,
      customerId: i.customerId,
      items: i.items.map((x) => ({ description: x.description, amount: x.amount })),
      subtotal: i.subtotal,
      vat: i.vat,
      total: i.total,
      currency: 'EGP',
      issuedAt: i.issuedAt,
      refundedAt: i.refundedAt ?? null,
    };
  }
}
