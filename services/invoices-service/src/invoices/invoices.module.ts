import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Counter, CounterSchema } from './counter.schema';
import { Invoice, InvoiceSchema } from './invoice.schema';
import { InternalInvoicesController } from './internal-invoices.controller';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invoice.name, schema: InvoiceSchema },
      { name: Counter.name, schema: CounterSchema },
    ]),
  ],
  controllers: [InvoicesController, InternalInvoicesController],
  providers: [InvoicesService],
})
export class InvoicesModule {}
