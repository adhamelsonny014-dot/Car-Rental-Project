import { Module } from '@nestjs/common';
import { BookingClient } from './booking.client';
import { InvoicesClient } from './invoices.client';

@Module({ providers: [BookingClient, InvoicesClient], exports: [BookingClient, InvoicesClient] })
export class ClientsModule {}
