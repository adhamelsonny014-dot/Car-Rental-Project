import { createApp, listen, requireEnv } from '@app/common';
import { AppModule } from './app.module';

async function bootstrap() {
  requireEnv('MONGODB_URI', 'MONGODB_DB', 'INTERNAL_SECRET', 'PAYMENT_WEBHOOK_SECRET');
  // rawBody: true keeps the exact bytes of the request, which the webhook signature is checked against.
  const app = await createApp(AppModule, 'Payments Service', { rawBody: true });
  await listen(app, 3006, 'payments-service');
}
bootstrap();
