import { createApp, listen, requireEnv } from '@app/common';
import { AppModule } from './app.module';

async function bootstrap() {
  requireEnv('MONGODB_URI', 'MONGODB_DB', 'INTERNAL_SECRET', 'JWT_ACCESS_SECRET');
  const app = await createApp(AppModule, 'Auth Service');
  await listen(app, 3001, 'auth-service');
}
bootstrap();
