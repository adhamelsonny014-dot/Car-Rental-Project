import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateInvoiceDto, MarkRefundedDto } from './dto';
import { InvoicesService } from './invoices.service';

/** Called only by my payments-service, with the internal secret. The gateway never forwards /internal. */
@ApiTags('internal')
@Controller('internal/invoices')
export class InternalInvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  create(@Body() dto: CreateInvoiceDto) {
    return this.invoices.create(dto);
  }

  @Post('refunds')
  refunded(@Body() dto: MarkRefundedDto) {
    return this.invoices.markRefunded(dto.paymentId);
  }
}
