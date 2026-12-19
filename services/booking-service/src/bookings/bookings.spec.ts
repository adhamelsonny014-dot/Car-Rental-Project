import { Role } from '@app/common';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { BookingEventsService } from './booking-events.service';
import { canTransition } from './booking-status';
import { BookingsService } from './bookings.service';

describe('booking status rules', () => {
  it('allows only the contract state transitions', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true);
    expect(canTransition('pending', 'cancelled')).toBe(true);
    expect(canTransition('confirmed', 'ready')).toBe(true);
    expect(canTransition('ready', 'active')).toBe(true);
    expect(canTransition('active', 'completed')).toBe(true);
    expect(canTransition('pending', 'active')).toBe(false);
    expect(canTransition('active', 'cancelled')).toBe(false);
    expect(canTransition('completed', 'cancelled')).toBe(false);
  });
});

describe('BookingsService', () => {
  let model: any;
  let fleet: any;
  let pricing: any;
  let payments: any;
  let loyalty: any;
  let events: BookingEventsService;
  let service: BookingsService;

  beforeEach(() => {
    model = {
      create: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      find: jest.fn(),
      countDocuments: jest.fn(),
    };
    fleet = {
      getVehicle: jest.fn(),
      setVehicleStatus: jest.fn().mockResolvedValue({}),
    };
    pricing = {
      getQuote: jest.fn(),
      redeemCoupon: jest.fn().mockResolvedValue({}),
    };
    payments = {
      createDeposit: jest.fn().mockResolvedValue({ id: 'p1', status: 'pending' }),
      requestRefund: jest.fn().mockResolvedValue({ id: 'r1', status: 'refunded' }),
    };
    loyalty = {
      tripCompleted: jest.fn().mockResolvedValue({ pointsAwarded: 100, tier: 'bronze' }),
    };
    events = new BookingEventsService();
    service = new BookingsService(model, fleet, pricing, payments, loyalty, events);
  });

  it('creates a pending booking, reserves the car, and requests a payment deposit', async () => {
    fleet.getVehicle.mockResolvedValue({
      id: 'v1',
      make: 'Toyota',
      model: 'Corolla',
      category: 'compact',
      branchId: 'b1',
      dailyRate: 1000,
      status: 'available',
    });
    pricing.getQuote.mockResolvedValue({
      days: 2,
      subtotal: 2000,
      discount: 0,
      total: 2000,
      currency: 'EGP',
      breakdown: [],
    });
    model.create.mockResolvedValue({
      _id: 'bk1',
      customerId: 'u1',
      vehicleId: 'v1',
      branchId: 'b1',
      status: 'pending',
      total: 2000,
    });

    const created = await service.create(
      { userId: 'u1', role: Role.CUSTOMER },
      { vehicleId: 'v1', startDate: '2026-06-01', endDate: '2026-06-03' },
    );

    expect(created.status).toBe('pending');
    expect(fleet.setVehicleStatus).toHaveBeenCalledWith('v1', 'reserved', 'booking by u1');
    expect(payments.createDeposit).toHaveBeenCalledWith({ bookingId: 'bk1', customerId: 'u1', amount: 2000 });
  });

  it('rejects booking when vehicle is not available', async () => {
    fleet.getVehicle.mockResolvedValue({ id: 'v1', status: 'rented' });
    await expect(
      service.create(
        { userId: 'u1', role: Role.CUSTOMER },
        { vehicleId: 'v1', startDate: '2026-06-01', endDate: '2026-06-03' },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('forbids a customer from reading another customer booking', async () => {
    model.findById.mockResolvedValue({ _id: 'bk1', customerId: 'u1', status: 'pending' });
    await expect(service.getOne('bk1', { userId: 'u2', role: Role.CUSTOMER })).rejects.toThrow(ForbiddenException);
  });

  it('cancels a confirmed booking, frees the vehicle, and triggers a refund', async () => {
    model.findById.mockResolvedValue({ _id: 'bk1', customerId: 'u1', vehicleId: 'v1', status: 'confirmed' });
    model.findOneAndUpdate.mockResolvedValue({ _id: 'bk1', customerId: 'u1', vehicleId: 'v1', status: 'cancelled' });

    const cancelled = await service.cancel('bk1', { userId: 'u1', role: Role.CUSTOMER });
    expect(cancelled.status).toBe('cancelled');
    expect(fleet.setVehicleStatus).toHaveBeenCalledWith('v1', 'available', 'booking bk1 cancelled');
    expect(payments.requestRefund).toHaveBeenCalledWith({ bookingId: 'bk1' });
  });

  it('completes an active booking, frees the vehicle, and notifies loyalty', async () => {
    model.findById.mockResolvedValue({ _id: 'bk1', customerId: 'u1', vehicleId: 'v1', status: 'active' });
    model.findOneAndUpdate.mockResolvedValue({ _id: 'bk1', customerId: 'u1', vehicleId: 'v1', status: 'completed' });

    const done = await service.staffSetStatus('bk1', 'completed');
    expect(done.status).toBe('completed');
    expect(fleet.setVehicleStatus).toHaveBeenCalledWith('v1', 'available', 'booking bk1 completed');
    expect(loyalty.tripCompleted).toHaveBeenCalledWith({ bookingId: 'bk1', customerId: 'u1' });
  });

  it('only allows internal confirm when booking is pending', async () => {
    model.findById.mockResolvedValue({ _id: 'bk1', status: 'confirmed' });
    await expect(service.internalConfirm('bk1')).rejects.toThrow(ConflictException);
  });
});
