import { createApp } from '@app/common';
import { INestApplication, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { InternalSecretGuard } from '@app/common';
import { getModelToken } from '@nestjs/mongoose';
import { BookingClient } from '../clients/booking.client';
import { InvoicesClient } from '../clients/invoices.client';
import { Payment } from '../payments/payment.schema';
import { sign } from './signature';
import { WebhookEvent } from './webhook-event.schema';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

/** A tiny stand-in for a Mongoose model: enough for the filters and updates the webhook handler uses. */
class FakeModel {
  docs = new Map<string, any>();
  private match(doc: any, filter: any) {
    return Object.entries(filter).every(([k, v]: [string, any]) => {
      const actual = k === '_id' ? String(doc._id) : doc[k];
      if (v && typeof v === 'object' && '$exists' in v) return (actual !== undefined) === v.$exists;
      return String(actual) === String(v);
    });
  }
  async create(doc: any) {
    const key = doc.eventId ?? doc._id;
    if (this.docs.has(key)) throw Object.assign(new Error('dup'), { code: 11000 });
    this.docs.set(key, doc);
    return doc;
  }
  async exists(filter: any) {
    return [...this.docs.values()].find((d) => this.match(d, filter)) ? { _id: 1 } : null;
  }
  async findById(id: any) {
    return this.docs.get(String(id)) ?? null;
  }
  async updateOne(filter: any, update: any) {
    const doc = [...this.docs.values()].find((d) => this.match(d, filter));
    if (!doc) return { modifiedCount: 0 };
    Object.assign(doc, update.$set);
    for (const k of Object.keys(update.$unset ?? {})) delete doc[k];
    for (const [k, v] of Object.entries(update.$push ?? {})) doc[k] = [...(doc[k] ?? []), v];
    return { modifiedCount: 1 };
  }
}

const SECRET = 'test-webhook-secret';
const ID = 'a'.repeat(24);
const payment = (over: any = {}) => ({ _id: ID, id: ID, bookingId: 'b1', customerId: 'c1', type: 'rental', amount: 900, status: 'pending', events: [], ...over });
const event = (type: string, over: any = {}) => ({ id: `${ID}:x`, type, paymentId: ID, amount: 900, at: new Date().toISOString(), ...over });

describe('POST /webhooks/payments (through the real Nest pipeline)', () => {
  let app: INestApplication;
  let url: string;
  let payments: FakeModel;
  const invoices = { create: jest.fn(), markRefunded: jest.fn() };
  const bookings = { confirm: jest.fn() };

  const send = async (body: object, opts: { secret?: string; raw?: string } = {}) => {
    const raw = opts.raw ?? JSON.stringify(body);
    const res = await fetch(`${url}/webhooks/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-signature': sign(opts.secret ?? SECRET, raw), 'x-internal-secret': 'internal' },
      body: raw,
    });
    return { status: res.status, json: (await res.json()) as any };
  };

  beforeAll(async () => {
    process.env.PAYMENT_WEBHOOK_SECRET = SECRET;
    process.env.INTERNAL_SECRET = 'internal';
    payments = new FakeModel();
    @Module({
      controllers: [WebhooksController],
      providers: [
        WebhooksService,
        { provide: APP_GUARD, useClass: InternalSecretGuard },
        { provide: getModelToken(Payment.name), useValue: payments },
        { provide: getModelToken(WebhookEvent.name), useValue: new FakeModel() },
        { provide: InvoicesClient, useValue: invoices },
        { provide: BookingClient, useValue: bookings },
      ],
    })
    class TestModule {}
    app = await createApp(TestModule, 'test', { rawBody: true });
    await app.listen(0);
    url = (await app.getUrl()).replace('[::1]', 'localhost');
  });

  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    payments.docs.clear();
    payments.docs.set(ID, payment());
    // a fresh event store per test, so the same event ids can be reused
    (app.get(WebhooksService) as any).events.docs.clear();
  });

  it('rejects a wrong signature with 401 and changes nothing', async () => {
    const res = await send(event('deposit.captured'), { secret: 'wrong' });
    expect(res.status).toBe(401);
    expect(payments.docs.get(ID).status).toBe('pending');
    expect(invoices.create).not.toHaveBeenCalled();
  });

  it('captures, creates the invoice, then confirms the booking', async () => {
    const res = await send(event('deposit.captured'));
    expect(res.status).toBe(200);
    expect(payments.docs.get(ID)).toMatchObject({ status: 'captured' });
    expect(payments.docs.get(ID).fulfilledAt).toBeDefined();
    expect(invoices.create).toHaveBeenCalledWith(expect.objectContaining({ paymentId: ID, amount: 900, type: 'rental' }));
    expect(bookings.confirm).toHaveBeenCalledWith('b1');
    expect(invoices.create.mock.invocationCallOrder[0]).toBeLessThan(bookings.confirm.mock.invocationCallOrder[0]);
  });

  it('processes the same event only once', async () => {
    await send(event('deposit.captured'));
    const again = await send(event('deposit.captured'));
    expect(again.json.data).toEqual({ received: true, duplicate: true });
    expect(invoices.create).toHaveBeenCalledTimes(1);
    expect(bookings.confirm).toHaveBeenCalledTimes(1);
  });

  it('does not confirm a booking for a captured charge', async () => {
    payments.docs.set(ID, payment({ type: 'charge', reason: 'Fine' }));
    await send(event('charge.captured'));
    expect(invoices.create).toHaveBeenCalledTimes(1);
    expect(bookings.confirm).not.toHaveBeenCalled();
  });

  it('rejects a wrong amount or the wrong event type', async () => {
    expect((await send(event('deposit.captured', { amount: 1 }))).status).toBe(400);
    expect((await send(event('charge.captured'))).status).toBe(400);
    expect(payments.docs.get(ID).status).toBe('pending');
  });

  it('rejects a signed but invalid body with VALIDATION_ERROR', async () => {
    const res = await send({ type: 'deposit.captured' });
    expect(res.status).toBe(400);
    expect(res.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('answers 404 for an unknown payment', async () => {
    expect((await send(event('deposit.captured', { paymentId: 'b'.repeat(24) }))).status).toBe(404);
  });

  it('ignores a late failure after the capture', async () => {
    await send(event('deposit.captured'));
    await send(event('payment.failed', { id: `${ID}:failed` }));
    expect(payments.docs.get(ID).status).toBe('captured');
  });

  it('marks a failed payment and frees the booking for a new attempt', async () => {
    payments.docs.set(ID, payment({ idempotencyKey: 'rental:b1' }));
    await send(event('payment.failed'));
    expect(payments.docs.get(ID).status).toBe('failed');
    expect(payments.docs.get(ID).idempotencyKey).toBeUndefined();
  });

  it('settles a refund and marks the invoice', async () => {
    await send(event('deposit.captured'));
    await send(event('refund.settled', { id: `${ID}:refund` }));
    expect(payments.docs.get(ID).status).toBe('refunded');
    expect(invoices.markRefunded).toHaveBeenCalledWith(ID);
  });

  it('answers 5xx when the booking call fails, then finishes on the redelivery', async () => {
    bookings.confirm.mockRejectedValueOnce(new Error('booking down'));
    expect((await send(event('deposit.captured'))).status).toBe(500);
    expect(payments.docs.get(ID).fulfilledAt).toBeUndefined();

    expect((await send(event('deposit.captured'))).status).toBe(200);
    expect(payments.docs.get(ID).fulfilledAt).toBeDefined();
    expect(bookings.confirm).toHaveBeenCalledTimes(2);
  });
});
