import { CurrentUserData, Paginated, Role } from '@app/common';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingEventsService } from './booking-events.service';
import { Booking } from './booking.schema';
import { BookingStatus, STATUS_MESSAGES, canTransition, statusesThatCanBecome } from './booking-status';
import { FleetClient, LoyaltyClient, PaymentsClient, PricingClient } from './clients';
import { AddExtraDto, CreateBookingDto, ListBookingsQuery } from './dto';

const notFound = () => new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
const badTransition = (from: string, to: string) =>
  new ConflictException({ code: 'INVALID_STATUS_CHANGE', message: `A ${from} booking cannot become ${to}` });

// Service containing all booking lifecycle rules, vehicle locks, and teammate calls.
@Injectable()
export class BookingsService {
  constructor(
    @InjectModel(Booking.name) private readonly bookings: Model<Booking>,
    private readonly fleet: FleetClient,
    private readonly pricing: PricingClient,
    private readonly payments: PaymentsClient,
    private readonly loyalty: LoyaltyClient,
    private readonly events: BookingEventsService,
  ) {}

  // Create a booking: verify availability, compute quote, reserve vehicle, save booking, and request deposit.
  async create(user: CurrentUserData, dto: CreateBookingDto) {
    const vehicle = await this.fleet.getVehicle(dto.vehicleId);
    if (vehicle.status !== 'available') {
      throw new ConflictException({ code: 'VEHICLE_NOT_AVAILABLE', message: 'This vehicle is not available for booking' });
    }

    const quote = await this.pricing.getQuote({
      dailyRate: vehicle.dailyRate,
      category: vehicle.category,
      startDate: dto.startDate,
      endDate: dto.endDate,
      couponCode: dto.couponCode,
    });

    // Lock the car atomically in fleet-service before saving the booking.
    await this.fleet.setVehicleStatus(dto.vehicleId, 'reserved', `booking by ${user.userId}`);

    const now = new Date();
    const initialHistory = { status: 'pending' as BookingStatus, at: now, message: STATUS_MESSAGES.pending };

    let booking;
    try {
      booking = await this.bookings.create({
        customerId: user.userId,
        vehicleId: dto.vehicleId,
        branchId: vehicle.branchId,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: 'pending',
        quote: {
          days: quote.days,
          subtotal: quote.subtotal,
          discount: quote.discount,
          total: quote.total,
        },
        extras: [],
        total: quote.total,
        ...(dto.couponCode && { couponCode: dto.couponCode.trim().toUpperCase() }),
        statusHistory: [initialHistory],
      });
    } catch (err) {
      // Release the vehicle reservation if saving the booking fails.
      await this.fleet.setVehicleStatus(dto.vehicleId, 'available', 'booking creation rollback').catch(() => null);
      throw err;
    }

    if (dto.couponCode && dto.couponCode.trim()) {
      await this.pricing.redeemCoupon(dto.couponCode).catch(() => null);
    }

    const bookingId = String(booking._id);
    await this.payments.createDeposit({
      bookingId,
      customerId: user.userId,
      amount: booking.total,
    });

    this.events.emit(bookingId, {
      status: 'pending',
      at: now.toISOString(),
      message: STATUS_MESSAGES.pending,
    });

    return booking;
  }

  // List bookings: customers only see their own; staff/admin can list all with optional filters.
  async list(user: CurrentUserData, q: ListBookingsQuery) {
    const isPrivileged = user.role === Role.STAFF || user.role === Role.ADMIN;
    const filter = {
      ...(isPrivileged ? (q.customerId ? { customerId: q.customerId } : {}) : { customerId: user.userId }),
      ...(q.status && { status: q.status }),
    };

    const [items, total] = await Promise.all([
      this.bookings.find(filter).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.bookings.countDocuments(filter),
    ]);

    return Paginated.of(items, total, q);
  }

  // Get a single booking if the caller owns it or is staff/admin.
  async getOne(id: string, user: CurrentUserData) {
    const booking = await this.bookings.findById(id);
    if (!booking) throw notFound();
    this.assertAccess(booking.customerId, user);
    return booking;
  }

  // Cancel a pending, confirmed, or ready booking, free the car, and request a refund if paid.
  async cancel(id: string, user: CurrentUserData) {
    const existing = await this.getOne(id, user);
    if (!canTransition(existing.status, 'cancelled')) {
      throw badTransition(existing.status, 'cancelled');
    }

    const wasPaid = existing.status === 'confirmed' || existing.status === 'ready';
    const now = new Date();
    const message = STATUS_MESSAGES.cancelled;

    const updated = await this.bookings.findOneAndUpdate(
      { _id: id, status: { $in: statusesThatCanBecome('cancelled') } },
      {
        $set: { status: 'cancelled' },
        $push: { statusHistory: { status: 'cancelled', at: now, message } },
      },
      { new: true },
    );

    if (!updated) throw badTransition((await this.findByIdOrThrow(id)).status, 'cancelled');

    await this.fleet.setVehicleStatus(updated.vehicleId, 'available', `booking ${id} cancelled`).catch(() => null);

    if (wasPaid) {
      await this.payments.requestRefund({ bookingId: id });
    }

    this.events.emit(id, { status: 'cancelled', at: now.toISOString(), message });
    return updated;
  }

  // Staff/admin status updates: ready -> active (car rented) -> completed (car available + loyalty).
  async staffSetStatus(id: string, to: 'ready' | 'active' | 'completed') {
    const existing = await this.findByIdOrThrow(id);
    if (!canTransition(existing.status, to)) {
      throw badTransition(existing.status, to);
    }

    // Update vehicle status in fleet-service when trip starts or finishes.
    if (to === 'active') {
      await this.fleet.setVehicleStatus(existing.vehicleId, 'rented', `booking ${id} active`);
    } else if (to === 'completed') {
      await this.fleet.setVehicleStatus(existing.vehicleId, 'available', `booking ${id} completed`);
    }

    const now = new Date();
    const message = STATUS_MESSAGES[to];
    const updated = await this.bookings.findOneAndUpdate(
      { _id: id, status: { $in: statusesThatCanBecome(to) } },
      {
        $set: { status: to },
        $push: { statusHistory: { status: to, at: now, message } },
      },
      { new: true },
    );

    if (!updated) throw badTransition((await this.findByIdOrThrow(id)).status, to);

    if (to === 'completed') {
      await this.loyalty.tripCompleted({ bookingId: id, customerId: updated.customerId });
    }

    this.events.emit(id, { status: to, at: now.toISOString(), message });
    return updated;
  }

  // Open an SSE status stream for the booking owner, staff, or admin.
  async subscribeEvents(id: string, user: CurrentUserData) {
    const booking = await this.getOne(id, user);
    const latest = booking.statusHistory[booking.statusHistory.length - 1];
    const at = latest ? new Date(latest.at).toISOString() : new Date().toISOString();
    const message = latest?.message ?? STATUS_MESSAGES[booking.status];

    return this.events.stream(id, { status: booking.status, at, message });
  }

  // Internal contract for Insurance (5), Reviews (6), and Loyalty (6).
  async internalGet(id: string) {
    const b = await this.findByIdOrThrow(id);
    return {
      id: String(b._id),
      customerId: b.customerId,
      vehicleId: b.vehicleId,
      branchId: b.branchId,
      startDate: b.startDate,
      endDate: b.endDate,
      status: b.status,
      total: b.total,
      extras: b.extras,
    };
  }

  // Internal contract for Payments (3): confirm a pending booking after deposit capture.
  async internalConfirm(id: string) {
    const existing = await this.findByIdOrThrow(id);
    if (existing.status !== 'pending') {
      throw badTransition(existing.status, 'confirmed');
    }

    const now = new Date();
    const message = STATUS_MESSAGES.confirmed;
    const updated = await this.bookings.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: { status: 'confirmed' },
        $push: { statusHistory: { status: 'confirmed', at: now, message } },
      },
      { new: true },
    );

    if (!updated) throw badTransition((await this.findByIdOrThrow(id)).status, 'confirmed');

    this.events.emit(id, { status: 'confirmed', at: now.toISOString(), message });
    return updated;
  }

  // Internal contract for Insurance (5): attach an extra item and increase booking total.
  async internalAddExtra(id: string, dto: AddExtraDto) {
    const updated = await this.bookings.findByIdAndUpdate(
      id,
      {
        $push: { extras: { code: dto.code, name: dto.name, total: dto.total } },
        $inc: { total: dto.total },
      },
      { new: true },
    );
    if (!updated) throw notFound();
    return updated;
  }

  private async findByIdOrThrow(id: string) {
    const booking = await this.bookings.findById(id);
    if (!booking) throw notFound();
    return booking;
  }

  private assertAccess(customerId: string, user: CurrentUserData) {
    const isPrivileged = user.role === Role.STAFF || user.role === Role.ADMIN;
    if (!isPrivileged && customerId !== user.userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You can only access your own bookings' });
    }
  }
}
