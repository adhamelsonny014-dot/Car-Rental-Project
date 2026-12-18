import { CurrentUser, CurrentUserData, PaginationQueryDto } from '@app/common';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { PaymentsService } from './payments.service';

/** Customer-facing routes: /api/payments through the gateway (login required). */
@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@CurrentUser() user: CurrentUserData, @Query() q: PaginationQueryDto) {
    return this.payments.list(user, q);
  }

  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.payments.findOne(id, user);
  }
}
