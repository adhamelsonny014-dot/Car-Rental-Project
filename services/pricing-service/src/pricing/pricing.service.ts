import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateCouponDto, CreateSeasonDto, InternalQuoteDto, UpdateCouponDto, UpdateSeasonDto } from './dto';
import { FleetClient } from './fleet.client';
import { Coupon, PricingSetting, Season } from './pricing.schemas';

const MS_PER_DAY = 86_400_000;
const DEFAULT_WEEKEND_MULTIPLIER = 1.2;

export interface DayBreakdown {
  date: string;
  baseRate: number;
  weekendMultiplier: number;
  seasonMultiplier: number;
  seasonName: string | null;
  dayTotal: number;
}

export interface QuoteResult {
  days: number;
  subtotal: number;
  discount: number;
  total: number;
  currency: 'EGP';
  breakdown: DayBreakdown[];
}

// Convert a Date or ISO date string into UTC midnight timestamp for calendar-day math.
function toUtcDayMs(input: string | Date): number {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return NaN;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Service handling dynamic pricing quotes, seasonal multipliers, and coupon rules.
@Injectable()
export class PricingService {
  constructor(
    @InjectModel(Season.name) private readonly seasons: Model<Season>,
    @InjectModel(Coupon.name) private readonly coupons: Model<Coupon>,
    @InjectModel(PricingSetting.name) private readonly settings: Model<PricingSetting>,
    private readonly fleet: FleetClient,
  ) {}

  // Fetch vehicle daily rate from Fleet and compute a public quote.
  async quoteForVehicle(vehicleId: string, from: string, to: string, couponCode?: string): Promise<QuoteResult> {
    const vehicle = await this.fleet.getVehicle(vehicleId);
    return this.calculateQuote({
      dailyRate: vehicle.dailyRate,
      category: vehicle.category,
      startDate: from,
      endDate: to,
      couponCode,
    });
  }

  // Compute day-by-day price with Fri/Sat weekend multiplier, season multiplier, and optional coupon.
  async calculateQuote(dto: InternalQuoteDto): Promise<QuoteResult> {
    const startMs = toUtcDayMs(dto.startDate);
    const endMs = toUtcDayMs(dto.endDate);
    const days = Math.round((endMs - startMs) / MS_PER_DAY);

    if (!Number.isFinite(days) || days < 1) {
      throw new BadRequestException({ code: 'INVALID_DATE_RANGE', message: 'End date must be at least 1 day after start date' });
    }
    if (days > 365) {
      throw new BadRequestException({ code: 'INVALID_DATE_RANGE', message: 'Rental duration cannot exceed 365 days' });
    }

    const weekendSetting = await this.getWeekendMultiplier();
    const rangeStart = new Date(startMs);
    const rangeEnd = new Date(endMs);

    // Load seasons whose date window overlaps the requested rental interval.
    const activeSeasons = await this.seasons.find({
      from: { $lte: rangeEnd },
      to: { $gte: rangeStart },
    });

    const breakdown: DayBreakdown[] = [];
    let rawSubtotal = 0;

    for (let i = 0; i < days; i++) {
      const dayMs = startMs + i * MS_PER_DAY;
      const day = new Date(dayMs);
      const dayOfWeek = day.getUTCDay();

      // Apply weekend multiplier on Friday (5) and Saturday (6).
      const weekendMultiplier = dayOfWeek === 5 || dayOfWeek === 6 ? weekendSetting : 1;

      // Pick the highest matching season multiplier if multiple seasons overlap this date.
      let matchedSeason: { name: string; multiplier: number } | null = null;
      for (const s of activeSeasons) {
        const sFrom = toUtcDayMs(s.from);
        const sTo = toUtcDayMs(s.to);
        if (dayMs >= sFrom && dayMs <= sTo) {
          if (!matchedSeason || s.multiplier > matchedSeason.multiplier) {
            matchedSeason = { name: s.name, multiplier: s.multiplier };
          }
        }
      }

      const seasonMultiplier = matchedSeason ? matchedSeason.multiplier : 1;
      const rawDayPrice = dto.dailyRate * weekendMultiplier * seasonMultiplier;
      rawSubtotal += rawDayPrice;

      breakdown.push({
        date: day.toISOString().slice(0, 10),
        baseRate: dto.dailyRate,
        weekendMultiplier,
        seasonMultiplier,
        seasonName: matchedSeason ? matchedSeason.name : null,
        dayTotal: Math.round(rawDayPrice),
      });
    }

    const subtotal = Math.round(rawSubtotal);
    let discount = 0;

    if (dto.couponCode && dto.couponCode.trim()) {
      discount = await this.computeCouponDiscount(dto.couponCode, subtotal);
    }

    const total = Math.max(0, Math.round(subtotal - discount));
    return { days, subtotal, discount, total, currency: 'EGP', breakdown };
  }

  // Return currently active/upcoming seasons, valid coupons, and the weekend multiplier.
  async getPromos() {
    const now = new Date();
    const [weekendMultiplier, seasons, coupons] = await Promise.all([
      this.getWeekendMultiplier(),
      this.seasons.find({ to: { $gte: now } }).sort({ from: 1 }),
      this.coupons.find({
        active: true,
        validTo: { $gte: now },
        $expr: { $lt: ['$used', '$maxUses'] },
      }).sort({ validTo: 1 }),
    ]);
    return { weekendMultiplier, seasons, coupons };
  }

  // List all seasons for admin management.
  async listSeasons() {
    return this.seasons.find().sort({ from: 1 });
  }

  // Create a new seasonal pricing multiplier.
  async createSeason(dto: CreateSeasonDto) {
    this.assertDateOrder(dto.from, dto.to);
    return this.seasons.create({ ...dto, from: new Date(dto.from), to: new Date(dto.to) }).catch((e) => {
      if (e?.code === 11000) throw new ConflictException({ code: 'SEASON_EXISTS', message: 'A season with this name already exists' });
      throw e;
    });
  }

  // Update an existing season by id.
  async updateSeason(id: string, dto: UpdateSeasonDto) {
    const existing = await this.seasons.findById(id);
    if (!existing) throw new NotFoundException({ code: 'SEASON_NOT_FOUND', message: 'Season not found' });

    const nextFrom = dto.from ?? existing.from;
    const nextTo = dto.to ?? existing.to;
    this.assertDateOrder(nextFrom, nextTo);

    const updated = await this.seasons
      .findByIdAndUpdate(
        id,
        {
          ...dto,
          ...(dto.from && { from: new Date(dto.from) }),
          ...(dto.to && { to: new Date(dto.to) }),
        },
        { new: true, runValidators: true },
      )
      .catch((e) => {
        if (e?.code === 11000) throw new ConflictException({ code: 'SEASON_EXISTS', message: 'A season with this name already exists' });
        throw e;
      });
    return updated;
  }

  // List all coupons for admin management.
  async listCoupons() {
    return this.coupons.find().sort({ createdAt: -1 });
  }

  // Create a new promo coupon.
  async createCoupon(dto: CreateCouponDto) {
    this.assertDateOrder(dto.validFrom, dto.validTo);
    if ((dto.percentOff === undefined && dto.amountOff === undefined) || (dto.percentOff !== undefined && dto.amountOff !== undefined)) {
      throw new BadRequestException({ code: 'INVALID_COUPON_TYPE', message: 'Provide either percentOff or amountOff (not both)' });
    }
    return this.coupons
      .create({
        ...dto,
        code: dto.code.trim().toUpperCase(),
        validFrom: new Date(dto.validFrom),
        validTo: new Date(dto.validTo),
      })
      .catch((e) => {
        if (e?.code === 11000) throw new ConflictException({ code: 'COUPON_EXISTS', message: 'A coupon with this code already exists' });
        throw e;
      });
  }

  // Update an existing coupon by id.
  async updateCoupon(id: string, dto: UpdateCouponDto) {
    const existing = await this.coupons.findById(id);
    if (!existing) throw new NotFoundException({ code: 'COUPON_NOT_FOUND', message: 'Coupon not found' });

    const nextFrom = dto.validFrom ?? existing.validFrom;
    const nextTo = dto.validTo ?? existing.validTo;
    this.assertDateOrder(nextFrom, nextTo);

    return this.coupons
      .findByIdAndUpdate(
        id,
        {
          ...dto,
          ...(dto.code && { code: dto.code.trim().toUpperCase() }),
          ...(dto.validFrom && { validFrom: new Date(dto.validFrom) }),
          ...(dto.validTo && { validTo: new Date(dto.validTo) }),
        },
        { new: true, runValidators: true },
      )
      .catch((e) => {
        if (e?.code === 11000) throw new ConflictException({ code: 'COUPON_EXISTS', message: 'A coupon with this code already exists' });
        throw e;
      });
  }

  // Atomically increment coupon usage count when a booking consumes it.
  async redeemCoupon(code: string) {
    const now = new Date();
    const coupon = await this.coupons.findOneAndUpdate(
      {
        code: code.trim().toUpperCase(),
        active: true,
        validFrom: { $lte: now },
        validTo: { $gte: now },
        $expr: { $lt: ['$used', '$maxUses'] },
      },
      { $inc: { used: 1 } },
      { new: true },
    );
    if (!coupon) {
      throw new BadRequestException({ code: 'INVALID_COUPON', message: 'Coupon is invalid, expired, or fully used' });
    }
    return coupon;
  }

  // Read the weekend multiplier setting from DB or fall back to 1.2.
  private async getWeekendMultiplier(): Promise<number> {
    const setting = await this.settings.findOne({ key: 'weekend_multiplier' });
    return setting ? setting.value : DEFAULT_WEEKEND_MULTIPLIER;
  }

  // Validate a coupon and calculate the rounded EGP discount against the subtotal.
  private async computeCouponDiscount(rawCode: string, subtotal: number): Promise<number> {
    const coupon = await this.coupons.findOne({ code: rawCode.trim().toUpperCase() });
    if (!coupon || !coupon.active) {
      throw new BadRequestException({ code: 'INVALID_COUPON', message: 'Coupon not found or inactive' });
    }
    const now = Date.now();
    if (now < new Date(coupon.validFrom).getTime() || now > new Date(coupon.validTo).getTime()) {
      throw new BadRequestException({ code: 'COUPON_EXPIRED', message: 'Coupon is outside its validity dates' });
    }
    if (coupon.used >= coupon.maxUses) {
      throw new BadRequestException({ code: 'COUPON_LIMIT_REACHED', message: 'Coupon usage limit reached' });
    }

    const rawDiscount = coupon.percentOff
      ? Math.round(subtotal * (coupon.percentOff / 100))
      : coupon.amountOff ?? 0;

    return Math.max(0, Math.min(subtotal, Math.round(rawDiscount)));
  }

  private assertDateOrder(from: string | Date, to: string | Date) {
    if (toUtcDayMs(to) < toUtcDayMs(from)) {
      throw new BadRequestException({ code: 'INVALID_DATE_RANGE', message: 'End date must be on or after start date' });
    }
  }
}
