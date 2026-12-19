import { CurrentUserData, Paginated, Role } from '@app/common';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Claim, ClaimDocument } from './claim.schema';
import { BookingClient, BookingSummary, PaymentsClient } from './clients';
import { CreateClaimDto, CreateFineDto, DecisionDto, ListClaimsQuery } from './dto';
import { CLAIMABLE_BOOKING_STATUSES, ClaimStatus, chargeFor, deductibleFor, statusesThatCanBecome } from './rules';

const notFound = () => new NotFoundException({ code: 'CLAIM_NOT_FOUND', message: 'Claim not found' });
const badTransition = (from: string, to: string) =>
  new ConflictException({ code: 'INVALID_STATUS_CHANGE', message: `A ${from} claim cannot become ${to}` });
const isStaff = (u: CurrentUserData) => u.role === Role.STAFF || u.role === Role.ADMIN;

/** Service (NestJS building block): every claim rule lives here. */
@Injectable()
export class ClaimsService {
  private readonly log = new Logger('Claims');

  constructor(
    @InjectModel(Claim.name) private readonly claims: Model<Claim>,
    private readonly bookings: BookingClient,
    private readonly payments: PaymentsClient,
  ) {}

  /** POST /claims: the customer reports damage on their own booking (staff may file one for them). */
  async create(dto: CreateClaimDto, user: CurrentUserData) {
    const booking = await this.claimableBooking(dto.bookingId, user);
    if (!isStaff(user) && booking.customerId !== user.userId) {
      throw new ForbiddenException({ code: 'NOT_YOUR_BOOKING', message: 'You can only report damage on your own booking' });
    }
    return this.claims.create({
      bookingId: booking.id, customerId: booking.customerId, vehicleId: booking.vehicleId, type: 'damage',
      description: dto.description, photoUrls: dto.photoUrls ?? [], amount: 0, deductible: deductibleFor(booking.extras),
      status: 'submitted', history: [{ status: 'submitted', at: new Date(), by: user.userId }],
    });
  }

  /** POST /claims/fines (staff): a traffic ticket for the booking's customer; the fine amount is known up front. */
  async createFine(dto: CreateFineDto, staff: CurrentUserData) {
    const booking = await this.claimableBooking(dto.bookingId, staff);
    return this.claims.create({
      bookingId: booking.id, customerId: booking.customerId, vehicleId: booking.vehicleId, type: 'traffic_fine',
      description: dto.description, photoUrls: dto.photoUrls ?? [], amount: dto.amount, deductible: 0, fineReason: dto.reason,
      status: 'submitted', adjusterId: staff.userId, history: [{ status: 'submitted', at: new Date(), by: staff.userId, note: `fine:${dto.reason}` }],
    });
  }

  /** GET /claims: customers see their own, staff/admin see all. */
  async list(q: ListClaimsQuery, user: CurrentUserData) {
    const filter = {
      ...(!isStaff(user) && { customerId: user.userId }),
      ...(q.status && { status: q.status }),
      ...(q.type && { type: q.type }),
      ...(q.bookingId && { bookingId: q.bookingId }),
    };
    const [items, total] = await Promise.all([
      this.claims.find(filter).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.claims.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  async get(id: string, user: CurrentUserData) {
    const c = await this.claims.findById(id);
    // Someone else's claim answers 404, not 403, so ids can't be probed.
    if (!c || (!isStaff(user) && c.customerId !== user.userId)) throw notFound();
    return c;
  }

  /**
   * GET /claims/:id/status: the short-polling endpoint, called every 10 s by the claim page.
   * Kept tiny and fast: reads only 3 fields by primary key (lean, no document hydration), answers { status, updatedAt }.
   */
  async status(id: string, user: CurrentUserData) {
    const c = await this.claims.findById(id, { status: 1, updatedAt: 1, customerId: 1 }).lean();
    if (!c || (!isStaff(user) && c.customerId !== user.userId)) throw notFound();
    return { status: c.status, updatedAt: c.updatedAt };
  }

  /** PATCH /claims/:id/review (staff): submitted -> under_review; the caller becomes the adjuster. */
  review(id: string, staff: CurrentUserData) {
    return this.move(id, 'under_review', staff.userId, { adjusterId: staff.userId });
  }

  /** PATCH /claims/:id/decision (staff): under_review -> approved (then charged) | rejected. */
  async decide(id: string, dto: DecisionDto, staff: CurrentUserData) {
    if (dto.decision === 'rejected') {
      return this.move(id, 'rejected', staff.userId, { decisionNote: dto.note, adjusterId: staff.userId }, dto.note);
    }
    const claim = await this.get(id, staff);
    const amount = dto.amount ?? (claim.type === 'traffic_fine' ? claim.amount : undefined);
    if (amount === undefined) {
      throw new BadRequestException({ code: 'AMOUNT_REQUIRED', message: 'Give the assessed damage amount to approve a damage claim' });
    }
    const approved = await this.move(id, 'approved', staff.userId, { amount, decisionNote: dto.note, adjusterId: staff.userId }, dto.note);
    return this.charge(approved, staff.userId);
  }

  /** PATCH /claims/:id/charge (staff): retries the charge of an approved claim if Payments was down at approval. */
  async retryCharge(id: string, staff: CurrentUserData) {
    const claim = await this.get(id, staff);
    if (claim.status !== 'approved') throw badTransition(claim.status, 'charged');
    return this.charge(claim, staff.userId);
  }

  /**
   * On approval: charge through Payments (Member 3), then set status charged.
   * A "charging" lock (one atomic update) makes sure two clicks or a retry can never charge the customer twice.
   * A 0 EGP charge (e.g. SCDW: no deductible) needs no payment and goes straight to charged.
   */
  private async charge(claim: ClaimDocument, by: string) {
    const locked = await this.claims.findOneAndUpdate({ _id: claim._id, status: 'approved', charging: { $ne: true } }, { $set: { charging: true } });
    if (!locked) throw new ConflictException({ code: 'CHARGE_IN_PROGRESS', message: 'This claim is already being charged' });
    const { amount, reason } = chargeFor(claim);
    try {
      const payment = amount > 0 ? await this.payments.charge({ bookingId: claim.bookingId, customerId: claim.customerId, amount, reason }) : null;
      return await this.move(String(claim._id), 'charged', by, { chargedAmount: amount, chargeId: payment?.id }, payment ? `${reason} ${amount} EGP` : 'nothing to charge');
    } catch (e) {
      this.log.error(`Charging claim ${claim._id} failed: ${e instanceof Error ? e.message : e}`);
      throw new HttpException(
        { code: 'CHARGE_FAILED', message: `The claim is approved but the charge failed (${e instanceof Error ? e.message : 'payments error'}). Retry the charge.` },
        e instanceof HttpException ? e.getStatus() : 502,
      );
    } finally {
      await this.claims.updateOne({ _id: claim._id }, { $unset: { charging: 1 } });
    }
  }

  /**
   * One atomic status change: it only matches if the claim is currently in a status allowed to become `to`,
   * so two adjusters can't both decide the same claim. Appends to history.
   */
  private async move(id: string, to: ClaimStatus, by: string, set: Partial<Claim> = {}, note?: string) {
    const c = await this.claims.findOneAndUpdate(
      { _id: id, status: { $in: statusesThatCanBecome(to) } },
      { $set: { ...set, status: to }, $push: { history: { status: to, at: new Date(), by, ...(note && { note }) } } },
      { new: true },
    );
    if (!c) {
      const current = await this.claims.findById(id);
      if (!current) throw notFound();
      throw badTransition(current.status, to);
    }
    return c;
  }

  private async claimableBooking(bookingId: string, user: CurrentUserData): Promise<BookingSummary> {
    const booking = await this.bookings.get(bookingId, user);
    if (!CLAIMABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new ConflictException({ code: 'BOOKING_NOT_CLAIMABLE', message: `No claims on a ${booking.status} booking (only ready, active or completed)` });
    }
    return booking;
  }
}
