import { Paginated, PaginationQueryDto } from '@app/common';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingClient, NotificationsClient } from './clients';
import { CreateReviewDto } from './dto';
import { Review } from './review.schema';

export interface Rating { average: number; count: number }
export interface TopVehicle extends Rating { vehicleId: string }
export interface TopBranch extends Rating { branchId: string }

/** Average of 1-5 ratings with 2 decimals (4.67). 0 and count 0 when there are no reviews yet. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private readonly model: Model<Review>,
    private readonly bookings: BookingClient,
    private readonly notifications: NotificationsClient,
  ) {}

  /**
   * Rules: the booking must be the caller's own (403) and completed (409), and a trip gets one review (409).
   * Car and branch come from the booking, never from the request, so nobody can rate a car they did not rent.
   */
  async create(customerId: string, dto: CreateReviewDto) {
    const booking = await this.bookings.get(dto.bookingId, customerId);
    if (booking.customerId !== customerId) {
      throw new ForbiddenException({ code: 'NOT_YOUR_BOOKING', message: 'You can only review your own trips' });
    }
    if (booking.status !== 'completed') {
      throw new ConflictException({ code: 'BOOKING_NOT_COMPLETED', message: `A ${booking.status} booking cannot be reviewed yet: finish the trip first` });
    }
    if (await this.model.exists({ bookingId: dto.bookingId })) throw this.alreadyReviewed();

    let review;
    try {
      review = await this.model.create({
        bookingId: dto.bookingId,
        customerId,
        vehicleId: booking.vehicleId,
        branchId: booking.branchId,
        carRating: dto.carRating,
        branchRating: dto.branchRating,
        comment: dto.comment ?? '',
      });
    } catch (e: any) {
      if (e?.code === 11000) throw this.alreadyReviewed(); // two requests at once: the unique index let only one in
      throw e;
    }
    this.notifications.send(customerId, 'review.thanks', 'Thanks for your review', 'Your feedback helps other renters choose a car.');
    return review;
  }

  private alreadyReviewed() {
    return new ConflictException({ code: 'ALREADY_REVIEWED', message: 'This trip already has a review' });
  }

  /** Public: one car's reviews (newest first) with its average. */
  async forVehicle(vehicleId: string, q: PaginationQueryDto) {
    return this.listWithAverage('vehicleId', 'carRating', vehicleId, q);
  }

  /** Public: one branch's reviews (newest first) with its average. */
  async forBranch(branchId: string, q: PaginationQueryDto) {
    return this.listWithAverage('branchId', 'branchRating', branchId, q);
  }

  private async listWithAverage(field: 'vehicleId' | 'branchId', ratingField: 'carRating' | 'branchRating', id: string, q: PaginationQueryDto) {
    const [reviews, rating] = await Promise.all([
      this.model.find({ [field]: id }).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.rating(field, ratingField, id),
    ]);
    return {
      [field]: id,
      ...rating,
      reviews,
      page: q.page,
      limit: q.limit,
      totalPages: Math.max(1, Math.ceil(rating.count / q.limit)),
    };
  }

  private async rating(field: 'vehicleId' | 'branchId', ratingField: 'carRating' | 'branchRating', id: string): Promise<Rating> {
    const [row] = await this.model.aggregate<{ average: number; count: number }>([
      { $match: { [field]: String(id) } }, // ParseObjectIdPipe gives an ObjectId; aggregate does not cast it to the stored string
      { $group: { _id: null, average: { $avg: `$${ratingField}` }, count: { $sum: 1 } } },
    ]);
    return { average: row ? round2(row.average) : 0, count: row?.count ?? 0 };
  }

  /** Internal contract for Fleet (Member 1): { vehicleId, average, count }. A car without reviews is { 0, 0 }, not an error. */
  async summary(vehicleId: string) {
    return { vehicleId, ...(await this.rating('vehicleId', 'carRating', vehicleId)) };
  }

  /** Public: best-rated cars and branches right now (highest average first, more reviews win a tie). */
  async top(limit: number, minReviews: number) {
    const best = (field: 'vehicleId' | 'branchId', ratingField: 'carRating' | 'branchRating') =>
      this.model.aggregate<{ _id: string; average: number; count: number }>([
        { $group: { _id: `$${field}`, average: { $avg: `$${ratingField}` }, count: { $sum: 1 } } },
        { $match: { count: { $gte: minReviews } } },
        { $sort: { average: -1, count: -1, _id: 1 } },
        { $limit: limit },
      ]);
    const [cars, branches] = await Promise.all([best('vehicleId', 'carRating'), best('branchId', 'branchRating')]);
    return {
      vehicles: cars.map((r): TopVehicle => ({ vehicleId: r._id, average: round2(r.average), count: r.count })),
      branches: branches.map((r): TopBranch => ({ branchId: r._id, average: round2(r.average), count: r.count })),
    };
  }

  async mine(customerId: string, q: PaginationQueryDto) {
    const [items, total] = await Promise.all([
      this.model.find({ customerId }).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.model.countDocuments({ customerId }),
    ]);
    return Paginated.of(items, total, q);
  }

  /** Admin moderation. */
  async remove(id: string) {
    const review = await this.model.findByIdAndDelete(id);
    if (!review) throw new NotFoundException({ code: 'REVIEW_NOT_FOUND', message: 'Review not found' });
    return review;
  }
}
