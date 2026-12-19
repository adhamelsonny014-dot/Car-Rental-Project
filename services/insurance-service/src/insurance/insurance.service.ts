import { CurrentUserData, Role } from '@app/common';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingClient, PaymentsClient } from './clients';
import { AttachDto, QuoteQuery, UpdateAddonDto } from './dto';
import { ATTACHABLE_BOOKING_STATUSES, AddonCode, DEFAULT_ADDONS, conflictingCover, quote, rentalDays } from './rules';
import { Addon, Attachment, AttachmentDocument } from './schemas';

/** Service (NestJS building block): the add-on catalog, quotes and attaching add-ons to a booking. */
@Injectable()
export class InsuranceService implements OnModuleInit {
  private readonly log = new Logger('Insurance');

  constructor(
    @InjectModel(Addon.name) private readonly addons: Model<Addon>,
    @InjectModel(Attachment.name) private readonly attachments: Model<Attachment>,
    private readonly bookings: BookingClient,
    private readonly payments: PaymentsClient,
  ) {}

  /** A new database gets the 5 standard add-ons. Existing ones are left as they are (staff may have changed prices). */
  async onModuleInit() {
    await this.addons.bulkWrite(
      DEFAULT_ADDONS.map((a) => ({ updateOne: { filter: { code: a.code }, update: { $setOnInsert: a }, upsert: true } })),
    );
  }

  listAddons() {
    return this.addons.find().sort({ type: -1, pricePerDay: -1 });
  }

  async updateAddon(code: string, dto: UpdateAddonDto) {
    const a = await this.addons.findOneAndUpdate({ code: code.toUpperCase() }, dto, { new: true, runValidators: true });
    if (!a) throw new NotFoundException({ code: 'ADDON_NOT_FOUND', message: `No add-on ${code}` });
    return a;
  }

  async quote(q: QuoteQuery) {
    if (conflictingCover(q.codes)) throw this.coverConflict();
    return quote(await this.addons.find().lean(), q.codes, q.days).quote;
  }

  /**
   * POST /insurance/attach: the booking must be the caller's (staff/admin may act for a customer) and not picked up yet.
   * Each add-on: saved here (unique per booking) -> added to the booking (Member 2) -> charged (Member 3, reason "addon:CODE").
   */
  async attach(dto: AttachDto, user: CurrentUserData) {
    const booking = await this.bookings.get(dto.bookingId, user);
    if (user.role === Role.CUSTOMER && booking.customerId !== user.userId) {
      throw new ForbiddenException({ code: 'NOT_YOUR_BOOKING', message: 'You can only add extras to your own booking' });
    }
    if (!ATTACHABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new ConflictException({ code: 'BOOKING_LOCKED', message: `Extras can only be added before pickup (booking is ${booking.status})` });
    }

    const existing = await this.attachments.find({ bookingId: booking.id }).lean();
    const owned = new Set<string>([...existing.map((a) => a.code), ...booking.extras.map((e) => e.code)]);
    const again = dto.codes.filter((c) => owned.has(c));
    if (again.length) throw new ConflictException({ code: 'ADDON_ALREADY_ATTACHED', message: `Already on this booking: ${again.join(', ')}` });
    if (conflictingCover([...owned, ...dto.codes])) throw this.coverConflict();

    const days = rentalDays(booking.startDate, booking.endDate);
    const { quote: q, unknown } = quote(await this.addons.find().lean(), dto.codes, days);
    if (unknown.length) throw new BadRequestException({ code: 'ADDON_NOT_FOUND', message: `Unknown add-on: ${unknown.join(', ')}` });

    const attached: AttachmentDocument[] = [];
    for (const line of q.items) {
      const att = await this.attachments
        .create({ bookingId: booking.id, customerId: booking.customerId, code: line.code as AddonCode, days, total: line.total })
        .catch((e) => Promise.reject(e?.code === 11000 ? new ConflictException({ code: 'ADDON_ALREADY_ATTACHED', message: `${line.code} is already on this booking` }) : e));
      try {
        await this.bookings.addExtra(booking.id, { code: line.code, name: line.name, total: line.total });
      } catch (e) {
        await att.deleteOne(); // booking refused it: undo, so the customer can try again
        throw e;
      }
      // shortcut: if Payments fails here the extra stays on the booking uncharged (logged); a real system would retry from a queue.
      try {
        const charge = await this.payments.charge({ bookingId: booking.id, customerId: booking.customerId, amount: line.total, reason: `addon:${line.code}` });
        att.chargeId = charge.id;
        await att.save();
      } catch (e) {
        this.log.error(`Charge for ${line.code} on booking ${booking.id} failed: ${e instanceof Error ? e.message : e}`);
        throw e;
      }
      attached.push(att);
    }
    return { bookingId: booking.id, days, items: attached, total: q.total, currency: 'EGP' };
  }

  /** The add-ons bought for a booking (owner or staff). */
  async attachmentsOf(bookingId: string, user: CurrentUserData) {
    const list = await this.attachments.find({ bookingId }).sort({ createdAt: 1 });
    if (user.role === Role.CUSTOMER && list.some((a) => a.customerId !== user.userId)) {
      throw new ForbiddenException({ code: 'NOT_YOUR_BOOKING', message: 'Not your booking' });
    }
    return list;
  }

  private coverConflict() {
    return new BadRequestException({ code: 'COVER_CONFLICT', message: 'Choose CDW or SCDW, not both' });
  }
}
