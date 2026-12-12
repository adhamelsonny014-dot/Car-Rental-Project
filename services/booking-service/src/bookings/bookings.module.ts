import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingEventsService } from './booking-events.service';
import { Booking, BookingSchema } from './booking.schema';
import { BookingsController, InternalBookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { FleetClient, LoyaltyClient, PaymentsClient, PricingClient } from './clients';

@Module({
  imports: [MongooseModule.forFeature([{ name: Booking.name, schema: BookingSchema }])],
  controllers: [BookingsController, InternalBookingsController],
  providers: [BookingsService, BookingEventsService, FleetClient, PricingClient, PaymentsClient, LoyaltyClient],
})
export class BookingsModule {}
