import { BadRequestException } from '@nestjs/common';
import { PricingService } from './pricing.service';

describe('PricingService', () => {
  let seasonsModel: any;
  let couponsModel: any;
  let settingsModel: any;
  let fleetClient: any;
  let service: PricingService;

  beforeEach(() => {
    seasonsModel = {
      find: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      create: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    };
    couponsModel = {
      find: jest.fn().mockReturnValue({ sort: jest.fn().mockResolvedValue([]) }),
      findOne: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    settingsModel = {
      findOne: jest.fn().mockResolvedValue(null),
    };
    fleetClient = {
      getVehicle: jest.fn(),
    };
    service = new PricingService(seasonsModel, couponsModel, settingsModel, fleetClient);
  });

  it('computes base rate and applies 1.2 weekend multiplier on Friday and Saturday', async () => {
    // 2026-06-04 is Thursday (1.0), 2026-06-05 is Friday (1.2), 2026-06-06 is Saturday (1.2)
    const quote = await service.calculateQuote({
      dailyRate: 1000,
      category: 'compact',
      startDate: '2026-06-04',
      endDate: '2026-06-07',
    });

    expect(quote.days).toBe(3);
    expect(quote.subtotal).toBe(3400);
    expect(quote.discount).toBe(0);
    expect(quote.total).toBe(3400);
    expect(quote.currency).toBe('EGP');
    expect(quote.breakdown).toHaveLength(3);
    expect(quote.breakdown[0].weekendMultiplier).toBe(1);
    expect(quote.breakdown[1].weekendMultiplier).toBe(1.2);
    expect(quote.breakdown[2].weekendMultiplier).toBe(1.2);
  });

  it('applies active season multiplier on matching days', async () => {
    seasonsModel.find.mockResolvedValue([
      {
        name: 'Summer Peak',
        from: new Date('2026-06-01'),
        to: new Date('2026-06-30'),
        multiplier: 1.5,
      },
    ]);

    // 2026-06-01 is Monday (weekday), 2 days -> 1000 * 1.5 * 2 = 3000
    const quote = await service.calculateQuote({
      dailyRate: 1000,
      category: 'suv',
      startDate: '2026-06-01',
      endDate: '2026-06-03',
    });

    expect(quote.subtotal).toBe(3000);
    expect(quote.total).toBe(3000);
    expect(quote.breakdown[0].seasonName).toBe('Summer Peak');
  });

  it('applies percentage coupon discount rounded to whole EGP', async () => {
    couponsModel.findOne.mockResolvedValue({
      code: 'SAVE15',
      percentOff: 15,
      validFrom: new Date('2020-01-01'),
      validTo: new Date('2030-01-01'),
      maxUses: 100,
      used: 5,
      active: true,
    });

    // 2026-06-01 (Mon) to 2026-06-03 (Wed): 2 days * 1000 = 2000; 15% off = 300 -> 1700
    const quote = await service.calculateQuote({
      dailyRate: 1000,
      category: 'economy',
      startDate: '2026-06-01',
      endDate: '2026-06-03',
      couponCode: 'save15',
    });

    expect(quote.subtotal).toBe(2000);
    expect(quote.discount).toBe(300);
    expect(quote.total).toBe(1700);
  });

  it('rejects an invalid date range where endDate is not after startDate', async () => {
    await expect(
      service.calculateQuote({
        dailyRate: 1000,
        category: 'economy',
        startDate: '2026-06-05',
        endDate: '2026-06-05',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an expired coupon', async () => {
    couponsModel.findOne.mockResolvedValue({
      code: 'OLD',
      amountOff: 200,
      validFrom: new Date('2020-01-01'),
      validTo: new Date('2021-01-01'),
      maxUses: 10,
      used: 0,
      active: true,
    });

    await expect(
      service.calculateQuote({
        dailyRate: 1000,
        category: 'economy',
        startDate: '2026-06-01',
        endDate: '2026-06-03',
        couponCode: 'OLD',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
