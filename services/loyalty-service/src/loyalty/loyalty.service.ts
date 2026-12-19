import { Paginated } from '@app/common';
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingClient, PaymentsClient } from './clients';
import { AlertsQuery, NotificationDto, TripCompletedDto } from './dto';
import { FeedService } from './feed.service';
import { Alert, LoyaltyAccount } from './schemas';
import { nextTier, pointsFor, Tier, tierFor } from './tiers';

const HISTORY_SHOWN = 50;

@Injectable()
export class LoyaltyService {
  private readonly log = new Logger('Loyalty');

  constructor(
    @InjectModel(LoyaltyAccount.name) private readonly accounts: Model<LoyaltyAccount>,
    @InjectModel(Alert.name) private readonly alerts: Model<Alert>,
    private readonly bookings: BookingClient,
    private readonly payments: PaymentsClient,
    private readonly feed: FeedService,
  ) {}

  /** The logged-in customer's points, tier, progress to the next tier and latest history. No account yet = 0 points (nothing is created by a read). */
  async me(customerId: string) {
    const [account, unreadAlerts] = await Promise.all([
      this.accounts.findOne({ customerId }),
      this.alerts.countDocuments({ userId: customerId, read: false }),
    ]);
    const points = account?.points ?? 0;
    return {
      customerId,
      points,
      tier: tierFor(points),
      nextTier: nextTier(points),
      history: [...(account?.history ?? [])].reverse().slice(0, HISTORY_SHOWN),
      unreadAlerts,
    };
  }

  async myAlerts(userId: string, q: AlertsQuery) {
    const filter = { userId, ...(q.unread && { read: false }) };
    const [items, total] = await Promise.all([
      this.alerts.find(filter).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.alerts.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  /** Only the owner can mark an alert read: someone else's alert is a 404, not a 403 (its existence is not revealed). */
  async markRead(userId: string, id: string) {
    const alert = await this.alerts.findOneAndUpdate({ _id: id, userId }, { read: true }, { new: true });
    if (!alert) throw new NotFoundException({ code: 'ALERT_NOT_FOUND', message: 'Alert not found' });
    return alert;
  }

  /** Saves an alert and pushes it to the user's open browser tabs. Used by the awards below and by POST /internal/notifications. */
  async notify(userId: string, type: string, title: string, message: string) {
    const alert = await this.alerts.create({ userId, type, title, message });
    this.feed.push(userId, 'alert', { id: String(alert._id), type, title, message });
    return alert;
  }

  notifyFromTeammate(dto: NotificationDto) {
    return this.notify(dto.userId, dto.type, dto.title, dto.message);
  }

  /**
   * Internal contract (Booking calls it when a trip is completed): { bookingId, customerId } -> { pointsAwarded, tier }.
   *   1. Already awarded for this booking? Answer with the same result (idempotent, nothing changes).
   *   2. The booking must be the customer's and `completed` (Member 2), and one of its payments `captured` (Member 3).
   *   3. Add floor(total / 10) points in ONE atomic update that only matches while the booking is not yet in the history.
   *   4. Push points.earned, tier.upgraded (if a threshold was crossed) and alert events to the customer's open tabs.
   */
  async tripCompleted({ bookingId, customerId }: TripCompletedDto) {
    const done = await this.accounts.findOne({ customerId, 'history.bookingId': bookingId });
    if (done) return this.alreadyAwarded(done, bookingId);

    const booking = await this.bookings.get(bookingId, customerId);
    if (booking.customerId !== customerId) {
      throw new ConflictException({ code: 'CUSTOMER_MISMATCH', message: 'This booking belongs to another customer' });
    }
    if (booking.status !== 'completed') {
      throw new ConflictException({ code: 'BOOKING_NOT_COMPLETED', message: `A ${booking.status} booking earns no points yet` });
    }
    const payments = await this.payments.forBooking(bookingId, booking.total);
    if (!payments.some((p) => p.status === 'captured')) {
      throw new ConflictException({ code: 'PAYMENT_NOT_CAPTURED', message: 'No captured payment for this booking: points are awarded after the payment' });
    }

    const points = pointsFor(booking.total);
    let account;
    try {
      account = await this.accounts.findOneAndUpdate(
        { customerId, 'history.bookingId': { $ne: bookingId } },
        { $inc: { points }, $push: { history: { type: 'trip', points, bookingId, at: new Date() } } },
        { upsert: true, new: true },
      );
    } catch (e: any) {
      // The account exists AND already holds this booking: a second request won the race (the filter did not match, the upsert hit the unique customerId).
      if (e?.code !== 11000) throw e;
      const winner = await this.accounts.findOne({ customerId, 'history.bookingId': bookingId });
      if (winner) return this.alreadyAwarded(winner, bookingId);
      throw e;
    }

    const from = tierFor(account.points - points);
    const to = tierFor(account.points);
    if (account.tier !== to) await this.accounts.updateOne({ _id: account._id, tier: account.tier }, { $set: { tier: to } });
    await this.announce(customerId, bookingId, points, account.points, from, to);
    return { pointsAwarded: points, tier: to };
  }

  private alreadyAwarded(account: { points: number; history: { bookingId: string; points: number }[] }, bookingId: string) {
    const entry = account.history.find((h) => h.bookingId === bookingId)!;
    return { pointsAwarded: entry.points, tier: tierFor(account.points) };
  }

  /** Live events + saved alerts. A failure here is logged but never undoes the points (they are already saved). */
  private async announce(userId: string, bookingId: string, points: number, total: number, from: Tier, to: Tier) {
    if (points === 0) return;
    try {
      this.feed.push(userId, 'points.earned', { points, total, bookingId });
      await this.notify(userId, 'points.earned', `You earned ${points} points`, `Trip completed: +${points} points, ${total} in total.`);
      if (from !== to) {
        this.feed.push(userId, 'tier.upgraded', { from, to });
        await this.notify(userId, 'tier.upgraded', `Welcome to ${to}!`, `You moved up from ${from} to ${to}.`);
      }
    } catch (e: any) {
      this.log.error(`could not announce the award for booking ${bookingId}: ${e?.message ?? e}`);
    }
  }
}
