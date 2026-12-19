import { Role } from '@app/common';
import { DEFAULT_ADDONS, conflictingCover, parseCodes, quote, rentalDays } from './rules';
import { InsuranceService } from './insurance.service';

describe('insurance rules', () => {
  it('counts every started 24 h as a rental day, at least 1', () => {
    expect(rentalDays('2026-12-01T10:00:00Z', '2026-12-04T10:00:00Z')).toBe(3);
    expect(rentalDays('2026-12-01T10:00:00Z', '2026-12-04T11:00:00Z')).toBe(4);
    expect(rentalDays('2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z')).toBe(1);
  });

  it('parses ?codes= case-insensitively without blanks or duplicates', () => {
    expect(parseCodes('cdw, GPS,,gps ')).toEqual(['CDW', 'GPS']);
    expect(parseCodes(['child_seat', 'CHILD_SEAT'])).toEqual(['CHILD_SEAT']);
  });

  it('prices add-ons as pricePerDay x days, in whole EGP', () => {
    const { quote: q, unknown } = quote(DEFAULT_ADDONS, ['CDW', 'GPS'], 3);
    expect(unknown).toEqual([]);
    expect(q.items.map((i) => [i.code, i.total])).toEqual([['CDW', 450], ['GPS', 150]]);
    expect(q).toMatchObject({ days: 3, total: 600, currency: 'EGP' });
  });

  it('reports unknown codes instead of pricing them', () => {
    expect(quote(DEFAULT_ADDONS, ['CDW', 'JETPACK'], 2).unknown).toEqual(['JETPACK']);
  });

  it('refuses CDW and SCDW together', () => {
    expect(conflictingCover(['CDW', 'SCDW'])).toBe(true);
    expect(conflictingCover(['CDW', 'GPS'])).toBe(false);
  });
});

describe('InsuranceService.attach', () => {
  const customer = { userId: 'c1', role: Role.CUSTOMER };
  const booking = (over: object = {}) => ({
    id: 'b1', customerId: 'c1', vehicleId: 'v1', branchId: 'br1', status: 'confirmed', total: 3000, extras: [],
    startDate: '2026-12-01T10:00:00Z', endDate: '2026-12-03T10:00:00Z', ...over,
  });
  let addons: any, attachments: any, bookings: any, payments: any, service: InsuranceService;

  beforeEach(() => {
    addons = { find: jest.fn(() => ({ lean: () => Promise.resolve(DEFAULT_ADDONS) })) };
    attachments = {
      find: jest.fn(() => ({ lean: () => Promise.resolve([]) })),
      create: jest.fn(async (d: any) => ({ ...d, save: jest.fn(), deleteOne: jest.fn() })),
    };
    bookings = { get: jest.fn(async () => booking()), addExtra: jest.fn() };
    payments = { charge: jest.fn(async () => ({ id: 'p1', status: 'pending' })) };
    service = new InsuranceService(addons, attachments, bookings, payments);
  });

  it('adds each add-on to the booking and charges it with reason addon:CODE', async () => {
    const res = await service.attach({ bookingId: 'b1', codes: ['CDW', 'GPS'] } as any, customer);
    expect(res).toMatchObject({ days: 2, total: 400 });
    expect(bookings.addExtra).toHaveBeenCalledWith('b1', { code: 'CDW', name: 'Collision Damage Waiver', total: 300 });
    expect(payments.charge).toHaveBeenCalledWith({ bookingId: 'b1', customerId: 'c1', amount: 100, reason: 'addon:GPS' });
  });

  it("refuses someone else's booking", async () => {
    bookings.get.mockResolvedValue(booking({ customerId: 'other' }));
    await expect(service.attach({ bookingId: 'b1', codes: ['GPS'] } as any, customer)).rejects.toMatchObject({ response: { code: 'NOT_YOUR_BOOKING' } });
  });

  it('lets staff add extras for a customer', async () => {
    bookings.get.mockResolvedValue(booking({ customerId: 'other' }));
    await expect(service.attach({ bookingId: 'b1', codes: ['GPS'] } as any, { userId: 's1', role: Role.STAFF })).resolves.toBeTruthy();
  });

  it('refuses after pickup (active booking)', async () => {
    bookings.get.mockResolvedValue(booking({ status: 'active' }));
    await expect(service.attach({ bookingId: 'b1', codes: ['GPS'] } as any, customer)).rejects.toMatchObject({ response: { code: 'BOOKING_LOCKED' } });
  });

  it('refuses an add-on the booking already has, and SCDW on top of CDW', async () => {
    bookings.get.mockResolvedValue(booking({ extras: [{ code: 'CDW', name: 'CDW', total: 300 }] }));
    await expect(service.attach({ bookingId: 'b1', codes: ['CDW'] } as any, customer)).rejects.toMatchObject({ response: { code: 'ADDON_ALREADY_ATTACHED' } });
    await expect(service.attach({ bookingId: 'b1', codes: ['SCDW'] } as any, customer)).rejects.toMatchObject({ response: { code: 'COVER_CONFLICT' } });
    expect(payments.charge).not.toHaveBeenCalled();
  });

  it('undoes the attachment when Booking refuses the extra', async () => {
    const att = { save: jest.fn(), deleteOne: jest.fn() };
    attachments.create.mockResolvedValue(att);
    bookings.addExtra.mockRejectedValue(new Error('booking down'));
    await expect(service.attach({ bookingId: 'b1', codes: ['GPS'] } as any, customer)).rejects.toThrow('booking down');
    expect(att.deleteOne).toHaveBeenCalled();
    expect(payments.charge).not.toHaveBeenCalled();
  });
});
