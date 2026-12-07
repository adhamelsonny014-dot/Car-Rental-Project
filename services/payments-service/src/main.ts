import { createApp, listen, requireEnv } from '@app/common';
import { AppModule } from './app.module';

async function bootstrap() {
  requireEnv('MONGODB_URI', 'MONGODB_DB', 'INTERNAL_SECRET');
  const app = await createApp(AppModule, 'Payments Service'); // <- your service name (new-service.sh sets it)
  await listen(app, 3006, 'payments-service'); // <- your port from docs/contracts.md
}
bootstrap();
