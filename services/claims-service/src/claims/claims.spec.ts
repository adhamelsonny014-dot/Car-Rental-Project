import { Role } from '@app/common';
import { ConflictException } from '@nestjs/common';
import { ClaimsService } from './claims.service';
import { canTransition, chargeFor, deductibleFor, statusesThatCanBecome } from './rules';

describe('claim status rules', () => {
  it('allows exactly the contract transitions', () => {
    expect(canTransition('submitted', 'under_review')).toBe(true);
    expect(canTransition('under_review', 'approved')).toBe(true);
    expect(canTransition('under_review', 'rejected')).toBe(true);
    expect(canTransition('approved', 'charged')).toBe(true);
    expect(canTransition('submitted', 'approved')).toBe(false); // must be reviewed first
    expect(canTransition('rejected', 'approved')).toBe(false);
    expect(canTransition('charged', 'approved')).toBe(false);
    expect(statusesThatCanBecome('approved')).toEqual(['under_review']);
  });
});

describe('claim money rules', () => {
  it('sets the deductible from the cover on the booking', () => {
    expect(deductibleFor([])).toBe(10_000);
    expect(deductibleFor([{ code: 'GPS' }, { code: 'CDW' }])).toBe(3_000);
    expect(deductibleFor([{ code: 'SCDW' }])).toBe(0);
  });

  it('charges damage up to the deductible, and fines in full', () => {
    expect(chargeFor({ type: 'damage', amount: 4500, deductible: 3000 })).toEqual({ amount: 3000, reason: 'deductible:damage' });
    expect(chargeFor({ type: 'damage', amount: 1200, deductible: 3000 })).toEqual({ amount: 1200, reason: 'deductible:damage' });
    expect(chargeFor({ type: 'traffic_fine', amount: 1500, deductible: 0, fineReason: 'speeding' })).toEqual({ amount: 1500, reason: 'fine:speeding' });
  });
});

describe('ClaimsService', () => {
  const customer = { userId: 'c1', role: Role.CUSTOMER };
  const staff = { userId: 's1', role: Role.STAFF };
  const booking = (over: object = {}) => ({
    id: 'b1', customerId: 'c1', vehicleId: 'v1', branchId: 'br1', status: 'active', total: 3000,
    extras: [{ code: 'CDW', name: 'CDW', total: 450 }], startDate: '', endDate: '', ...over,
  });
  let model: any, bookings: any, payments: any, service: ClaimsService;

  beforeEach(() => {
    model = {
      create: jest.fn(async (d: any) => d),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
      updateOne: jest.fn(),
    };
    bookings = { get: jest.fn(async () => booking()) };
    payments = { charge: jest.fn(async () => ({ id: 'pay1', status: 'pending' })) };
    service = new ClaimsService(model, bookings, payments);
  });

  it('creates a damage claim with the deductible of the booking cover', async () => {
    const c = await service.create({ bookingId: 'b1', description: 'Scratched bumper while parking' }, customer);
    expect(c).toMatchObject({ type: 'damage', status: 'submitted', customerId: 'c1', vehicleId: 'v1', deductible: 3000 });
  });

  it("refuses a claim on someone else's booking, or a booking not picked up", async () => {
    bookings.get.mockResolvedValue(booking({ customerId: 'other' }));
    await expect(service.create({ bookingId: 'b1', description: 'x'.repeat(10) }, customer)).rejects.toMatchObject({ response: { code: 'NOT_YOUR_BOOKING' } });
    bookings.get.mockResolvedValue(booking({ status: 'pending' }));
    await expect(service.create({ bookingId: 'b1', description: 'x'.repeat(10) }, customer)).rejects.toMatchObject({ response: { code: 'BOOKING_NOT_CLAIMABLE' } });
  });

  it("hides another customer's claim (404) from the poller", async () => {
    model.findById.mockReturnValue({ lean: async () => ({ status: 'submitted', updatedAt: new Date(), customerId: 'other' }) });
    await expect(service.status('k1', customer)).rejects.toMatchObject({ response: { code: 'CLAIM_NOT_FOUND' } });
  });

  it('answers the poller with only { status, updatedAt }', async () => {
    const at = new Date();
    model.findById.mockReturnValue({ lean: async () => ({ _id: 'k1', status: 'under_review', updatedAt: at, customerId: 'c1' }) });
    await expect(service.status('k1', customer)).resolves.toEqual({ status: 'under_review', updatedAt: at });
  });

  it('refuses to approve a claim that was never reviewed (409)', async () => {
    model.findById.mockResolvedValue({ _id: 'k1', status: 'submitted', type: 'damage', customerId: 'c1' });
    model.findOneAndUpdate.mockResolvedValue(null);
    const err = await service.decide('k1', { decision: 'approved', amount: 100 }, staff).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse().message).toBe('A submitted claim cannot become approved');
  });

  it('approves, charges the capped deductible through Payments, then sets charged', async () => {
    const claim = { _id: 'k1', bookingId: 'b1', customerId: 'c1', type: 'damage', status: 'under_review', amount: 0, deductible: 3000 };
    model.findById.mockResolvedValue(claim);
    model.findOneAndUpdate
      .mockResolvedValueOnce({ ...claim, status: 'approved', amount: 4500 }) // under_review -> approved
      .mockResolvedValueOnce({ ...claim, status: 'approved', charging: true }) // charging lock
      .mockResolvedValueOnce({ ...claim, status: 'charged' }); // approved -> charged
    const res = await service.decide('k1', { decision: 'approved', amount: 4500 }, staff);
    expect(payments.charge).toHaveBeenCalledWith({ bookingId: 'b1', customerId: 'c1', amount: 3000, reason: 'deductible:damage' });
    expect(res.status).toBe('charged');
    expect(model.updateOne).toHaveBeenCalled(); // lock released
  });

  it('needs the damage amount to approve a damage claim', async () => {
    model.findById.mockResolvedValue({ _id: 'k1', status: 'under_review', type: 'damage', customerId: 'c1' });
    await expect(service.decide('k1', { decision: 'approved' }, staff)).rejects.toMatchObject({ response: { code: 'AMOUNT_REQUIRED' } });
  });

  it('keeps the claim approved and reports CHARGE_FAILED when Payments is down', async () => {
    const claim = { _id: 'k1', bookingId: 'b1', customerId: 'c1', type: 'traffic_fine', status: 'approved', amount: 1500, deductible: 0, fineReason: 'speeding' };
    model.findById.mockResolvedValue(claim);
    model.findOneAndUpdate.mockResolvedValueOnce({ ...claim, charging: true });
    payments.charge.mockRejectedValue(new Error('Cannot reach payments'));
    await expect(service.retryCharge('k1', staff)).rejects.toMatchObject({ response: { code: 'CHARGE_FAILED' } });
    expect(model.updateOne).toHaveBeenCalled();
  });

  it('never charges twice: a second charge while one is running is refused', async () => {
    model.findById.mockResolvedValue({ _id: 'k1', status: 'approved', type: 'traffic_fine', customerId: 'c1', amount: 100 });
    model.findOneAndUpdate.mockResolvedValueOnce(null); // lock already taken
    await expect(service.retryCharge('k1', staff)).rejects.toMatchObject({ response: { code: 'CHARGE_IN_PROGRESS' } });
    expect(payments.charge).not.toHaveBeenCalled();
  });
});
