import { CurrentUser, CurrentUserData, PaginationQueryDto } from '@app/common';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { InvoicesService } from './invoices.service';
import { taxRates } from './tax';

/** /api/invoices through the gateway. Only tax-rates is public; the rest needs a login. */
@ApiTags('invoices')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  /** Public (gateway rule), feeds the ISR page. Must stay above :id. */
  @Get('tax-rates')
  rates() {
    return taxRates();
  }

  @Get()
  list(@CurrentUser() user: CurrentUserData, @Query() q: PaginationQueryDto) {
    return this.invoices.list(user, q);
  }

  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.invoices.findOne(id, user);
  }
}
