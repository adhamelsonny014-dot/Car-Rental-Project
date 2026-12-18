import { createApp, listen, requireEnv } from '@app/common';
import { AppModule } from './app.module';

async function bootstrap() {
  requireEnv('MONGODB_URI', 'MONGODB_DB', 'INTERNAL_SECRET');
  const app = await createApp(AppModule, 'Invoices Service');
  await listen(app, 3007, 'invoices-service');
}
bootstrap();
