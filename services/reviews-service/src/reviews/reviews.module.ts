import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingClient, NotificationsClient } from './clients';
import { Review, ReviewSchema } from './review.schema';
import { InternalReviewsController, ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

/** Module (NestJS building block): the review schema, service, teammate clients and the two controllers. */
@Module({
  imports: [MongooseModule.forFeature([{ name: Review.name, schema: ReviewSchema }])],
  controllers: [ReviewsController, InternalReviewsController],
  providers: [ReviewsService, BookingClient, NotificationsClient],
})
export class ReviewsModule {}
