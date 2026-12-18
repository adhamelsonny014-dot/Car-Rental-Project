import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { verifySignature } from './signature';

/** Rejects any webhook whose x-signature does not match its raw body. Runs before the body is even validated. */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (!verifySignature(process.env.PAYMENT_WEBHOOK_SECRET ?? '', req.headers['x-signature'], req.rawBody)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return true;
  }
}
