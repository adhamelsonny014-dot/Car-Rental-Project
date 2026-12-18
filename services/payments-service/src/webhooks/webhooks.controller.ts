import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProviderEventDto } from './dto';
import { WebhookSignatureGuard } from './webhook-signature.guard';
import { WebhooksService } from './webhooks.service';

/** The provider posts here through the gateway: /api/webhooks/payments (public route, no token, signed instead). */
@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('payments')
  @HttpCode(200)
  @UseGuards(WebhookSignatureGuard)
  receive(@Body() event: ProviderEventDto) {
    return this.webhooks.handle(event);
  }
}
